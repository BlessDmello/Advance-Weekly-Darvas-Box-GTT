import { CAR_POLICY_VERSION } from '@darvas/contracts';
import type { CarInput } from '@darvas/contracts';

// Artificial, explicitly enumerated calendar. No real NSE identity/session/source approval.
export function syntheticCarInput(
  closes: readonly string[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'],
  evaluationSession = '2026-11-27',
): CarInput {
  const end = Date.parse(`${evaluationSession}T00:00:00Z`);
  const dates = Array.from({ length: 365 }, (_, i) =>
    new Date(end - (364 - i) * 86_400_000).toISOString().slice(0, 10),
  );
  const openDates = dates.slice(-closes.length);
  const context: CarInput['context'] = {
    stock: { stockId: 'a'.repeat(24), exchange: 'NSE', symbol: 'SYNTH&TEST', series: 'EQ' },
    datasetRevision: 7,
    contentHash: 'b'.repeat(64),
    calendarSource: 'Synthetic CAR test calendar',
    calendarVersion: 'synthetic-calendar-v1',
    referenceVersion: 'synthetic-reference-v1',
    priceBasis: 'ADJUSTED',
    adjustmentVersion: 'synthetic-adjustment-v1',
    priceProvenanceVerified: true,
    calculationPolicyVersion: CAR_POLICY_VERSION,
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
        isOpen: openDates.includes(sessionDate),
        sessionType: openDates.includes(sessionDate) ? 'SPECIAL' : 'CLOSED',
        closeTimeLocal: openDates.includes(sessionDate) ? '15:30' : null,
        timezone: 'Asia/Kolkata',
        calendarSource: context.calendarSource!,
        calendarVersion: context.calendarVersion!,
      })),
    },
    observations: openDates.map((sessionDate, i) => ({
      stockId: context.stock.stockId,
      datasetRevision: context.datasetRevision,
      sessionDate,
      high: i === 0 ? '100' : '50',
      close: closes[i]!,
      priceBasis: 'ADJUSTED',
      adjustmentVersion: context.adjustmentVersion,
    })),
  };
}

// Independent arithmetic: sum(1..n)/n = (n+1)/2; literals are not calculator output.
export const ascendingTenMeans = [
  ['1', '1', '1'],
  ['3', '2', '1.5'],
  ['2', '1', '2'],
  ['5', '2', '2.5'],
  ['3', '1', '3'],
  ['7', '2', '3.5'],
  ['4', '1', '4'],
  ['9', '2', '4.5'],
  ['5', '1', '5'],
  ['11', '2', '5.5'],
] as const;
