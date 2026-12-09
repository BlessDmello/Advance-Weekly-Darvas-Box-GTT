import { expect, it } from 'vitest';
import { thirdClosureFixture } from '../../../contracts/tests/declared-third-sequence-closure-fixtures.js';
import { foldAccounting } from './index.js';
import type { DeclaredChargeCommand } from '@darvas/contracts';
function fixture() {
  return { base: thirdClosureFixture(), amendments: [] as DeclaredChargeCommand[] };
}
function command(
  i: number,
  tradeId = fixture().base.purchases.commands[0]!.tradeId,
  revision = i + 1,
): DeclaredChargeCommand {
  const f = fixture(),
    r = f.base.command.request.expectedRevisions;
  return {
    eventId: `10000000-0000-4000-8000-${String(i * 2).padStart(12, '0')}`,
    auditEventId: `10000000-0000-4000-8000-${String(i * 2 + 1).padStart(12, '0')}`,
    tradeId,
    recordedAt: '2026-01-16T00:00:00.000Z',
    financialCommandRevision: r.financialCommandRevision + i + 2,
    request: {
      reason: 'Synthetic actual fee review',
      changes: {
        charges: {
          completeness: 'FINAL',
          amount: '0',
          evidenceReference: 'Artificial actual zero',
        },
      },
      expectedRevisions: {
        ...r,
        streamRevision: r.streamRevision + i + 1,
        financialCommandRevision: r.financialCommandRevision + i + 1,
        allocationRevision: r.allocationRevision + i + 1,
        positionRevision: 2,
      },
      expectedTradeRevision: revision,
      expectedChargeRevision: revision,
      expectedAccountingRevision: i,
    },
  };
}
// Independently specified: 2*90.10=180.20, 2*95.506=191.012, gross=10.812.
it.each([
  ['1', '9.812', 'POSITIVE'],
  ['10.812', '0', 'ZERO'],
  ['11', '-0.188', 'NEGATIVE'],
  ['10.81199', '0.00001', 'POSITIVE'],
])('exact thirdSequence net with fee %s', (fee, net, kind) => {
  const f = fixture(),
    c = command(0);
  c.request.changes.charges.amount = fee;
  const a = foldAccounting({ ...f, amendments: [c] }).assessment;
  expect(a).toMatchObject({
    sequenceNo: 3,
    policyVersion: 'declared-third-sequence-charge-accounting-v1',
    purchaseNotional: { exactDecimal: '180.2' },
    saleProceeds: { exactDecimal: '191.012' },
    grossGain: { exactDecimal: '10.812' },
    netRealizedGain: { exactDecimal: net },
    gainClassification: kind,
    capitalApplied: false,
  });
});
it('withdraws both fee totals and net immediately and retains prior assessments', () => {
  const f = fixture(),
    a = command(0),
    b = command(1);
  b.request.changes.charges = { completeness: 'INCOMPLETE', amount: null, evidenceReference: null };
  const r = foldAccounting({ ...f, amendments: [a, b] });
  expect(r.assessments[1]!.netRealizedGain!.exactDecimal).toBe('10.812');
  expect(r.assessment).toMatchObject({
    availability: 'INCOMPLETE',
    netRealizedGain: null,
    buyCharges: null,
    sellCharges: null,
    gainClassification: null,
  });
  expect(r.position.accounting.netGainAvailability).toBe('NOT_CALCULATED');
});
it('assesses all-final original charges at revision zero without changing closure', () => {
  const f = fixture();
  f.base.purchases.commands[0]!.request.execution.charges = {
    completeness: 'FINAL',
    amount: '0',
    evidenceReference: 'Artificial zero',
  };
  const before = structuredClone(f),
    r = foldAccounting(f);
  expect(r.assessment).toMatchObject({
    accountingRevision: 0,
    netRealizedGain: { exactDecimal: '10.812' },
  });
  expect(f).toEqual(before);
});
it('accepts a reasoned reaffirmation as a distinct revision', () => {
  const f = fixture();
  expect(
    foldAccounting({ ...f, amendments: [command(0), command(1)] }).assessment.accountingRevision,
  ).toBe(2);
});
it.each([
  'streamRevision',
  'financialCommandRevision',
  'allocationRevision',
  'positionRevision',
  'targetRevision',
] as const)('rejects stale %s', (key) => {
  const c = command(0);
  c.request.expectedRevisions[key]++;
  expect(() => foldAccounting({ ...fixture(), amendments: [c] })).toThrow('VERSION_CONFLICT');
});
it.each(['expectedTradeRevision', 'expectedChargeRevision', 'expectedAccountingRevision'] as const)(
  'rejects stale %s',
  (key) => {
    const c = command(0);
    c.request[key]++;
    expect(() => foldAccounting({ ...fixture(), amendments: [c] })).toThrow('VERSION_CONFLICT');
  },
);
it('rejects foreign executions and reused identities', () => {
  expect(() => foldAccounting({ ...fixture(), amendments: [command(0, 'f'.repeat(24))] })).toThrow(
    'IDENTITY_MISMATCH',
  );
  const c = command(1);
  c.eventId = command(0).eventId;
  expect(() => foldAccounting({ ...fixture(), amendments: [command(0), c] })).toThrow(
    'DUPLICATE_EXECUTION',
  );
});
it('rejects backdated amendment evidence', () => {
  const c = command(0);
  c.recordedAt = '2026-01-01T00:00:00.000Z';
  expect(() => foldAccounting({ ...fixture(), amendments: [c] })).toThrow(
    'RECORDED_TIME_OUT_OF_ORDER',
  );
});
it('enforces independent 1024 and serialized limits without pruning', () => {
  const f = fixture(),
    amendments = Array.from({ length: 1024 }, (_, i) => command(i));
  expect(foldAccounting({ ...f, amendments }).assessments).toHaveLength(1025);
  expect(() => foldAccounting({ ...f, amendments: [...amendments, command(1024)] })).toThrow();
  expect(() => foldAccounting({ ...f, extra: 'x'.repeat(4194304) })).toThrow(
    'HISTORY_CAPACITY_EXCEEDED',
  );
});
it('is deterministic, deeply frozen and non-actionable', () => {
  const f = { ...fixture(), amendments: [command(0)] },
    before = structuredClone(f),
    a = foldAccounting(f);
  expect(a).toEqual(foldAccounting(f));
  expect(f).toEqual(before);
  expect(Object.isFrozen(a.assessment)).toBe(true);
  expect(a.actionable).toBe(false);
  expect(a.position.assurance.brokerVerification).toBe('UNVERIFIED');
});
