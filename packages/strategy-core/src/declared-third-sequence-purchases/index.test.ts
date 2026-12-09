import { expect, it } from 'vitest';
import { foldThirdSequencePurchases } from './index.js';
import {
  declaredThirdSequenceFixture,
  thirdAdditionalFixture,
} from '../../../contracts/tests/declared-third-sequence-fixtures.js';
it('opens a distinct sequence-3 proposal after sale but before bookkeeping advancement', () => {
  const x = declaredThirdSequenceFixture(),
    before = JSON.stringify(x),
    r = foldThirdSequencePurchases(x);
  expect(r.position).toMatchObject({
    sequenceNo: 3,
    status: 'OPEN',
    positionRevision: 1,
    targetRevision: 1,
    financialCommandRevision: 10,
    purchasedQuantity: '2',
    purchaseNotional: { value: { numerator: '901', denominator: '5' }, exactDecimal: '180.2' },
    averagePurchasePrice: { value: { numerator: '901', denominator: '10' }, exactDecimal: '90.1' },
    targetPrice: { value: { numerator: '47753', denominator: '500' }, exactDecimal: '95.506' },
    assurance: {
      evidenceKind: 'USER_DECLARED',
      brokerVerification: 'UNVERIFIED',
      strategyCompliance: 'UNASSESSED',
      screeningReady: false,
      actionable: false,
    },
  });
  expect(r.position.positionId).not.toBe(x.origin.priorPositionId);
  expect(JSON.stringify(x)).toBe(before);
  expect(foldThirdSequencePurchases(x)).toEqual(r);
  expect(Object.isFrozen(r.position)).toBe(true);
});
it('uses only successor costs, preserving exact recurring average and 6% target', () => {
  const r = foldThirdSequencePurchases(thirdAdditionalFixture());
  expect(r.position).toMatchObject({
    sequenceNo: 3,
    positionRevision: 2,
    targetRevision: 2,
    financialCommandRevision: 11,
    purchasedQuantity: '3',
    purchaseNotional: { value: { numerator: '581', denominator: '2' }, exactDecimal: '290.5' },
    averagePurchasePrice: { value: { numerator: '581', denominator: '6' }, exactDecimal: null },
    targetPrice: { value: { numerator: '30793', denominator: '300' }, exactDecimal: null },
    origin: { initialTargetPaise: '10000', currentTargetPaise: '10400' },
  });
});
it.each(['2026-01-06T10:00:00+05:30', '2026-01-06T04:30:00Z', '2026-01-05T10:00:00+05:30'])(
  'rejects execution at or before previous sale: %s',
  (at) => {
    const x = declaredThirdSequenceFixture();
    x.commands[0]!.request.execution.executedAt = at;
    expect(() => foldThirdSequencePurchases(x)).toThrow('EXECUTION_ORDER_UNKNOWN');
  },
);
it('does not accept future execution or bookkeeping before advancement', () => {
  const x = declaredThirdSequenceFixture();
  x.commands[0]!.request.execution.executedAt = '2026-01-15T10:00:00+05:30';
  expect(() => foldThirdSequencePurchases(x)).toThrow('FUTURE_EXECUTION');
  x.commands[0]!.request.execution.executedAt = '2026-01-07T10:00:00+05:30';
  x.commands[0]!.recordedAt = '2026-01-10T00:00:00Z';
  expect(() => foldThirdSequencePurchases(x)).toThrow('RECORDED_TIME_OUT_OF_ORDER');
});
it.each([
  'streamRevision',
  'allocationRevision',
  'financialCommandRevision',
  'positionRevision',
  'targetRevision',
] as const)('rejects first-command %s mismatch', (field) => {
  const x = declaredThirdSequenceFixture();
  x.commands[0]!.request.expectedRevisions[field]++;
  if (field === 'positionRevision' || field === 'targetRevision')
    expect(() => foldThirdSequencePurchases(x)).toThrow();
  else expect(() => foldThirdSequencePurchases(x)).toThrow('VERSION_CONFLICT');
});
it.each(['streamRevision', 'allocationRevision', 'financialCommandRevision'] as const)(
  'requires contiguous successor %s',
  (field) => {
    const x = thirdAdditionalFixture();
    x.commands[1]!.request.expectedRevisions[field]++;
    expect(() => foldThirdSequencePurchases(x)).toThrow('VERSION_CONFLICT');
  },
);
it('requires compatible declared units and unchanged retained scope/reference', () => {
  const x = declaredThirdSequenceFixture();
  x.basis.compatibility = 'UNKNOWN';
  expect(() => foldThirdSequencePurchases(x)).toThrow('UNIT_COMPATIBILITY_UNKNOWN');
  x.basis.compatibility = 'DECLARED_COMPATIBLE';
  x.origin.stockReferenceVersion = 'e'.repeat(64);
  expect(() => foldThirdSequencePurchases(x)).toThrow('REFERENCE_REVIEW_REQUIRED');
});
it('rejects duplicate executions, ambiguous ordering and caller trigger links', () => {
  const x = thirdAdditionalFixture();
  x.commands[1]!.request.execution.executionRecordId =
    x.commands[0]!.request.execution.executionRecordId;
  expect(() => foldThirdSequencePurchases(x)).toThrow('DUPLICATE_EXECUTION');
  x.commands[1]!.request.execution.executionRecordId = '00000000-0000-4000-8000-000000000099';
  x.commands[1]!.request.execution.executedAt = x.commands[0]!.request.execution.executedAt;
  expect(() => foldThirdSequencePurchases(x)).toThrow('EXECUTION_ORDER_UNKNOWN');
  x.commands[0]!.request.triggerEventId = 'unsupported';
  expect(() => foldThirdSequencePurchases(x)).toThrow('TRIGGER_LINK_UNAVAILABLE');
});
it('preserves the 1 MiB admission bound without truncation', () => {
  const x = declaredThirdSequenceFixture();
  expect(() => foldThirdSequencePurchases({ ...x, untrusted: 'x'.repeat(1_048_576) })).toThrow(
    'HISTORY_CAPACITY_EXCEEDED',
  );
});
