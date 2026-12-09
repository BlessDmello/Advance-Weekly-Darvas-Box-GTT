import { expect, it } from 'vitest';
import {
  declaredAccountingFixture,
  chargeCommand,
} from '../../../contracts/tests/declared-fixtures.js';
import { foldAccounting } from './index.js';
import type { DeclaredChargeCommand } from '@darvas/contracts';
function complete(buy = '1.00', sell = '2.00') {
  const base = declaredAccountingFixture().base;
  const a = chargeCommand(0),
    b = chargeCommand(1, '7'.repeat(24), 1);
  a.request.changes.charges.amount = buy;
  b.request.changes.charges.amount = sell;
  return { base, amendments: [a, b] };
}
it('starts incomplete without inventing zero charges or net gain', () =>
  expect(foldAccounting(declaredAccountingFixture()).assessment).toMatchObject({
    availability: 'INCOMPLETE',
    netRealizedGain: null,
    incompleteChargeCount: 2,
    capitalApplied: false,
  }));
it.each([
  ['1', '2', '9', 'POSITIVE'],
  ['6', '6', '0', 'ZERO'],
  ['6', '7', '-1', 'NEGATIVE'],
  ['5.99999', '6', '0.00001', 'POSITIVE'],
])('calculates exact net with buy=%s sell=%s', (buy, sell, net, gain) => {
  const a = foldAccounting(complete(buy, sell)).assessment;
  expect(a).toMatchObject({
    purchaseNotional: { exactDecimal: '200' },
    saleProceeds: { exactDecimal: '212' },
    grossGain: { exactDecimal: '12' },
    netRealizedGain: { exactDecimal: net },
    gainClassification: gain,
    capitalApplied: false,
  });
  expect(a).not.toHaveProperty('postedIncrementPaise');
});
it('withdraws available net immediately on FINAL to INCOMPLETE', () => {
  const f = complete();
  const c: DeclaredChargeCommand = chargeCommand(2, '6'.repeat(24), 2);
  c.request.changes.charges = { completeness: 'INCOMPLETE', amount: null, evidenceReference: null };
  const r = foldAccounting({ ...f, amendments: [...f.amendments, c] });
  expect(r.assessments[2]!.netRealizedGain!.exactDecimal).toBe('9');
  expect(r.assessment).toMatchObject({
    availability: 'INCOMPLETE',
    netRealizedGain: null,
    buyCharges: null,
    gainClassification: null,
  });
});
it('keeps a provisional zero unavailable', () => {
  const f = complete();
  const c: DeclaredChargeCommand = chargeCommand(2, '6'.repeat(24), 2);
  c.request.changes.charges = {
    completeness: 'INCOMPLETE',
    amount: '0',
    evidenceReference: 'Provisional',
  };
  expect(foldAccounting({ ...f, amendments: [...f.amendments, c] }).assessment.availability).toBe(
    'INCOMPLETE',
  );
});
it('assesses revision zero without writes when initial charges are FINAL', () => {
  const f = declaredAccountingFixture();
  for (const e of [f.base.purchases.commands[0]!, f.base.command])
    e.request.execution.charges = {
      completeness: 'FINAL',
      amount: '0',
      evidenceReference: 'Actual zero',
    };
  expect(foldAccounting(f).assessment).toMatchObject({
    accountingRevision: 0,
    availability: 'AVAILABLE',
    netRealizedGain: { exactDecimal: '12' },
  });
});
it.each(['accounting', 'trade', 'charge', 'financial', 'position', 'target'])(
  'rejects stale %s fence',
  (field) => {
    const f = complete();
    const c = f.amendments[0]!;
    if (field === 'accounting') c.request.expectedAccountingRevision++;
    if (field === 'trade') c.request.expectedTradeRevision++;
    if (field === 'charge') c.request.expectedChargeRevision++;
    if (field === 'financial') c.request.expectedRevisions.financialCommandRevision++;
    if (field === 'position') c.request.expectedRevisions.positionRevision++;
    if (field === 'target') c.request.expectedRevisions.targetRevision++;
    expect(() => foldAccounting(f)).toThrow('VERSION_CONFLICT');
  },
);
it('rejects charge history for another execution', () => {
  const f = complete();
  f.amendments[0]!.tradeId = '9'.repeat(24);
  expect(() => foldAccounting(f)).toThrow('IDENTITY_MISMATCH');
});
it('rejects backdated bookkeeping without rewriting actual executions', () => {
  const f = complete();
  f.amendments[0]!.recordedAt = '2026-01-01T00:00:00.000Z';
  expect(() => foldAccounting(f)).toThrow('RECORDED_TIME_OUT_OF_ORDER');
});
it('rejects replayed event identities', () => {
  const f = complete();
  f.amendments[1]!.eventId = f.amendments[0]!.eventId;
  expect(() => foldAccounting(f)).toThrow('DUPLICATE_EXECUTION');
});
it('enforces the 1024 amendment boundary independently of the 257-execution bound', () => {
  const base = declaredAccountingFixture().base;
  const amendments = Array.from({ length: 1024 }, (_, i) => chargeCommand(i));
  expect(foldAccounting({ base, amendments }).assessment.accountingRevision).toBe(1024);
  expect(() =>
    foldAccounting({ base, amendments: [...amendments, chargeCommand(1024)] }),
  ).toThrow();
});
it('enforces 4194304 serialized code units before interpretation', () =>
  expect(() => foldAccounting({ ...complete(), unexpected: 'x'.repeat(4_194_304) })).toThrow(
    'HISTORY_CAPACITY_EXCEEDED',
  ));
it('is deterministic, frozen, preserves original evidence and has no capital effects', () => {
  const f = complete(),
    before = structuredClone(f),
    a = foldAccounting(f),
    b = foldAccounting(f);
  expect(a).toEqual(b);
  expect(f).toEqual(before);
  expect(Object.isFrozen(a)).toBe(true);
  expect(a.position.accounting.netGainAvailability).toBe('NOT_CALCULATED');
  expect(a.position.targetPrice.exactDecimal).toBe('106');
  expect(a.views[0]!.currentCharges.amount).toBe('1.00');
});

it('retains reasoned same-value legacy reaffirmations after exact-kernel extraction', () => {
  const f = complete('0', '0'),
    c = chargeCommand(2, '6'.repeat(24), 2);
  c.request.changes.charges.amount = '0';
  const r = foldAccounting({ ...f, amendments: [...f.amendments, c] });
  expect(r.assessment.accountingRevision).toBe(3);
  expect(r.assessment.netRealizedGain!.exactDecimal).toBe('12');
  expect(r.assessment.policyVersion).toBe('declared-charge-accounting-exact-v1');
});
