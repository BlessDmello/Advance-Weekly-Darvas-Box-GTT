import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../apps/api/src/app.js';
import { parseEnvironment } from '../../apps/api/src/config/env.js';
import { hashToken } from '../../apps/api/src/modules/auth/tokens.js';
import { startPortfolioFixture } from '../support/portfolio-fixtures.js';
import {
  initializePurchase,
  purchasePolicy,
  saleInput,
} from '../support/declared-purchase-fixtures.js';
import { declaredTradeApiErrorSchema } from '@darvas/contracts';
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
    tokenHash = hashToken(raw);
  await f.models.Session.create({
    userId: f.actors[actor]!.ownerId,
    sessionTokenHash: tokenHash,
    expiresAt: new Date(Date.now() + 3600000),
  });
  const agent = request.agent(app),
    cookie = `adb_session=${raw}`;
  const csrf = (await agent.get('/api/v1/auth/csrf').set('Cookie', cookie).expect(200)).body.data
    .csrfToken as string;
  const post = (body: object, key: string = randomUUID(), version = 1) =>
    agent
      .post('/api/v1/trades/sells')
      .set('Cookie', cookie)
      .set('Origin', origin)
      .set('X-CSRF-Token', csrf)
      .set('Idempotency-Key', key)
      .set('If-Match', `"${version}"`)
      .send(body);
  return {
    agent,
    cookie,
    csrf,
    post,
    get: (path: string) => agent.get(path).set('Cookie', cookie),
  };
}
async function setup(actor = 0) {
  const c = await client(actor),
    initial = await initializePurchase(f, actor),
    buy = await f.repository.recordPurchase(
      initial.token,
      randomUUID(),
      initial.input,
      purchasePolicy(),
    );
  return { ...initial, buy, c, input: saleInput(buy) };
}
it.each([0, 1])(
  'allows verified owner role %s to post full sale and read private closed/accounting data',
  async (actor) => {
    const { c, input, portfolioId } = await setup(actor),
      key = randomUUID(),
      response = await c.post(input, key).expect(201),
      data = response.body.data;
    expect(data.trade).toMatchObject({
      side: 'SELL',
      originalPriceText: '107.000',
      assurance: {
        evidenceKind: 'USER_DECLARED',
        brokerVerification: 'UNVERIFIED',
        strategyCompliance: 'UNASSESSED',
        actionable: false,
        screeningReady: false,
      },
    });
    expect(data.position).toMatchObject({
      status: 'CLOSED',
      openQuantity: '0',
      positionRevision: 2,
      targetRevision: 1,
    });
    expect(data.accounting).toMatchObject({
      phase: 'CLOSED_AWAITING_CHARGES',
      capitalApplied: false,
      netGainAvailability: 'NOT_CALCULATED',
    });
    expect(response.headers.etag).toBe('"1"');
    expect((await c.post(input, key).expect(201)).body).toEqual(response.body);
    for (const path of [
      `/api/v1/trades/${data.trade.tradeId}`,
      `/api/v1/trades/${data.trade.tradeId}/audit`,
      `/api/v1/trades?portfolioId=${portfolioId}`,
      `/api/v1/portfolios/${portfolioId}/positions`,
    ]) {
      const r = await c.get(path).expect(200);
      expect(r.headers['cache-control']).toBe('no-store');
      expect(JSON.stringify(r.body)).not.toMatch(
        /originalEvidenceHash|purchaseEvidenceHash|keyHash|intentHash|familyId|unitScopeId/,
      );
    }
    const positions = await c.get(`/api/v1/portfolios/${portfolioId}/positions`).expect(200);
    expect(positions.body.data[0].accounting).toEqual(data.accounting);
    expect(await f.privateModels.CapitalLedger.countDocuments({})).toBe(0);
  },
);
it.each([0, 2])('denies foreign Admin %s sale, closed position and audit access', async (actor) => {
  const { c, input, portfolioId } = await setup(1),
    foreign = await client(actor);
  const r = await foreign.post(input).expect(404);
  expect(r.body.error.details).toBeUndefined();
  const closed = await c.post(input).expect(201);
  for (const path of [
    `/api/v1/trades/${closed.body.data.trade.tradeId}`,
    `/api/v1/trades/${closed.body.data.trade.tradeId}/audit`,
    `/api/v1/portfolios/${portfolioId}/positions`,
  ])
    await foreign.get(path).expect(404);
});
it('enforces session authentication, Origin and session-bound CSRF before sale input', async () => {
  const { c, input } = await setup();
  await request(app).post('/api/v1/trades/sells').send(input).expect(401);
  await c.agent
    .post('/api/v1/trades/sells')
    .set('Cookie', c.cookie)
    .set('Origin', origin)
    .send(input)
    .expect(403);
  await c.agent
    .post('/api/v1/trades/sells')
    .set('Cookie', c.cookie)
    .set('Origin', 'https://foreign.invalid')
    .set('X-CSRF-Token', c.csrf)
    .send(input)
    .expect(403);
  const other = await client(1);
  await c.agent
    .post('/api/v1/trades/sells')
    .set('Cookie', c.cookie)
    .set('Origin', origin)
    .set('X-CSRF-Token', other.csrf)
    .send(input)
    .expect(403);
  expect(await f.privateModels.Trade.countDocuments({ side: 'SELL' })).toBe(0);
});
it.each([
  'key',
  'if-match',
  'mismatch',
  'authority',
  'touch',
  'confirmation',
  'quantity',
  'timestamp',
  'oversize',
] as const)('rejects malformed %s sale input', async (mode) => {
  const { c, input } = await setup();
  if (mode === 'key') await c.post(input, 'invalid-key').expect(422);
  if (mode === 'if-match')
    await c.agent
      .post('/api/v1/trades/sells')
      .set('Cookie', c.cookie)
      .set('Origin', origin)
      .set('X-CSRF-Token', c.csrf)
      .set('Idempotency-Key', randomUUID())
      .send(input)
      .expect(422);
  if (mode === 'mismatch') await c.post(input, randomUUID(), 2).expect(422);
  if (mode === 'authority') await c.post({ ...input, ownerId: f.actors[0]!.ownerId }).expect(422);
  if (mode === 'touch') await c.post({ ...input, targetTouchedEventId: 'invented' }).expect(422);
  if (mode === 'confirmation') {
    const v = structuredClone(input);
    v.execution.manuallyConfirmed = false as never;
    await c.post(v).expect(422);
  }
  if (mode === 'quantity') {
    input.execution.quantity = '1.5';
    await c.post(input).expect(422);
  }
  if (mode === 'timestamp') {
    input.execution.executedAt = '2026-01-07';
    await c.post(input).expect(422);
  }
  if (mode === 'oversize') {
    input.execution.notes = 'x'.repeat(40000);
    await c.post(input).expect(413);
  }
  expect(await f.privateModels.Trade.countDocuments({ side: 'SELL' })).toBe(0);
});
it.each(['partial', 'below', 'stale', 'units'] as const)(
  'returns an explicit safe %s conflict',
  async (mode) => {
    const { c, input } = await setup();
    if (mode === 'partial') input.execution.quantity = '1';
    if (mode === 'below') input.execution.executionPrice = '105.99';
    if (mode === 'stale') input.expectedRevisions.allocationRevision = 99;
    if (mode === 'units') input.execution.unitDeclaration.compatibility = 'UNKNOWN';
    const r = await c.post(input).expect(409);
    expect(declaredTradeApiErrorSchema.safeParse(r.body).success).toBe(true);
    if (mode === 'stale')
      expect(r.body.error.details).toMatchObject({
        positionRevision: 1,
        targetRevision: 1,
        allocationRevision: 2,
      });
  },
);
it('shares the owner mutation budget with purchase and portfolio commands', async () => {
  const { c, input } = await setup();
  for (let i = 0; i < 15; i++) await c.post({ ...input, unexpected: true }).expect(422);
  for (let i = 0; i < 15; i++)
    await c.agent
      .post('/api/v1/trades/buys')
      .set('Cookie', c.cookie)
      .set('Origin', origin)
      .set('X-CSRF-Token', c.csrf)
      .send({})
      .expect(422);
  await c.post(input).expect(429);
});
it('preserves sale receipts, protects capital and advancement, and leaves charge aliases unimplemented', async () => {
  const { c, input, portfolioId } = await setup(),
    key = randomUUID(),
    closed = await c.post(input, key).expect(201);
  await c
    .post({ ...input, execution: { ...input.execution, executionPrice: '108.00' } }, key)
    .expect(409);
  await c.post(input).expect(409);
  await c.agent
    .post(`/api/v1/trades/${closed.body.data.trade.tradeId}/charges`)
    .set('Cookie', c.cookie)
    .send({})
    .expect(404);
  await c.agent
    .post(`/api/v1/portfolios/${portfolioId}/allocations/${input.stockId}/advance-sequence`)
    .set('Cookie', c.cookie)
    .send({})
    .expect(403);
  await c.agent
    .post(`/api/v1/portfolios/${portfolioId}/positions/${input.positionId}/capital-outcome`)
    .set('Cookie', c.cookie)
    .send({})
    .expect(403);
  await c.agent
    .patch(`/api/v1/trades/${closed.body.data.trade.tradeId}/charges`)
    .set('Cookie', c.cookie)
    .send({})
    .expect(404);
  await c.agent
    .post('/api/v1/auth/logout')
    .set('Cookie', c.cookie)
    .set('Origin', origin)
    .set('X-CSRF-Token', c.csrf)
    .send({})
    .expect(204);
  await c.post(input, key).expect(401);
  await c.get(`/api/v1/portfolios/${portfolioId}/positions`).expect(401);
});
