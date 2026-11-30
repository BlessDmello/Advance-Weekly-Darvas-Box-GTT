import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createMarketGovernanceRepository, marketFingerprint } from '@darvas/database';
import { nseCompletionEvidenceSchema } from '@darvas/contracts';
import type {
  NseCompletionEvidence,
  FrozenAnalysis,
  PublishedAnalysisBundle,
} from '@darvas/contracts';
import { createTrustedReadinessService } from '../../apps/api/src/modules/analysis/readiness.js';
import { createGovernanceArtifactVerifier } from '../../apps/api/src/modules/governance/artifacts.js';
import { verifyOriginalArtifact } from '../../apps/api/src/modules/imports/reference-artifacts.js';
import { seedGovernanceFixture, governanceNow } from './governance-fixtures.js';
import type { startAuthFixture } from './mongo.js';
import { composeSyntheticScreening } from './synthetic-readiness.js';
import {
  extendSyntheticCalendar,
  syntheticCompletion,
  syntheticReadinessVersions,
} from '../../packages/strategy-core/tests/readiness-fixtures.js';

export type SyntheticScreeningCase =
  | 'ELIGIBLE'
  | 'BULL_CAR_NEGATIVE'
  | 'BEAR_CAR_POSITIVE'
  | 'FLAT_NEGATIVE'
  | 'MISSING_SESSION'
  | 'STALE'
  | 'RAW'
  | 'MIXED_VERSIONS'
  | 'ANCHOR_TIE';
const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

/** Entirely artificial schedules, never evidence about actual NSE dates or Muhurat timings. */
function artificialDataset(bundle: PublishedAnalysisBundle, scenario: SyntheticScreeningCase) {
  extendSyntheticCalendar(bundle);
  const calendar = bundle.references.calendar!;
  calendar.days.find((day) => day.sessionDate === '2026-11-21')!.closeTimeLocal = '13:00';
  calendar.days.find((day) => day.sessionDate === '2026-11-27')!.closeTimeLocal = '18:00';
  if (scenario === 'BULL_CAR_NEGATIVE') {
    // 150*100 + 40*100.425 + 983 = 20000; latest 50/100/200 means = 100.
    const closes = [
      ...Array<string>(150).fill('100'),
      ...Array<string>(40).fill('100.425'),
      '110',
      '100',
      '99',
      '98',
      '97',
      '96',
      '95',
      '94',
      '93',
      '101',
    ];
    bundle.rows.forEach((r, i) => {
      r.adjusted!.open = r.adjusted!.low = r.adjusted!.close = closes[i]!;
    });
  }
  if (scenario === 'BEAR_CAR_POSITIVE') {
    // Last ten 92..101 remain rising; preceding 190 closes are exactly 105.
    bundle.rows.slice(0, 190).forEach((r) => {
      r.adjusted!.open = r.adjusted!.low = r.adjusted!.close = '105';
    });
  }
  if (scenario === 'FLAT_NEGATIVE')
    bundle.rows.forEach((r) => {
      r.adjusted!.open = r.adjusted!.low = r.adjusted!.close = '100';
    });
  if (scenario === 'MISSING_SESSION') bundle.rows.splice(80, 1);
  if (scenario === 'STALE') {
    bundle.rows.pop();
    bundle.publication.asOfSession = bundle.rows.at(-1)!.sessionDate;
  }
  if (scenario === 'RAW')
    bundle.rows.forEach((r) => {
      r.raw = r.adjusted;
      r.adjusted = null;
      r.provenance.basis = 'RAW';
      r.provenance.adjustmentVersion = null;
    });
  if (scenario === 'MIXED_VERSIONS')
    bundle.rows[50]!.provenance.adjustmentVersion = 'synthetic-incompatible-v2';
  if (scenario === 'ANCHOR_TIE') bundle.rows[0]!.adjusted!.high = '200';
}

