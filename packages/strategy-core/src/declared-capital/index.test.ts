import { describe, it, expect } from 'vitest';
import { calculateOutcome } from './index.js';
import { declaredCapitalFixture } from '../../../contracts/tests/declared-capital-fixtures.js';
import { chargeCommand } from '../../../contracts/tests/declared-fixtures.js';
describe('exact declared capital without strict-evidence impersonation', () => {
  it.each([
    ['150', '0', '100', '3333', '5003333'],
    ['106.04', '0', '12.08', '403', '5000403'],
    ['106', '12', '0', '0', '5000000'],
    ['106', '13', '-1', '0', '5000000'],
    ['106', '11.985', '0.015', '1', '5000001'],
    ['106', '11.985001', '0.014999', '0', '5000000'],
    ['106', '11.984999', '0.015001', '1', '5000001'],
    ['106', '11.99', '0.01', '0', '5000000'],
  ])(
    'preserves exact net and once-only rounding: sale=%s charge=%s',
    (sale, fee, net, posted, target) => {
      const input = declaredCapitalFixture();
      input.history.base.command.request.execution.executionPrice = sale;
      input.history.base.command.request.execution.charges.amount = fee;
      const out = calculateOutcome(input);
      expect(out.sourceAccounting.netRealizedGain?.exactDecimal).toBe(net);
      expect(out.postedIncrementPaise).toBe(posted);
      expect(out.newTargetPaise).toBe(target);
      expect(out.assurance).toMatchObject({
        evidenceKind: 'USER_DECLARED',
        brokerVerification: 'UNVERIFIED',
        actionable: false,
        screeningReady: false,
      });
    },
  );
  it('retains reduced recurring increment and signed rounding difference', () => {
    const input = declaredCapitalFixture();
    input.history.base.command.request.execution.executionPrice = '150';
    const out = calculateOutcome(input);
    expect(out.exactIncrement).toEqual({
      value: { numerator: '100', denominator: '3' },
      exactDecimal: null,
    });
    expect(out.roundingDifference).toEqual({
      value: { numerator: '-1', denominator: '300' },
      exactDecimal: null,
    });
  });
  it('is deterministic, freezes output and leaves inputs unchanged', () => {
    const input = declaredCapitalFixture(),
      before = structuredClone(input),
      first = calculateOutcome(input);
    expect(calculateOutcome(input)).toEqual(first);
    expect(input).toEqual(before);
    expect(Object.isFrozen(first)).toBe(true);
    expect(Object.isFrozen(first.chargeBindings)).toBe(true);
  });
  it('never pools small increments across independent outcomes', () => {
    const x = declaredCapitalFixture();
    x.history.base.command.request.execution.charges.amount = '11.99';
    for (let i = 0; i < 3; i++) expect(calculateOutcome(x).postedIncrementPaise).toBe('0');
  });
  it('does not treat provisional zero as finalized', () => {
    const x = declaredCapitalFixture();
    x.history.base.command.request.execution.charges.completeness = 'INCOMPLETE';
    expect(() => calculateOutcome(x)).toThrow('INCOMPLETE_ACTUAL_CHARGES');
  });
  it.each([
    'streamRevision',
    'allocationRevision',
    'financialCommandRevision',
    'positionRevision',
    'targetRevision',
  ] as const)('rejects stale %s', (k) => {
    const x = declaredCapitalFixture();
    x.request.expectedRevisions[k]++;
    expect(() => calculateOutcome(x)).toThrow('VERSION_CONFLICT');
  });
  it('rejects stale accounting, changed allocation and second sequence', () => {
    const x = declaredCapitalFixture();
    x.request.expectedAccountingRevision++;
    expect(() => calculateOutcome(x)).toThrow('VERSION_CONFLICT');
    x.request.expectedAccountingRevision = 0;
    x.source.currentTargetPaise = '5000001';
    expect(() => calculateOutcome(x)).toThrow('ALLOCATION_HISTORY_UNAVAILABLE');
    x.source.currentTargetPaise = '5000000';
    x.source.sequenceNo = 2;
    expect(() => calculateOutcome(x)).toThrow('SEQUENCE_NOT_SUPPORTED');
  });
  it('rejects recording before retained charge/closure chronology', () => {
    const x = declaredCapitalFixture();
    x.recordedAt = '2026-01-06T00:00:00.000Z';
    expect(() => calculateOutcome(x)).toThrow('RECORDED_TIME_OUT_OF_ORDER');
  });
  it('rejects target overflow without rounding the target or shrinking it', () => {
    const x = declaredCapitalFixture();
    x.source.currentTargetPaise = '9'.repeat(40);
    x.source.initialTargetPaise = x.source.currentTargetPaise;
    expect(() => calculateOutcome(x)).toThrow('ALLOCATION_LIMIT');
  });
  it('applies after 1024 amendments without consuming another amendment slot', () => {
    const x = declaredCapitalFixture();
    const amendments = Array.from({ length: 1024 }, (_, i) => chargeCommand(i));
    const source = {
      ...x.source,
      allocationRevision: 1027,
      streamRevision: 1027,
      financialCommandRevision: 1026,
    };
    const out = calculateOutcome({
      ...x,
      history: { ...x.history, amendments },
      source,
      request: {
        ...x.request,
        expectedAccountingRevision: 1024,
        expectedRevisions: {
          ...x.request.expectedRevisions,
          allocationRevision: 1027,
          streamRevision: 1027,
          financialCommandRevision: 1026,
        },
      },
    });
    expect(out.postedIncrementPaise).toBe('400');
    expect(out.sourceAccounting.accountingRevision).toBe(1024);
  });
  it('retains the existing complete-history admission limit', () => {
    const x = declaredCapitalFixture();
    expect(() =>
      calculateOutcome({ ...x, history: { ...x.history, padding: 'x'.repeat(4_194_304) } }),
    ).toThrow('HISTORY_CAPACITY_EXCEEDED');
  });
});
