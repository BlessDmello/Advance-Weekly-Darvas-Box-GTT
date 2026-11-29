import { IMPORT_LIMITS } from '@darvas/contracts';
import type { ImportParseDiagnostic } from '@darvas/contracts';

/** Static messages; only opt-in NSE date diagnostics carry bounded, untrusted sourceDate evidence. */
export class Diagnostics {
  readonly samples: ImportParseDiagnostic[] = [];
  errors = 0;
  warnings = 0;
  add(
    code: string,
    message: string,
    severity: ImportParseDiagnostic['severity'] = 'ERROR',
    row: number | null = null,
    field: ImportParseDiagnostic['field'] = null,
    sourceDate?: string,
  ): void {
    if (severity === 'ERROR') this.errors++;
    else this.warnings++;
    const diagnostic = {
      code,
      message,
      severity,
      row,
      field,
      ...(sourceDate === undefined ? {} : { sourceDate }),
    };
    if (this.samples.length < IMPORT_LIMITS.diagnostics) this.samples.push(diagnostic);
    else if (severity === 'ERROR') {
      // Keep blockers visible even when earlier nonblocking warnings filled the sample.
      const index = this.samples.findIndex((entry) => entry.severity === 'WARNING');
      if (index >= 0) this.samples[index] = diagnostic;
    }
  }
  get truncated(): boolean {
    return this.errors + this.warnings > this.samples.length;
  }
}
