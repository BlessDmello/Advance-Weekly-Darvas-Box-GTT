import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import request from 'supertest';
import {
  declaredSaleResponseSchema,
  currentTradeResponseSchema,
  currentTradeAuditResponseSchema,
  declaredPositionListResponseSchema,
} from '@darvas/contracts';
import { createApp } from '../../apps/api/src/app.js';
import { parseEnvironment } from '../../apps/api/src/config/env.js';
import { hashToken } from '../../apps/api/src/modules/auth/tokens.js';
import { startPortfolioFixture } from '../support/portfolio-fixtures.js';
import { successorClosureFixture } from '../support/declared-successor-closure-fixtures.js';
import { purchasePolicy } from '../support/declared-purchase-fixtures.js';
import { chargeRequest } from '../support/declared-accounting-fixtures.js';
const origin = 'http://127.0.0.1:3000';
let f: Awaited<ReturnType<typeof startPortfolioFixture>>, app: ReturnType<typeof createApp>;
beforeAll(async () => {
  f = await startPortfolioFixture();
});
beforeEach(async () => {
  await f.reset();
  app = createApp(
    parseEnvironment({
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      WEB_ORIGIN: origin,
      CSRF_SECRET: 's'.repeat(64),
    }),
    f.runtime,
    undefined,
    undefined,
    { repository: async () => f.repository, policy: purchasePolicy },
  );
});
afterAll(async () => {
  await f?.close();
});
async function client(actor = 0) {
  const raw = randomBytes(32).toString('base64url'),
    cookie = `adb_session=${raw}`,
    agent = request.agent(app);
  await f.models.Session.create({
    userId: f.actors[actor]!.ownerId,
    sessionTokenHash: hashToken(raw),
    expiresAt: new Date(Date.now() + 3600000),
  });
  const csrf = (await agent.get('/api/v1/auth/csrf').set('Cookie', cookie).expect(200)).body.data
    .csrfToken as string;
  return {
    agent,
    cookie,
    csrf,
    get: (p: string) => agent.get(p).set('Cookie', cookie),
    post: (p: string, v: object, key = randomUUID()) =>
      agent
        .post(p)
        .set('Cookie', cookie)
        .set('Origin', origin)
        .set('X-CSRF-Token', csrf)
        .set('Idempotency-Key', key)
        .set('If-Match', '"1"')
        .send(v),
  };
}
it.each([0, 1])('posts and privately reads a closed successor for owner %s', async (actor) => {
  const x = await successorClosureFixture(f, actor, true),
    c = await client(actor),
    key = randomUUID(),
    r = await c.post('/api/v1/trades/sells', x.saleInput, key).expect(201);
  expect(declaredSaleResponseSchema.safeParse(r.body).success).toBe(true);
  expect(r.headers['cache-control']).toBe('no-store');
  expect(r.headers.etag).toBe('"1"');
  expect(r.body.data.position).toMatchObject({
    sequenceNo: 2,
    status: 'CLOSED',
    policyVersion: 'declared-successor-closure-v1',
    openQuantity: '0',
    positionRevision: 3,
    targetRevision: 2,
  });
  expect(r.body.data.accounting).toMatchObject({
    capitalApplied: false,
    netGainAvailability: 'NOT_CALCULATED',
  });
  expect(JSON.stringify(r.body)).not.toMatch(
    /ownerId|familyId|originHash|originalEvidenceHash|purchaseEvidenceHash|advancementProofHash|stockReferenceVersion|keyHash|intentHash/,
  );
  const id = r.body.data.trade.tradeId,
    positionId = r.body.data.position.positionId;
  const detail = await c.get(`/api/v1/trades/${id}`).expect(200);
  expect(currentTradeResponseSchema.safeParse(detail.body).success).toBe(true);
  const audit = await c.get(`/api/v1/trades/${id}/audit`).expect(200);
  expect(currentTradeAuditResponseSchema.safeParse(audit.body).success).toBe(true);
  const positions = await c.get(`/api/v1/portfolios/${x.portfolioId}/positions`).expect(200);
  expect(declaredPositionListResponseSchema.safeParse(positions.body).success).toBe(true);
  expect(positions.body.data).toHaveLength(2);
  expect(
    (await c.get(`/api/v1/trades?portfolioId=${x.portfolioId}`).expect(200)).body.data,
  ).toHaveLength(5);
  for (const v of [detail, audit, positions]) {
    expect(v.headers['cache-control']).toBe('no-store');
    expect(JSON.stringify(v.body)).not.toMatch(
      /ownerId|familyId|originHash|originalEvidenceHash|keyHash|intentHash/,
    );
  }
  await f.repository.renamePortfolio(x.token, randomUUID(), {
    portfolioId: x.portfolioId,
    expectedPortfolioVersion: 1,
    name: 'Artificial later rename',
  });
  expect((await c.post('/api/v1/trades/sells', x.saleInput, key).expect(201)).body).toEqual(r.body);
  const account = await c
    .get(`/api/v1/portfolios/${x.portfolioId}/positions/${positionId}/accounting`)
    .expect(200);
  expect(account.body.data.accounting.capitalApplied).toBe(false);
  expect(
    (
      await c
        .get(`/api/v1/portfolios/${x.portfolioId}/positions/${x.positionId}/accounting`)
        .expect(200)
    ).body.data.accounting.capitalApplied,
  ).toBe(true);
});
it.each([0, 2])('denies foreign Admin %s without revealing private revisions', async (actor) => {
  const x = await successorClosureFixture(f, 1),
    r = await f.repository.recordSale(x.token, randomUUID(), x.saleInput, purchasePolicy()),
    c = await client(actor);
  for (const v of [
    await c.post('/api/v1/trades/sells', x.saleInput).expect(404),
    await c.get(`/api/v1/trades/${r.trade.tradeId}`).expect(404),
    await c.get(`/api/v1/trades/${r.trade.tradeId}/audit`).expect(404),
    await c.get(`/api/v1/portfolios/${x.portfolioId}/positions`).expect(404),
  ])
    expect(JSON.stringify(v.body)).not.toMatch(/details|Revision|positionId|TargetPaise/);
});
it('denies anonymous, missing CSRF and foreign Origin before posting', async () => {
  const x = await successorClosureFixture(f),
    c = await client();
  await request(app).post('/api/v1/trades/sells').send(x.saleInput).expect(401);
  await c.agent
    .post('/api/v1/trades/sells')
    .set('Cookie', c.cookie)
    .set('Origin', origin)
    .send(x.saleInput)
    .expect(403);
  await c.agent
    .post('/api/v1/trades/sells')
    .set('Cookie', c.cookie)
    .set('Origin', 'https://foreign.invalid')
    .set('X-CSRF-Token', c.csrf)
    .send(x.saleInput)
    .expect(403);
  expect(await f.privateModels.Trade.countDocuments({ side: 'SELL' })).toBe(1);
});
it.each([
  'origin',
  'policyVersion',
  'role',
  'ownerId',
  'sequenceNo',
  'confirmation',
  'missing-key',
  'weak-ifmatch',
  'wrong-ifmatch',
])('rejects malformed %s', async (mode) => {
  const x = await successorClosureFixture(f),
    c = await client(),
    v: Record<string, unknown> = structuredClone(x.saleInput);
  if (['origin', 'policyVersion', 'role', 'ownerId', 'sequenceNo'].includes(mode))
    v[mode] = 'forged';
  if (mode === 'confirmation') (v.execution as Record<string, unknown>).manuallyConfirmed = false;
  let r = c.agent
    .post('/api/v1/trades/sells')
    .set('Cookie', c.cookie)
    .set('Origin', origin)
    .set('X-CSRF-Token', c.csrf)
    .set('If-Match', mode === 'weak-ifmatch' ? 'W/"1"' : mode === 'wrong-ifmatch' ? '"2"' : '"1"');
  if (mode !== 'missing-key') r = r.set('Idempotency-Key', randomUUID());
  await r.send(v).expect(422);
  expect(await f.privateModels.Trade.countDocuments({ side: 'SELL' })).toBe(1);
});
it.each(['partial', 'below', 'units', 'stale'] as const)(
  'denies invalid %s with stable public errors',
  async (mode) => {
    const x = await successorClosureFixture(f),
      c = await client(),
      v = structuredClone(x.saleInput);
    if (mode === 'partial') v.execution.quantity = '1';
    if (mode === 'below') v.execution.executionPrice = '95.505999';
    if (mode === 'units') v.execution.unitDeclaration.compatibility = 'UNKNOWN';
    if (mode === 'stale') v.expectedRevisions.streamRevision++;
    await c.post('/api/v1/trades/sells', v).expect(409);
    expect(await f.privateModels.Trade.countDocuments({ side: 'SELL' })).toBe(1);
  },
);
it('permits accounting reads but keeps stale amendments, capital and sequence 3 denied', async () => {
  const x = await successorClosureFixture(f),
    c = await client(),
    r = (await c.post('/api/v1/trades/sells', x.saleInput).expect(201)).body.data,
    pid = r.position.positionId;
  const change = chargeRequest(x.closed, r.trade.tradeId, '0');
  await c.agent
    .patch(`/api/v1/trades/${r.trade.tradeId}`)
    .set('Cookie', c.cookie)
    .set('Origin', origin)
    .set('X-CSRF-Token', c.csrf)
    .set('If-Match', '"1"')
    .set('Idempotency-Key', randomUUID())
    .send(change)
    .expect(409);
  for (const suffix of ['accounting', 'accounting/audit'])
    await c.get(`/api/v1/portfolios/${x.portfolioId}/positions/${pid}/${suffix}`).expect(200);
  expect(
    (
      await c
        .post(
          `/api/v1/portfolios/${x.portfolioId}/positions/${pid}/capital-outcome`,
          x.capitalInput,
        )
        .expect(409)
    ).body.error.code,
  ).toBe('VERSION_CONFLICT');
  expect((await c.post(x.path, x.advancementInput).expect(409)).body.error.code).toBe(
    'SEQUENCE_ALREADY_ADVANCED',
  );
});
