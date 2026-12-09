import {
  declaredSequenceCommandRequestSchema,
  declaredCapitalRequestSchema,
  accountingResponseSchema,
  accountingAuditResponseSchema,
  accountingAuditQuerySchema,
} from '@darvas/contracts';
import { Router, type RequestHandler } from 'express';
import { privateMutation, privateConfiguration } from '../../modules/portfolio/http-security.js';
import { z } from 'zod';
import {
  portfolioCreateRequestSchema,
  portfolioUpdateRequestSchema,
  portfolioListQuerySchema,
  portfolioIfMatchSchema,
  portfolioResponseSchema,
  portfolioListResponseSchema,
  allocationInitializeRequestSchema,
  allocationResponseSchema,
  allocationListResponseSchema,
  marketObjectIdSchema,
  declaredPositionListResponseSchema,
} from '@darvas/contracts';
import type { ApiEnvironment } from '../../config/env.js';
import type { AuthRuntime } from '../../modules/auth/types.js';
import { requireAuthenticated, requireActiveAccount } from '../../middleware/auth.js';
import type { createCsrf } from '../../middleware/csrf.js';
import {
  portfolioOperation,
  portfolioDto,
  allocationDto,
  rupeesToPaise,
} from '../../modules/portfolio/service.js';
import { positionDto } from '../../modules/portfolio/purchases.js';
import { capitalResponse } from '../../modules/portfolio/capital.js';
import { sequenceResponse } from '../../modules/portfolio/sequences.js';
import { PortfolioApiError } from '../../modules/portfolio/service.js';
import type { PortfolioDependencies } from '../../modules/portfolio/service.js';

