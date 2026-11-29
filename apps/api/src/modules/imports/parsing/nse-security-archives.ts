import { sessionDateSchema } from '@darvas/contracts';

const englishMonths: Readonly<Record<string, string>> = Object.freeze({
  Jan: '01',
  Feb: '02',
  Mar: '03',
  Apr: '04',
  May: '05',
  Jun: '06',
  Jul: '07',
  Aug: '08',
  Sep: '09',
  Oct: '10',
  Nov: '11',
  Dec: '12',
});

/** Date-only text: no locale parser, instant construction or timezone conversion. */
export function normalizeNseDate(text: string): string | null {
  const match = /^(\d{2})-([A-Z][a-z]{2})-(\d{4})$/.exec(text);
  if (!match) return null;
  const month = englishMonths[match[2]!];
  if (!month) return null;
  const date = `${match[3]}-${month}-${match[1]}`;
  return sessionDateSchema.safeParse(date).success ? date : null;
}

/** Only canonical ungrouped or Indian-grouped decimal text; preserve every decimal digit. */
export function normalizeNseNumber(text: string): string | null {
  if (/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(text)) return text;
  if (!/^[1-9]\d?(?:,\d{2})*,\d{3}(?:\.\d+)?$/.test(text)) return null;
  return text.replaceAll(',', '');
}
