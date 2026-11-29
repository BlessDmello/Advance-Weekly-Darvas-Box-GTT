import { DMA_POLICY_VERSION } from '@darvas/contracts';
import type { DmaInput } from '@darvas/contracts';

// Entirely synthetic: every supplied calendar date is open by construction, NOT an NSE calendar.
// Neither these identities nor the verification flags establish any real reference approval.
export function syntheticDmaInput(
  closes: readonly string[] = Array<string>(200).fill('10000'),
): DmaInput {
  const dates = closes.map((_, index) =>
    new Date(Date.UTC(2025, 0, 1 + index)).toISOString().slice(0, 10),
  );
  const evaluationSession = dates.at(-1)!;
  const context: DmaInput['context'] = {
    stock: { stockId: 'a'.repeat(24), exchange: 'NSE', symbol: 'SYNTH&TEST', series: 'EQ' },
    datasetRevision: 7,
    contentHash: 'b'.repeat(64),
    calendarSource: 'Synthetic daily test calendar',
    calendarVersion: 'test-calendar-v1',
    referenceVersion: 'synthetic-reference-v1',
    priceBasis: 'ADJUSTED',
    adjustmentVersion: 'synthetic-adjustment-v1',
    calculationPolicyVersion: DMA_POLICY_VERSION,
  };
  return {
    evaluationSession,
    context,
    calendar: {
      verified: true,
      coverage: { from: dates[0]!, to: evaluationSession },
      completedThroughSession: evaluationSession,
      days: dates.map((sessionDate) => ({
        exchange: 'NSE',
        sessionDate,
        isOpen: true,
        sessionType: 'REGULAR',
        closeTimeLocal: '15:30',
        timezone: 'Asia/Kolkata',
        calendarSource: context.calendarSource!,
        calendarVersion: context.calendarVersion!,
      })),
    },
    observations: dates.map((sessionDate, index) => ({
      stockId: context.stock.stockId,
      datasetRevision: context.datasetRevision,
      sessionDate,
      close: closes[index]!,
      priceBasis: context.priceBasis,
      adjustmentVersion: context.adjustmentVersion,
    })),
  };
}

// Independently specified balancing pairs: first + last = 20000, other 198 closes = 10000.
// Thus each SMA200 is exactly 10000; no calculator under test supplies these expectations.
export const dmaBoundaryCases = [
  { cmp: '10000.999999', first: '9999.000001', trend: 'UNCONFIRMED', pct: ['999999', '100000000'] },
  { cmp: '10001', first: '9999', trend: 'BULL', pct: ['1', '100'] },
  { cmp: '10001.000001', first: '9998.999999', trend: 'BULL', pct: ['1000001', '100000000'] },
  { cmp: '10999.999999', first: '9000.000001', trend: 'BULL', pct: ['999999999', '100000000'] },
  { cmp: '11000', first: '9000', trend: 'BULL', pct: ['10', '1'] },
  {
    cmp: '11000.000001',
    first: '8999.999999',
    trend: 'UNCONFIRMED',
    pct: ['1000000001', '100000000'],
  },
  {
    cmp: '9999.000001',
    first: '10000.999999',
    trend: 'UNCONFIRMED',
    pct: ['-999999', '100000000'],
  },
  { cmp: '9999', first: '10001', trend: 'BEAR', pct: ['-1', '100'] },
  { cmp: '9998.999999', first: '10001.000001', trend: 'BEAR', pct: ['-1000001', '100000000'] },
  { cmp: '9000.000001', first: '10999.999999', trend: 'BEAR', pct: ['-999999999', '100000000'] },
  { cmp: '9000', first: '11000', trend: 'BEAR', pct: ['-10', '1'] },
  {
    cmp: '8999.999999',
    first: '11000.000001',
    trend: 'UNCONFIRMED',
    pct: ['-1000000001', '100000000'],
  },
] as const;
