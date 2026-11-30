import { DARVAS_WEEKLY_POLICY_VERSION } from '@darvas/contracts';
import type { DarvasMarketInput, DarvasWeeklyInput, DarvasIgnoreInput } from '@darvas/contracts';

/** Artificial prices and explicitly chosen open/closed dates, never actual NSE evidence. */
export function syntheticDarvasInput(): DarvasMarketInput {
  const context: DarvasMarketInput['context'] = {
    stock: { stockId: 'a'.repeat(24), exchange: 'NSE', symbol: 'SYNTH&TEST', series: 'EQ' },
    datasetRevision: 7,
    contentHash: 'b'.repeat(64),
    calendarSource: 'Artificial weekly calendar, not NSE evidence',
    calendarVersion: 'synthetic-week-calendar-v1',
    referenceVersion: 'synthetic-week-reference-v1',
    priceBasis: 'ADJUSTED',
    adjustmentVersion: 'synthetic-adjustment-v1',
    priceProvenanceVerified: true,
    calculationPolicyVersion: DARVAS_WEEKLY_POLICY_VERSION,
  };
  const sessions = [
    '2026-11-09',
    '2026-11-10',
    '2026-11-11',
    '2026-11-12',
    '2026-11-13',
    '2026-11-16',
    '2026-11-17',
    '2026-11-18',
    '2026-11-19',
    '2026-11-20',
    '2026-11-23',
    '2026-11-24',
    '2026-11-25',
    '2026-11-26',
    '2026-11-27',
  ];
  const highs = [
    '50',
    '51',
    '52',
    '53',
    '54',
    '101',
    '102',
    '103',
    '104',
    '110',
    '9999',
    '50000',
    '1',
    '1',
    '1',
  ];
  return {
    evaluationSession: '2026-11-23',
    context,
    calendar: {
      verified: true,
      coverage: { from: '2026-11-09', to: '2026-11-29' },
      completedThroughSession: '2026-11-23',
      days: Array.from({ length: 21 }, (_, i) => {
        const sessionDate = new Date(Date.UTC(2026, 10, 9 + i)).toISOString().slice(0, 10);
        const isOpen = sessions.includes(sessionDate);
        return {
          exchange: 'NSE' as const,
          sessionDate,
          isOpen,
          sessionType: isOpen ? ('REGULAR' as const) : ('CLOSED' as const),
          closeTimeLocal: isOpen ? '15:30' : null,
          timezone: 'Asia/Kolkata' as const,
          calendarSource: context.calendarSource!,
          calendarVersion: context.calendarVersion!,
        };
      }),
    },
    observations: sessions.map((sessionDate, i) => ({
      stockId: context.stock.stockId,
      datasetRevision: 7,
      sessionDate,
      high: highs[i]!,
      priceBasis: 'ADJUSTED',
      adjustmentVersion: context.adjustmentVersion,
    })),
  };
}
export function syntheticWeeklyInput(): DarvasWeeklyInput {
  return { ...syntheticDarvasInput(), weekStarts: ['2026-11-16', '2026-11-23'] };
}
export function syntheticIgnoreInput(candidatePrice = '100'): DarvasIgnoreInput {
  const { context, evaluationSession } = syntheticDarvasInput();
  return {
    context,
    evaluationSession,
    candidatePrice,
    reference: {
      state: 'KNOWN',
      price: '100',
      acceptedSession: '2026-11-13',
      context: structuredClone(context),
    },
  };
}
export function addSyntheticSpecialSession(
  input: DarvasMarketInput,
  sessionDate: string,
  high: string,
) {
  const day = input.calendar.days.find((day) => day.sessionDate === sessionDate)!;
  day.isOpen = true;
  day.sessionType = 'SPECIAL';
  day.closeTimeLocal = '18:00';
  input.observations.push({
    stockId: input.context.stock.stockId,
    datasetRevision: 7,
    sessionDate,
    high,
    priceBasis: 'ADJUSTED',
    adjustmentVersion: input.context.adjustmentVersion,
  });
}
export function closeSyntheticSession(input: DarvasMarketInput, date: string) {
  const day = input.calendar.days.find((day) => day.sessionDate === date)!;
  day.isOpen = false;
  day.sessionType = 'CLOSED';
  day.closeTimeLocal = null;
  input.observations = input.observations.filter((row) => row.sessionDate !== date);
}