export function portfoliosRouter(
  environment: ApiEnvironment,
  auth: AuthRuntime,
  dependencies: PortfolioDependencies,
  security: { secret: string; csrf: ReturnType<typeof createCsrf> },
  ownerLimit: RequestHandler,
) {
  const router = Router();
  router.use(requireAuthenticated(environment, auth), requireActiveAccount);
  router.use(privateConfiguration(environment));
  const mutation = privateMutation(security, ownerLimit);
  const key = (value: unknown) => z.uuid().parse(value);
  const scopeId = (value: unknown) => marketObjectIdSchema.parse(value);
  const page = (query: unknown) => {
    const value = portfolioListQuerySchema.parse(query);
    return { limit: value.limit, ...(value.cursor ? { afterId: value.cursor.slice(3) } : {}) };
  };
  router.post('/', ...mutation, async (req, res) => {
    const input = portfolioCreateRequestSchema.parse(req.body),
      uuid = key(req.get('Idempotency-Key'));
    const result = await portfolioOperation(async () =>
      (await dependencies.repository()).createPortfolio(res.locals.sessionHash, uuid, input),
    );
    res.setHeader('ETag', `"${result.portfolio.version}"`);
    res.status(201).json(portfolioResponseSchema.parse({ data: portfolioDto(result.portfolio) }));
  });
  router.get('/', security.csrf.safeRead, async (req, res) => {
    const query = page(req.query);
    const rows = await portfolioOperation(async () =>
      (await dependencies.repository()).listPortfolios(res.locals.sessionHash, query),
    );
    res.json(
      portfolioListResponseSchema.parse({
        data: rows.map(portfolioDto),
        meta: { nextCursor: rows.length === query.limit ? `p1_${rows.at(-1)!.portfolioId}` : null },
      }),
    );
  });
  router.get('/:portfolioId', security.csrf.safeRead, async (req, res) => {
    const id = scopeId(req.params.portfolioId);
    const portfolio = await portfolioOperation(async () =>
      (await dependencies.repository()).getPortfolio(res.locals.sessionHash, id),
    );
    res.setHeader('ETag', `"${portfolio.version}"`);
    res.json(portfolioResponseSchema.parse({ data: portfolioDto(portfolio) }));
  });
  router.patch('/:portfolioId', ...mutation, async (req, res) => {
    const id = scopeId(req.params.portfolioId),
      input = portfolioUpdateRequestSchema.parse(req.body);
    const version = portfolioIfMatchSchema.parse(req.get('If-Match')),
      uuid = key(req.get('Idempotency-Key'));
    const result = await portfolioOperation(async () =>
      (await dependencies.repository()).renamePortfolio(res.locals.sessionHash, uuid, {
        portfolioId: id,
        name: input.name,
        expectedPortfolioVersion: version,
      }),
    );
    res.setHeader('ETag', `"${result.portfolio.version}"`);
    res.json(portfolioResponseSchema.parse({ data: portfolioDto(result.portfolio) }));
  });
  router.get(
    '/:portfolioId/positions/:positionId/capital-outcome',
    security.csrf.safeRead,
    async (req, res) => {
      const pid = scopeId(req.params.portfolioId),
        positionId = scopeId(req.params.positionId);
      const result = await portfolioOperation(async () =>
        (await dependencies.repository()).capitalOutcome(res.locals.sessionHash, pid, positionId),
      );
      res.json(capitalResponse(result));
    },
  );
  router.post(
    '/:portfolioId/positions/:positionId/capital-outcome',
    ...mutation,
    async (req, res) => {
      const pid = scopeId(req.params.portfolioId),
        positionId = scopeId(req.params.positionId),
        input = declaredCapitalRequestSchema.parse(req.body),
        uuid = key(req.get('Idempotency-Key')),
        version = portfolioIfMatchSchema.parse(req.get('If-Match'));
      if (version !== input.expectedRevisions.portfolioVersion)
        throw new PortfolioApiError(
          422,
          'VALIDATION_ERROR',
          'If-Match must match the declared portfolio revision.',
        );
      const result = await portfolioOperation(async () =>
        (await dependencies.repository()).applyCapitalOutcome(
          res.locals.sessionHash,
          pid,
          positionId,
          uuid,
          input,
          dependencies.policy(),
        ),
      );
      res.setHeader('ETag', `"${result.revisions.portfolioVersion}"`);
      res.status(201).json(capitalResponse(result));
    },
  );
  router.get(
    '/:portfolioId/positions/:positionId/accounting',
    security.csrf.safeRead,
    async (req, res) => {
      const pid = scopeId(req.params.portfolioId),
        positionId = scopeId(req.params.positionId);
      const data = await portfolioOperation(async () =>
        (await dependencies.repository()).accounting(res.locals.sessionHash, pid, positionId),
      );
      res.json(accountingResponseSchema.parse({ data }));
    },
  );
  router.get(
    '/:portfolioId/positions/:positionId/accounting/audit',
    security.csrf.safeRead,
    async (req, res) => {
      const pid = scopeId(req.params.portfolioId),
        positionId = scopeId(req.params.positionId),
        q = accountingAuditQuerySchema.parse(req.query),
        query = {
          limit: q.limit,
          ...(q.cursor ? { afterRevision: Number(q.cursor.slice(3)) } : {}),
        };
      const rows = await portfolioOperation(async () =>
        (await dependencies.repository()).accountingAudit(
          res.locals.sessionHash,
          pid,
          positionId,
          query,
        ),
      );
      res.json(
        accountingAuditResponseSchema.parse({
          data: rows.rows.map(({ id: _id, ...row }) => {
            void _id;
            return row;
          }),
          meta: {
            initialAssessment: rows.initialAssessment,
            nextCursor:
              rows.rows.length === query.limit
                ? `a1_${rows.rows.at(-1)!.accounting.accountingRevision}`
                : null,
          },
        }),
      );
    },
  );
  router.get('/:portfolioId/positions', security.csrf.safeRead, async (req, res) => {
    const query = page(req.query);
    const rows = await portfolioOperation(async () =>
      (await dependencies.repository()).positions(
        res.locals.sessionHash,
        scopeId(req.params.portfolioId),
        query,
      ),
    );
    res.json(
      declaredPositionListResponseSchema.parse({
        data: rows.map((v) => positionDto(v.record)),
        meta: { nextCursor: rows.length === query.limit ? `p1_${rows.at(-1)!.id}` : null },
      }),
    );
  });
  router.get('/:portfolioId/allocations', security.csrf.safeRead, async (req, res) => {
    const id = scopeId(req.params.portfolioId),
      query = page(req.query);
    const rows = await portfolioOperation(async () =>
      (await dependencies.repository()).allocations(res.locals.sessionHash, id, query),
    );
    res.json(
      allocationListResponseSchema.parse({
        data: rows.records.map(({ record }) => allocationDto(record, rows.portfolio.version)),
        meta: {
          nextCursor: rows.records.length === query.limit ? `p1_${rows.records.at(-1)!.id}` : null,
        },
      }),
    );
  });
  router.get('/:portfolioId/allocations/:stockId', security.csrf.safeRead, async (req, res) => {
    const id = scopeId(req.params.portfolioId),
      stockId = scopeId(req.params.stockId);
    const rows = await portfolioOperation(async () =>
      (await dependencies.repository()).allocations(res.locals.sessionHash, id, {}, stockId),
    );
    res.json(
      allocationResponseSchema.parse({
        data: allocationDto(rows.records[0]!.record, rows.portfolio.version),
      }),
    );
  });
  router.post(
    '/:portfolioId/allocations/:stockId/advance-sequence',
    ...mutation,
    async (req, res) => {
      const pid = scopeId(req.params.portfolioId),
        stockId = scopeId(req.params.stockId),
        input = declaredSequenceCommandRequestSchema.parse(req.body),
        uuid = key(req.get('Idempotency-Key')),
        version = portfolioIfMatchSchema.parse(req.get('If-Match'));
      if (version !== input.expectedRevisions.portfolioVersion)
        throw new PortfolioApiError(
          422,
          'VALIDATION_ERROR',
          'If-Match must match the declared portfolio revision.',
        );
      const result = await portfolioOperation(async () =>
        (await dependencies.repository()).advanceSequence(
          res.locals.sessionHash,
          pid,
          stockId,
          uuid,
          input,
          dependencies.policy(),
        ),
      );
      res.setHeader('ETag', `"${result.transition.appliedRevisions.portfolioVersion}"`);
      res.status(200).json(sequenceResponse(result));
    },
  );
  router.put('/:portfolioId/allocations/:stockId', ...mutation, async (req, res) => {
    const id = scopeId(req.params.portfolioId),
      stockId = scopeId(req.params.stockId),
      input = allocationInitializeRequestSchema.parse(req.body);
    const version = portfolioIfMatchSchema.parse(req.get('If-Match')),
      uuid = key(req.get('Idempotency-Key'));
    const result = await portfolioOperation(async () =>
      (await dependencies.repository()).initializeAllocation(
        res.locals.sessionHash,
        uuid,
        {
          portfolioId: id,
          stockId,
          expectedPortfolioVersion: version,
          initialTargetPaise: rupeesToPaise(input.initialTarget),
          expectedStreamRevision: input.expectedStreamRevision,
          expectedFinancialCommandRevision: input.expectedFinancialCommandRevision,
          reason: input.reason,
        },
        dependencies.policy(),
      ),
    );
    res.json(
      allocationResponseSchema.parse({
        data: allocationDto(result.stream!, result.portfolio.version),
      }),
    );
  });
  return router;
}