/** Owned temporary originals only. No application export, route, env switch, Atlas or genuine NSE input. */
export async function createSyntheticScreeningAcceptance(
  fixture: Awaited<ReturnType<typeof startAuthFixture>>,
  scenario: SyntheticScreeningCase = 'ELIGIBLE',
) {
  fixture.assertOwned();
  const directory = await mkdtemp(path.join(tmpdir(), 'darvas-screening-acceptance-'));
  const closeArchive = async () => {
    const target = path.resolve(directory),
      parent = path.resolve(tmpdir());
    if (
      path.dirname(target) !== parent ||
      !path.basename(target).startsWith('darvas-screening-acceptance-')
    )
      throw new Error('Refusing unowned archive cleanup.');
    await rm(target, { recursive: true, force: true });
  };
  try {
    const f = await seedGovernanceFixture(fixture, (bundle) => artificialDataset(bundle, scenario));
    const evidence = f.evidence,
      rows = f.bundle.rows,
      calendar = f.bundle.references.calendar!;
    const originals = new Map<string, string>();
    async function preserve(artifact: (typeof evidence.content.artifacts)[number], bytes: Buffer) {
      const filename = path.join(directory, artifact.originalFilename);
      await writeFile(filename, bytes);
      artifact.sha256 = sha256(bytes);
      artifact.byteLength = bytes.length;
      originals.set(artifact.sha256, filename);
    }
    const csv = Buffer.from(
      [
        'Symbol,Series,Date,Open,High,Low,Close,Volume',
        ...rows.map((r) => {
          const bar = r.adjusted ?? r.raw!;
          return [
            f.bundle.stock.symbol,
            f.bundle.stock.series,
            r.sessionDate,
            bar.open,
            bar.high,
            bar.low,
            bar.close,
            r.volume ?? '',
          ].join(',');
        }),
      ].join('\n') + '\n',
    );
    const priceArtifact = evidence.content.artifacts[1]!,
      methodArtifact = evidence.content.artifacts[0]!;
    methodArtifact.originalFilename = 'synthetic-adjustment.html';
    const methodology = Buffer.from(
      `<html><body><h1>ARTIFICIAL ACCEPTANCE EVIDENCE ONLY</h1><pre>${JSON.stringify({
        scenario,
        priceBasis: rows[0]!.provenance.basis,
        version: evidence.content.adjustment.version,
        rule: 'Supplied artificial OHLC, no inferred adjustment factors',
        coverage: evidence.content.generation,
        calendarVersion: calendar.version,
        exceptionalSessions: [
          { date: '2026-11-21', close: '13:00' },
          { date: '2026-11-27', close: '18:00' },
        ],
      })}</pre></body></html>`,
    );
    await preserve(priceArtifact, csv);
    await preserve(methodArtifact, methodology);
    const normalizedHash = marketFingerprint(
      rows.map((r) => ({
        sessionDate: r.sessionDate,
        raw: r.raw,
        adjusted: r.adjusted,
        volume: r.volume,
        provenance: r.provenance,
        qualityFlags: r.qualityFlags,
      })),
    );
    evidence.content.sources[0]!.sha256 = priceArtifact.sha256;
    evidence.content.sources[0]!.normalizedHash = normalizedHash;
    await f.models.ImportBatch.collection.updateOne(
      {},
      {
        $set: {
          'preview.sha256': priceArtifact.sha256,
          'preview.normalizedHash': normalizedHash,
          'preview.fileName': priceArtifact.originalFilename,
          'preview.fileBytes': csv.length,
          'preview.rows': {
            read: rows.length,
            valid: rows.length,
            new: rows.length,
            changed: 0,
            unchanged: 0,
            rejected: 0,
          },
          'preview.quality': {
            valid: true,
            complete: scenario !== 'MISSING_SESSION',
            freshness: 'FRESH',
            expectedSession: rows.at(-1)!.sessionDate,
            latestSession: rows.at(-1)!.sessionDate,
            calendarVersion: calendar.version,
            missingSessions:
              scenario === 'MISSING_SESSION'
                ? [calendar.days.filter((d) => d.isOpen)[80]!.sessionDate]
                : [],
            missingSessionCount: scenario === 'MISSING_SESSION' ? 1 : 0,
            blockingErrorCount: 0,
            warningCount: scenario === 'MISSING_SESSION' ? 1 : 0,
          },
        },
      },
    );
    f.seal();
    f.grants();
    await f.provision();
    const repository = createMarketGovernanceRepository(
      f.connection,
      createGovernanceArtifactVerifier(originals),
      governanceNow,
    );
    const d = f.bundle.time.expectedCompletedSession!;
    const initialCompletion = syntheticCompletion({
      bundle: { ...f.bundle, publication: { ...f.bundle.publication, asOfSession: d } },
      approval: evidence,
      authority: null,
      approvalAt: null,
      authorityReason: 'APPROVAL_MISSING',
    });
    initialCompletion.issuerId = 'EXCLUDED-SYNTHETIC-ACCEPTANCE-ONLY';
    initialCompletion.schedule.sessionType = 'MUHURAT';
    initialCompletion.schedule.continuousCloseAt =
      initialCompletion.schedule.dailyBarCompletedAt = `${d}T12:30:00.000Z`;
    initialCompletion.schedule.dailyBarConvention =
      'Artificial evening session; not an NSE schedule';
    initialCompletion.eod.availableAt = `${d}T13:00:00.000Z`;
    initialCompletion.artifacts[0] = structuredClone(methodArtifact);
    const eodArtifact = initialCompletion.artifacts[1]!;
    const report = Buffer.from(
      JSON.stringify({
        scope: 'SYNTHETIC_TEST_ONLY',
        security: evidence.content.security,
        session: d,
        state: 'FINAL',
        reportVersion: initialCompletion.eod.reportVersion,
        methodologySha256: methodArtifact.sha256,
      }),
    );
    await preserve(eodArtifact, report);
    initialCompletion.eod.sha256 = eodArtifact.sha256;
    let current = nseCompletionEvidenceSchema.parse(initialCompletion),
      eodPresent = true;
    const provider = {
      issuerId: current.issuerId,
      authorityVersion: current.authorityVersion,
      resolve: async ({ stockId, asOf }: { stockId: string; asOf: string }) =>
        eodPresent && stockId === current.stockId && asOf === current.asOf
          ? structuredClone(current)
          : null,
      isCurrent: async (candidate: FrozenAnalysis<NseCompletionEvidence>) => {
        if (!eodPresent || marketFingerprint(candidate) !== marketFingerprint(current))
          return false;
        try {
          for (const artifact of current.artifacts) {
            const file = originals.get(artifact.sha256);
            if (!file) return false;
            await verifyOriginalArtifact(file, artifact);
          }
          return true;
        } catch {
          return false;
        }
      },
    };
    const context = {
      time: { ...f.bundle.time },
      policy: f.policy,
      versions: syntheticReadinessVersions,
    };
    const createService = (afterCapture?: () => Promise<void>) =>
      createTrustedReadinessService({
        repository: async () => ({
          captureReadiness: async (request) => {
            const snapshot = await repository.captureReadiness(request);
            await afterCapture?.();
            return snapshot;
          },
          validateAuthority: (receipt) => repository.validateAuthority(receipt),
        }),
        context: () => context,
        completionProvider: provider,
      });
    const capture = () =>
      repository.captureReadiness({
        stockId: f.bundle.stock.stockId,
        policy: f.policy,
        time: context.time,
      });
    const proposalKey = randomUUID(),
      approvalKey = randomUUID();
    let head: string | null = null;
    const approve = async () => {
      await repository.propose(f.proposerHash, {
        evidence,
        idempotencyKey: proposalKey,
        reason: 'Artificial source/method originals independently hashed',
      });
      const receipt = await repository.decide(f.approverHash, {
        packageHash: evidence.packageHash,
        action: 'APPROVE',
        expectedHeadId: null,
        idempotencyKey: approvalKey,
        reason: 'Independent synthetic reviewer; never an NSE approval',
      });
      head = receipt.eventId;
      return receipt;
    };
    const revoke = async () =>
      repository.decide(f.approverHash, {
        packageHash: evidence.packageHash,
        action: 'REVOKE',
        expectedHeadId: head,
        idempotencyKey: randomUUID(),
        reason: 'Synthetic acceptance revocation',
      });
    const accept = async (afterCapture?: () => Promise<void>) => {
      let once = false;
      const service = createService(
        afterCapture
          ? async () => {
              if (!once) {
                once = true;
                await afterCapture();
              }
            }
          : undefined,
      );
      const production = await service.assess(f.bundle.stock.stockId);
      const denied = () => ({
        scope: 'SYNTHETIC_TEST_ONLY' as const,
        status:
          production.evaluation?.outcome === 'INSUFFICIENT_DATA'
            ? ('INSUFFICIENT_DATA' as const)
            : ('UNAVAILABLE' as const),
        evaluated: production.evaluation,
        eligibility: null,
        actionable: false as const,
        production,
      });
      if (
        production.status !== 'UNAVAILABLE' ||
        production.reasons.length !== 1 ||
        production.reasons[0] !== 'SCREENING_DISABLED' ||
        production.evaluation?.outcome !== 'PREREQUISITES_SATISFIED' ||
        !production.receipt
      )
        return denied();
      if (!(await service.validateReceipt(f.bundle.stock.stockId, production.receipt)))
        return denied();
      const result = composeSyntheticScreening(production.evaluation);
      if (
        marketFingerprint(current) !== production.receipt.completionHash ||
        !(await repository.validateAuthority(production.receipt.authority)) ||
        !(await provider.isCurrent(current))
      )
        return denied();
      return { ...result, production };
    };
    const publishNext = async () => {
      fixture.assertOwned();
      const old = await f.models.DailyPrice.collection.find({ datasetRevision: 7 }).toArray();
      await f.models.DailyPrice.collection.insertMany(
        old.map((row) => ({
          ...row,
          _id: new f.connection.base.Types.ObjectId(),
          datasetRevision: 8,
        })),
      );
      await f.models.Stock.collection.updateOne(
        {},
        {
          $set: {
            'publication.revision': 8,
            'publication.publishedRevision': 8,
            'publication.sourceRevisionKey': marketFingerprint(
              rows.map((row) => ({ ...row, datasetRevision: 8 })),
            ),
          },
          $inc: { __v: 1 },
        },
      );
    };
    const supersede = async () => {
      const next = structuredClone(evidence);
      next.content.artifacts[0]!.source.verificationNotes += '; new synthetic independent review';
      next.packageHash = marketFingerprint(next.content);
      f.capability.grants.forEach((g) => {
        g.packageHashes.push(next.packageHash);
      });
      await f.provision();
      await repository.propose(f.proposerHash, {
        evidence: next,
        idempotencyKey: randomUUID(),
        reason: 'Synthetic replacement evidence',
      });
      const result = await repository.decide(f.approverHash, {
        packageHash: next.packageHash,
        action: 'APPROVE',
        expectedHeadId: head,
        idempotencyKey: randomUUID(),
        reason: 'Synthetic supersession',
      });
      head = result.eventId;
    };
    const stateHash = async () => {
      fixture.assertOwned();
      const db = f.connection.db!,
        collections = await db.listCollections({}, { nameOnly: true }).toArray(),
        values = [];
      for (const c of collections.sort((a, b) => a.name.localeCompare(b.name)))
        values.push({
          name: c.name,
          rows: await db.collection(c.name).find({}).sort({ _id: 1 }).toArray(),
        });
      return marketFingerprint(JSON.parse(JSON.stringify(values)));
    };
    return {
      f,
      repository,
      context,
      provider,
      createService,
      capture,
      approve,
      revoke,
      accept,
      publishNext,
      supersede,
      stateHash,
      closeArchive,
      completion: () => structuredClone(current),
      missingEod: () => {
        eodPresent = false;
      },
      changeAsOf: (asOf: string) => {
        context.time.asOf = asOf;
        current = nseCompletionEvidenceSchema.parse({
          ...current,
          asOf,
          validUntil: '2026-12-01T00:00:00.000Z',
          revision: current.revision + 1,
        });
      },
      tamperMethod: async () => {
        await writeFile(
          originals.get(methodArtifact.sha256)!,
          'Intentionally corrupted synthetic evidence',
        );
      },
      originalHashes: async () => ({
        price: sha256(await readFile(originals.get(priceArtifact.sha256)!)),
        method: sha256(await readFile(originals.get(methodArtifact.sha256)!)),
        eod: sha256(await readFile(originals.get(eodArtifact.sha256)!)),
      }),
      eodOriginalHash: eodArtifact.sha256,
    };
  } catch (error) {
    await closeArchive();
    throw error;
  }
}
