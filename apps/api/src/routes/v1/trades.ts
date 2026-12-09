import {
  declaredChargeRequestSchema,
  chargeAmendmentResponseSchema,
  currentTradeResponseSchema,
  currentTradeListResponseSchema,
  currentTradeAuditResponseSchema,
} from '@darvas/contracts';
import { currentTradeDto, currentAuditDto } from '../../modules/portfolio/accounting.js';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import {
  manualPurchaseRequestSchema,
  manualFullClosureRequestSchema,
  declaredSaleResponseSchema,
  portfolioIfMatchSchema,
  portfolioListQuerySchema,
  marketObjectIdSchema,
  tradeListQuerySchema,
  declaredPurchaseResponseSchema,
} from '@darvas/contracts';
import type { ApiEnvironment } from '../../config/env.js';
import type { AuthRuntime } from '../../modules/auth/types.js';
import type { createCsrf } from '../../middleware/csrf.js';
import { requireAuthenticated, requireActiveAccount } from '../../middleware/auth.js';
import { privateConfiguration, privateMutation } from '../../modules/portfolio/http-security.js';
import {
  portfolioOperation,
  PortfolioApiError,
  type PortfolioDependencies,
} from '../../modules/portfolio/service.js';
import { tradeDto, positionDto } from '../../modules/portfolio/purchases.js';
export function tradesRouter(
  environment: ApiEnvironment,
  auth: AuthRuntime,
  dependencies: PortfolioDependencies,
  security: { csrf: ReturnType<typeof createCsrf> },
  ownerLimit: RequestHandler,
) {
  const router = Router();
  const guards = [
    requireAuthenticated(environment, auth),
    requireActiveAccount,
    privateConfiguration(environment),
  ];
  const mutation = privateMutation(security, ownerLimit);
  const page = (q: { limit: number; cursor?: string | undefined }) => ({
    limit: q.limit,
    ...(q.cursor ? { afterId: q.cursor.slice(3) } : {}),
  });
  const meta = (rows: readonly { id: string }[], limit: number) => ({
    nextCursor: rows.length === limit ? `p1_${rows.at(-1)!.id}` : null,
  });
  router.post('/buys', ...guards, ...mutation, async (req, res) => {
    const input = manualPurchaseRequestSchema.parse(req.body),
      key = z.uuid().parse(req.get('Idempotency-Key')),
      version = portfolioIfMatchSchema.parse(req.get('If-Match'));
    if (version !== input.expectedRevisions.portfolioVersion)
      throw new PortfolioApiError(
        422,
        'VALIDATION_ERROR',
        'If-Match must match the declared portfolio revision.',
      );
    const result = await portfolioOperation(async () =>
      (await dependencies.repository()).recordPurchase(
        res.locals.sessionHash,
        key,
        input,
        dependencies.policy(),
      ),
    );
    res.setHeader('ETag', `"${result.portfolio.version}"`);
    res.status(201).json(
      declaredPurchaseResponseSchema.parse({
        data: {
          trade: tradeDto(result.trade),
          position: positionDto(result.position),
          revisions: {
            portfolioVersion: result.portfolio.version,
            streamRevision: result.stream.streamRevision,
            financialCommandRevision: result.stream.financialCommandRevision,
            allocationRevision: result.stream.allocationRevision,
            positionRevision: result.position.positionRevision,
            targetRevision: result.position.targetRevision,
          },
        },
      }),
    );
  });
  router.post('/sells', ...guards, ...mutation, async (req, res) => {
    const input = manualFullClosureRequestSchema.parse(req.body),
      key = z.uuid().parse(req.get('Idempotency-Key')),
      version = portfolioIfMatchSchema.parse(req.get('If-Match'));
    if (version !== input.expectedRevisions.portfolioVersion)
      throw new PortfolioApiError(
        422,
        'VALIDATION_ERROR',
        'If-Match must match the declared portfolio revision.',
      );
    const result = await portfolioOperation(async () =>
      (await dependencies.repository()).recordSale(
        res.locals.sessionHash,
        key,
        input,
        dependencies.policy(),
      ),
    );
    res.setHeader('ETag', `"${result.portfolio.version}"`);
    res.status(201).json(
      declaredSaleResponseSchema.parse({
        data: {
          trade: tradeDto(result.trade),
          position: positionDto(result.position),
          accounting: result.position.accounting,
          revisions: {
            portfolioVersion: result.portfolio.version,
            streamRevision: result.stream.streamRevision,
            financialCommandRevision: result.stream.financialCommandRevision,
            allocationRevision: result.stream.allocationRevision,
            positionRevision: result.position.positionRevision,
            targetRevision: result.position.targetRevision,
          },
        },
      }),
    );
  });
  router.patch('/:tradeId', ...guards, ...mutation, async (req, res) => {
    const id = marketObjectIdSchema.parse(req.params.tradeId),
      input = declaredChargeRequestSchema.parse(req.body),
      key = z.uuid().parse(req.get('Idempotency-Key')),
      version = portfolioIfMatchSchema.parse(req.get('If-Match'));
    if (version !== input.expectedTradeRevision)
      throw new PortfolioApiError(
        422,
        'VALIDATION_ERROR',
        'If-Match must match the declared trade revision.',
      );
    const result = await portfolioOperation(async () =>
      (await dependencies.repository()).amendCharges(res.locals.sessionHash, id, key, input),
    );
    res.setHeader('ETag', `"${result.trade.revision}"`);
    res.json(
      chargeAmendmentResponseSchema.parse({
        data: { trade: result.trade, accounting: result.accounting, revisions: result.revisions },
      }),
    );
  });
  router.get('/', ...guards, security.csrf.safeRead, async (req, res) => {
    const q = tradeListQuerySchema.parse(req.query);
    const rows = await portfolioOperation(async () =>
      (await dependencies.repository()).trades(
        res.locals.sessionHash,
        q.portfolioId,
        page(q),
        q.stockId,
        q.symbol,
      ),
    );
    res.json(
      currentTradeListResponseSchema.parse({
        data: rows.map((v) => currentTradeDto(v.record)),
        meta: meta(rows, q.limit),
      }),
    );
  });
  router.get('/:tradeId/audit', ...guards, security.csrf.safeRead, async (req, res) => {
    const q = portfolioListQuerySchema.parse(req.query),
      id = marketObjectIdSchema.parse(req.params.tradeId);
    const rows = await portfolioOperation(async () =>
      (await dependencies.repository()).tradeAudit(res.locals.sessionHash, id, page(q)),
    );
    res.json(
      currentTradeAuditResponseSchema.parse({
        data: rows.map((v) => currentAuditDto(v.record)),
        meta: meta(rows, q.limit),
      }),
    );
  });
  router.get('/:tradeId', ...guards, security.csrf.safeRead, async (req, res) => {
    const id = marketObjectIdSchema.parse(req.params.tradeId);
    const row = await portfolioOperation(async () =>
      (await dependencies.repository()).trade(res.locals.sessionHash, id),
    );
    res.setHeader('ETag', `"${row.revision}"`);
    res.json(currentTradeResponseSchema.parse({ data: currentTradeDto(row) }));
  });
  return router;
}
