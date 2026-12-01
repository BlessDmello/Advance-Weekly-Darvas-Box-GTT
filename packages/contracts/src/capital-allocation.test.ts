import { expect, it } from 'vitest';
import { capitalAllocation } from '@darvas/strategy-core';
import {
  capitalCommandSchema,
  actualChargeRecordSchema,
  capitalPaiseSchema,
  capitalChargeAmountSchema,
  capitalTransitionSchema,
  capitalQuantityInputSchema,
  capitalQuantityAssessmentSchema,
  closedSequenceAssessmentSchema,
} from './capital-allocation.js';
import {
  initialized,
  ready,
  sequence,
  charge,
  post,
  command,
} from '../../strategy-core/tests/capital-fixtures.js';

it('round-trips additive accounting and transition DTOs as browser-safe JSON', () => {
  const state = ready(),
    output = post(state);
  expect(capitalTransitionSchema.parse(JSON.parse(JSON.stringify(output)))).toEqual(output);
  const assessed = capitalAllocation.assessClosedSequence(state);
  expect(closedSequenceAssessmentSchema.parse(JSON.parse(JSON.stringify(assessed)))).toEqual(
    assessed,
  );
  const quantity = capitalAllocation.assessQuantity({
    state: initialized(),
    proposedPrice: '2400',
    estimatedOrderCharges: '25',
  });
  expect(capitalQuantityAssessmentSchema.parse(JSON.parse(JSON.stringify(quantity)))).toEqual(
    quantity,
  );
});
it.each([0, 1.5, -1, '-1', '1.00', '01', '1e2', ' 1', '1'.repeat(41)])(
  'rejects invalid integer-paise target %s',
  (value) => {
    expect(capitalPaiseSchema.safeParse(value).success).toBe(false);
  },
);
it.each(['0', '1', '9007199254740993', '9'.repeat(40)])(
  'accepts exact canonical paise %s',
  (value) => {
    expect(capitalPaiseSchema.parse(value)).toBe(value);
  },
);
it.each(['-1', '-0', 'NaN', 'Infinity', '1e-2', '1,000', ' 1', '', 1, null])(
  'rejects invalid charge text %s',
  (value) => {
    expect(capitalChargeAmountSchema.safeParse(value).success).toBe(false);
  },
);
it.each(['0', '0.00', '1.0000', '0.000000000000000001'])(
  'preserves supplied charge precision %s',
  (value) => {
    expect(capitalChargeAmountSchema.parse(value)).toBe(value);
  },
);
it.each([
  'policyVersion',
  'commandId',
  'identity',
  'basis',
  'recordedAt',
  'expectedRevision',
  'initialTargetPaise',
])('requires explicit command field %s', (field) => {
  const request: Record<string, unknown> = command(initialized(), 'INITIALIZE_ALLOCATION', {
    initialTargetPaise: '1',
  });
  delete request[field];
  expect(capitalCommandSchema.safeParse(request).success).toBe(false);
});
it.each([
  'identity',
  'positionId',
  'executionId',
  'executionEvidenceId',
  'amount',
  'completeness',
  'evidenceId',
  'revision',
  'recordedAt',
  'policyVersion',
  'correctionReason',
])('requires explicit charge field %s', (field) => {
  const record: Record<string, unknown> = charge(sequence().closed, 0);
  delete record[field];
  expect(actualChargeRecordSchema.safeParse(record).success).toBe(false);
});
it.each(['amount', 'evidenceId'] as const)('rejects finalized zero charges without %s', (field) => {
  expect(
    actualChargeRecordSchema.safeParse({ ...charge(sequence().closed, 0), [field]: null }).success,
  ).toBe(false);
});
it('keeps explicitly incomplete evidence distinct from finalized zero', () => {
  expect(actualChargeRecordSchema.parse(charge(sequence().closed, 0, null)).completeness).toBe(
    'INCOMPLETE',
  );
  expect(actualChargeRecordSchema.parse(charge(sequence().closed, 0, '0')).completeness).toBe(
    'FINAL',
  );
});
it('requires a correction reason only on later charge revisions', () => {
  expect(
    actualChargeRecordSchema.safeParse({
      ...charge(sequence().closed, 0, '1', 2),
      correctionReason: null,
    }).success,
  ).toBe(false);
  expect(
    actualChargeRecordSchema.safeParse({
      ...charge(sequence().closed, 0),
      correctionReason: 'Unlinked correction',
    }).success,
  ).toBe(false);
});
it.each(['estimatedOrderCharges', 'proposedPrice'])(
  'never defaults missing quantity input %s',
  (field) => {
    const input: Record<string, unknown> = {
      state: initialized(),
      proposedPrice: '100',
      estimatedOrderCharges: '0',
    };
    delete input[field];
    expect(capitalQuantityInputSchema.safeParse(input).success).toBe(false);
  },
);
it.each(['cashBalance', 'brokerageRate', 'dividends', 'interest', 'autoExecute', 'role'])(
  'rejects unsupported command field %s',
  (field) => {
    expect(
      capitalCommandSchema.safeParse({
        ...command(initialized(), 'ADVANCE_SEQUENCE'),
        [field]: 'unsupported',
      }).success,
    ).toBe(false);
  },
);
it('rejects zero initial allocation and unsupported accounting policies', () => {
  const request = command(initialized(), 'INITIALIZE_ALLOCATION', { initialTargetPaise: '1' });
  expect(capitalCommandSchema.safeParse({ ...request, initialTargetPaise: '0' }).success).toBe(
    false,
  );
  expect(capitalCommandSchema.safeParse({ ...request, policyVersion: 'arbitrary' }).success).toBe(
    false,
  );
});
it('rejects a transition that claims application without an event', () => {
  const output = post(ready());
  expect(capitalTransitionSchema.safeParse({ ...output, proposedEvents: [] }).success).toBe(false);
});
