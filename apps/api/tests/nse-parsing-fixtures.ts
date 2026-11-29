import {
  NSE_SECURITY_ARCHIVES_CSV_PROFILE,
  NSE_SECURITY_ARCHIVES_MAPPING,
} from '@darvas/contracts';
import type { ImportParseOptions } from '@darvas/contracts';
import { csvFile, parseOptions } from './parsing-fixtures.js';

// Synthetic identity, values and dates only. No provider records or verified NSE calendar.
export const nseOptions: ImportParseOptions = {
  ...parseOptions,
  sourceProfile: NSE_SECURITY_ARCHIVES_CSV_PROFILE,
  mapping: { ...NSE_SECURITY_ARCHIVES_MAPPING },
};
export const nseHeaders = [
  'Symbol',
  'Series',
  'Date',
  'Prev Close',
  'Open Price',
  'High Price',
  'Low Price',
  'Last Price',
  'Close Price',
  'Average Price',
  'Total Traded Quantity',
  'Turnover ₹',
  'No. of Trades',
  'Deliverable Qty',
  '% Dly Qt to Traded Qty',
];
export const nseRows = [3, 2, 1].map((day) => [
  'SYNTH&TEST',
  'EQ',
  `0${day}-Jan-2026`,
  '1,220.00',
  '1,234.5000',
  '1,240.0000',
  '1,200.0000',
  '1,239.99',
  '1,230.0000',
  '1,225.00',
  '32,72,501',
  '1,00,00,000.00',
  '100',
  '2',
  '0.01',
]);
export function nseCsvFile(rows = nseRows, headers = nseHeaders) {
  const file = csvFile(
    rows,
    headers.map((header) => ` ${header}  `),
  );
  return {
    ...file,
    name: 'synthetic-nse.csv',
    bytes: Buffer.concat([Buffer.from('\ufeff'), file.bytes]),
  };
}
export function nseRow(changes: Record<string, string>) {
  return nseRows[0]!.map((value, index) => changes[nseHeaders[index]!] ?? value);
}
