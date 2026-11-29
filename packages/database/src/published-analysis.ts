import type { Connection } from 'mongoose';
import { ZodError } from 'zod';
import {
  analysisTimeContextSchema,
  publishedAnalysisBundleSchema,
  marketObjectIdSchema,
  marketReferencePolicySchema,
  importBatchMetadataSchema,
  freezeAnalysis,
} from '@darvas/contracts';
import type {
  AnalysisLoadFailureCode,
  PublishedAnalysisLoadResult,
  FrozenAnalysis,
  PublishedAnalysisBundle,
} from '@darvas/contracts';
import { readPublishedPrices } from './published-prices.js';
import { createMarketModels } from './market-models.js';
import { createMarketRepository } from './market-repository.js';
import { recordInput } from './models/market-options.js';
import { verifyMarketStorage } from './market-storage.js';
import {
  inspectReferenceStorage,
  referenceCollection,
  referenceControlId,
  referenceControlSchema,
} from './reference-storage.js';
import { marketFingerprint } from './market-content.js';
import { marketTransaction } from './market-transaction.js';

class LoadFailure extends Error {
  constructor(readonly code: AnalysisLoadFailureCode) {
    super(code);
  }
}
/** Owns every read transaction. No supplied session, connection creation, repair or activation. */
export function createPublishedAnalysisRepository(connection: Connection) {
  return {
    async load(request: {
      stockId: string;
      policy: unknown;
      time: unknown;
    }): Promise<FrozenAnalysis<PublishedAnalysisLoadResult>> {
      const id = marketObjectIdSchema.safeParse(request.stockId),
        policy = marketReferencePolicySchema.safeParse(request.policy),
        time = analysisTimeContextSchema.safeParse(request.time);
      const failure = (code: AnalysisLoadFailureCode) =>
        freezeAnalysis({ kind: 'LOAD_FAILURE' as const, code, actionable: false as const });
      if (!id.success || !policy.success || !time.success) return failure('INVALID_REQUEST');
      try {
        await verifyMarketStorage(connection);
      } catch {
        return failure('STORAGE_UNVERIFIED');
      }
      // Reference-control storage is optional evidence. Never create it during a read.
      let controlReady = false;
      try {
        controlReady = (await inspectReferenceStorage(connection)).ready;
      } catch {
        /* Missing evidence stays unverified. */
      }
      try {
        const bundle = await marketTransaction(connection, async (session) => {
          const published = await readPublishedPrices(connection, id.data, session);
          if (!published) throw new LoadFailure('NO_PUBLISHED_DATA');
          const models = createMarketModels(connection);
          const first = published.rows[0]!.sessionDate;
          const d = time.data.expectedCompletedSession;
          const lookback = d
            ? new Date(Date.parse(`${d}T00:00:00Z`) - 364 * 86_400_000).toISOString().slice(0, 10)
            : first;
          const today = new Date(Date.parse(time.data.asOf) + 330 * 60_000)
            .toISOString()
            .slice(0, 10);
          const range = {
            from: [first, lookback].sort()[0]!,
            to: [published.rows.at(-1)!.sessionDate, today, d ?? today].sort().at(-1)!,
          };
          const refs = await createMarketRepository(connection).references(
            id.data,
            range,
            policy.data,
            session,
          );
          let bundleMatched = false;
          if (controlReady && time.data.approvedReferenceBundleHash) {
            const parsed = referenceControlSchema.safeParse(
              await connection
                .db!.collection(referenceCollection)
                .findOne({ _id: referenceControlId } as never, { session }),
            );
            bundleMatched =
              !!parsed.success &&
              !!parsed.data.activation &&
              parsed.data.activation.bundleHash === time.data.approvedReferenceBundleHash &&
              marketFingerprint(parsed.data.activation.policy) === marketFingerprint(policy.data) &&
              parsed.data.activation.bindings.some(
                (binding) =>
                  binding.id === id.data &&
                  policy.data.stocks.some(
                    (stock) =>
                      stock.stockId === binding.id && stock.fingerprint === binding.fingerprint,
                  ),
              );
          }
          if (bundleMatched && refs.approved && refs.calendar) {
            const days = new Map(refs.calendar.days.map((day) => [day.sessionDate, day]));
            if (published.rows.some((row) => days.get(row.sessionDate)?.isOpen === false))
              throw new LoadFailure('PUBLICATION_INCONSISTENT');
          }
          const batchIds = [...new Set(published.rows.map((row) => row.sourceImportBatchId))];
          const batches = await models.ImportBatch.find({ _id: { $in: batchIds } })
            .session(session)
            .limit(20_001)
            .maxTimeMS(5000);
          const sources: PublishedAnalysisBundle['sources'] = [];
          for (const document of batches) {
            const batch = importBatchMetadataSchema.parse(recordInput(document));
            if (batch.stockId !== id.data) throw new LoadFailure('PUBLICATION_INCONSISTENT');
            sources.push({
              batchId: document.id as string,
              sha256: batch.preview.sha256,
              normalizedHash: batch.preview.normalizedHash,
              source: batch.preview.source,
            });
          }
          sources.sort((a, b) => a.batchId.localeCompare(b.batchId));
          const sourceIds = new Set(sources.map((source) => source.batchId));
          const { publication, ...stock } = refs.stock;
          return publishedAnalysisBundleSchema.parse({
            schemaVersion: 'published-analysis-v1',
            stock: { ...stock, stockId: id.data },
            publication,
            datasetRevision: published.datasetRevision,
            contentHash: published.contentHash,
            rows: published.rows,
            references: {
              stockApproved: refs.approved,
              bundleMatched,
              referenceVersion: bundleMatched ? time.data.approvedReferenceBundleHash : null,
              approvalHash: refs.approvalHash,
              dataHash: refs.dataHash,
              calendar: refs.calendar,
              sourcePolicyApproved: published.rows.every((row) =>
                policy.data.priceSources.some(
                  (source) =>
                    source.provider === row.provenance.provider &&
                    source.reference === row.provenance.reference &&
                    source.basis === row.provenance.basis &&
                    source.adjustmentVersion === row.provenance.adjustmentVersion,
                ),
              ),
            },
            sources,
            missingSourceBatchIds: batchIds.filter((id) => !sourceIds.has(id)).sort(),
            time: time.data,
            provenanceAttestation: 'UNATTESTED',
            actionable: false,
          });
        });
        // Detect catalog drift across the read; row identity/hash checks do not rely only on indexes.
        try {
          await verifyMarketStorage(connection);
        } catch {
          return failure('STORAGE_UNVERIFIED');
        }
        return freezeAnalysis({ kind: 'LOADED', bundle });
      } catch (error) {
        if (error instanceof LoadFailure) return failure(error.code);
        if (error instanceof ZodError) return failure('PUBLICATION_INCONSISTENT');
        if (error instanceof Error && error.message === 'STOCK_NOT_FOUND')
          return failure('STOCK_NOT_FOUND');
        if (
          error instanceof Error &&
          [
            'PUBLICATION_INCONSISTENT',
            'GENERATION_ROW_LIMIT',
            'GENERATION_BYTE_LIMIT',
            'GENERATION_ROW_BYTES',
          ].includes(error.message)
        )
          return failure('PUBLICATION_INCONSISTENT');
        return failure('READ_FAILED');
      }
    },
  };
}
