import type { DmaInput, DmaReason } from '@darvas/contracts';

// Shared validation only: no calendar construction, reference approval or wall-clock reads.
type IndicatorContextInput = {
  evaluationSession: DmaInput['evaluationSession'];
  calendar: DmaInput['calendar'];
  context: Pick<
    DmaInput['context'],
    'referenceVersion' | 'calendarSource' | 'calendarVersion' | 'priceBasis' | 'adjustmentVersion'
  >;
};
export function validateIndicatorContext(input: IndicatorContextInput): DmaReason[] {
  const reasons = new Set<DmaReason>();
  const { calendar, context, evaluationSession } = input;
  if (!context.referenceVersion) reasons.add('REFERENCE_UNVERIFIED');
  if (!calendar.verified) reasons.add('CALENDAR_UNVERIFIED');
  if (!calendar.coverage || !context.calendarSource || !context.calendarVersion)
    reasons.add('CALENDAR_COVERAGE_UNKNOWN');
  if (context.priceBasis !== 'ADJUSTED') reasons.add('UNSUPPORTED_PRICE_BASIS');
  if (!context.adjustmentVersion) reasons.add('ADJUSTMENT_VERSION_REQUIRED');
  if (reasons.size) return [...reasons];
  const coverage = calendar.coverage!;
  // Date arithmetic checks supplied coverage only; it never constructs or approves NSE records.
  const start = Date.parse(`${coverage.from}T00:00:00.000Z`);
  const end = Date.parse(`${coverage.to}T00:00:00.000Z`);
  if (
    start > end ||
    calendar.days.length !== (end - start) / 86_400_000 + 1 ||
    calendar.days.some(
      (day, index) =>
        day.sessionDate !== new Date(start + index * 86_400_000).toISOString().slice(0, 10),
    )
  )
    reasons.add('CALENDAR_INVALID');
  if (
    calendar.days.some(
      (day) =>
        day.calendarSource !== context.calendarSource ||
        day.calendarVersion !== context.calendarVersion,
    )
  )
    reasons.add('CALENDAR_REFERENCE_MISMATCH');
  if (reasons.size) return [...reasons];
  const days = new Map(calendar.days.map((day) => [day.sessionDate, day]));
  const evaluation = days.get(evaluationSession);
  if (!evaluation) reasons.add('EVALUATION_SESSION_UNVERIFIED');
  else if (!evaluation.isOpen) reasons.add('EVALUATION_SESSION_CLOSED');
  const completed = calendar.completedThroughSession;
  if (!completed || !days.get(completed)?.isOpen) reasons.add('COMPLETION_UNVERIFIED');
  else if (completed < evaluationSession) reasons.add('EVALUATION_SESSION_INCOMPLETE');
  return [...reasons];
}
