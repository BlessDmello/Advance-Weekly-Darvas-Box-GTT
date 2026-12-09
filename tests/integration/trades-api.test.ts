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
  additionalInput,
} from '../support/declared-purchase-fixtures.js';
import type { ManualPurchaseRequest } from '@darvas/contracts';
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
      CSRF_SECRET: 'c'.repeat(64),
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
  const post = (
    input: ManualPurchaseRequest,
    key: string = randomUUID(),
    version = input.expectedRevisions.portfolioVersion,
  ) =>
    agent
      .post('/api/v1/trades/buys')
      .set('Cookie', cookie)
      .set('Origin', origin)
      .set('X-CSRF-Token', csrf)
      .set('Idempotency-Key', key)
      .set('If-Match', `"${version}"`)
      .send(input);
  return {
    agent,
    cookie,
    csrf,
    tokenHash,
    post,
    get: (path: string) => agent.get(path).set('Cookie', cookie),
  };
}
async function setup(actor = 0) {
  const c = await client(actor),
    v = await initializePurchase({
      repository: f.repository,
      actors: [{ tokenHash: c.tokenHash }],
    });
  return { ...v, c };
}
it.each([0, 1])(
  'allows active owner %s to post/read exact, explicitly unverified purchases',
  async (actor) => {
    const { c, input, portfolioId } = await setup(actor),
      key: string = randomUUID(),
      first = (await c.post(input, key).expect(201)).body;
    expect(first.data.trade.assurance).toMatchObject({
      evidenceKind: 'USER_DECLARED',
      brokerVerification: 'UNVERIFIED',
      strategyCompliance: 'UNASSESSED',
      actionable: false,
      screeningReady: false,
    });
    expect(first.data.trade.originalPriceText).toBe('100.00');
    expect(first.data.trade.source.charges.amount).toBe(null);
    const internal = await f.repository.recordPurchase(c.tokenHash, key, input, purchasePolicy());
    const second = additionalInput(internal);
    const posted = await c.post(second).expect(201);
    expect(posted.body.data.position.averagePurchasePrice.value).toEqual({
      numerator: '301',
      denominator: '3',
    });
    expect(posted.body.data.revisions).toMatchObject({
      positionRevision: 2,
      targetRevision: 2,
      financialCommandRevision: 2,
      allocationRevision: 3,
      streamRevision: 3,
    });
    expect((await c.post(input, key).expect(201)).body).toEqual(first);
    const tradeId = first.data.trade.tradeId as string;
    for (const path of [
      `/api/v1/trades/${tradeId}`,
      `/api/v1/trades/${tradeId}/audit`,
      `/api/v1/trades?portfolioId=${portfolioId}`,
      `/api/v1/portfolios/${portfolioId}/positions`,
    ]) {
      const response = await c.get(path).expect(200);
      expect(response.headers['cache-control']).toBe('no-store');
      const text = JSON.stringify(response.body);
      for (const secret of [
        'originalEvidenceHash',
        'keyHash',
        'intentHash',
        'familyId',
        'authority',
        'sessionToken',
        'unitScopeId',
      ])
        expect(text).not.toContain(secret);
    }
    const firstPage = await c.get(`/api/v1/trades?portfolioId=${portfolioId}&limit=1`).expect(200);
    const secondPage = await c
      .get(
        `/api/v1/trades?portfolioId=${portfolioId}&limit=1&cursor=${firstPage.body.meta.nextCursor}`,
      )
      .expect(200);
    expect(secondPage.body.data[0].tradeId).not.toBe(firstPage.body.data[0].tradeId);
    expect(
      (await c.get(`/api/v1/trades?portfolioId=${portfolioId}&symbol=NOT-A-STOCK`).expect(200)).body
        .data,
    ).toEqual([]);
  },
);
it.each([0, 2])(
  'denies Admin %s access to a Member private purchase/audit/position',
  async (actor) => {
    const { c, input, portfolioId } = await setup(1),
      posted = await c.post(input).expect(201),
      foreign = await client(actor),
      tradeId = posted.body.data.trade.tradeId;
    for (const path of [
      `/api/v1/trades/${tradeId}`,
      `/api/v1/trades/${tradeId}/audit`,
      `/api/v1/trades?portfolioId=${portfolioId}`,
      `/api/v1/portfolios/${portfolioId}/positions`,
    ]) {
      const r = await foreign.get(path).expect(404);
      expect(r.body.error.details).toBeUndefined();
    }
    await foreign.post(input).expect(404);
  },
);
it('requires authentication, valid Origin and session-bound CSRF for posting', async () => {
  const { c, input } = await setup();
  await request(app).post('/api/v1/trades/buys').send(input).expect(401);
  await c.agent
    .post('/api/v1/trades/buys')
    .set('Cookie', c.cookie)
    .set('Origin', origin)
    .send(input)
    .expect(403);
  await c.agent
    .post('/api/v1/trades/buys')
    .set('Cookie', c.cookie)
    .set('Origin', 'https://foreign.invalid')
    .set('X-CSRF-Token', c.csrf)
    .send(input)
    .expect(403);
  const other = await client(1);
  await c.agent
    .post('/api/v1/trades/buys')
    .set('Cookie', c.cookie)
    .set('Origin', origin)
    .set('X-CSRF-Token', other.csrf)
    .send(input)
    .expect(403);
  expect(await f.privateModels.Trade.countDocuments({})).toBe(0);
});
it.each([
  'key',
  'if-match',
  'mismatch',
  'authority',
  'fractional',
  'timestamp',
  'oversize',
  'query',
] as const)('rejects malformed %s input without writes', async (mode) => {
  const { c, input, portfolioId } = await setup();
  if (mode === 'key') await c.post(input, 'bad-key').expect(422);
  if (mode === 'if-match')
    await c.agent
      .post('/api/v1/trades/buys')
      .set('Cookie', c.cookie)
      .set('Origin', origin)
      .set('X-CSRF-Token', c.csrf)
      .set('Idempotency-Key', randomUUID())
      .send(input)
      .expect(422);
  if (mode === 'mismatch') await c.post(input, randomUUID(), 2).expect(422);
  if (mode === 'authority')
    await c.post({ ...input, ownerId: f.actors[0]!.ownerId } as never).expect(422);
  if (mode === 'fractional') {
    input.execution.quantity = '1.2';
    await c.post(input).expect(422);
  }
  if (mode === 'timestamp') {
    input.execution.executedAt = '2026-02-30T10:00:00+05:30';
    await c.post(input).expect(422);
  }
  if (mode === 'oversize') {
    input.execution.notes = 'x'.repeat(40000);
    await c.post(input).expect(413);
  }
  if (mode === 'query') {
    await c.get('/api/v1/trades').expect(422);
    await c.get(`/api/v1/trades?portfolioId=${portfolioId}&limit=101`).expect(422);
  }
  expect(await f.privateModels.Trade.countDocuments({})).toBe(0);
});
it('reports unknown units as review-required and stale revisions as scoped conflicts', async () => {
  const { c, input } = await setup();
  input.execution.unitDeclaration.compatibility = 'UNKNOWN';
  expect((await c.post(input).expect(409)).body.error.code).toBe('UNIT_COMPATIBILITY_UNKNOWN');
  input.execution.unitDeclaration.compatibility = 'DECLARED_COMPATIBLE';
  input.expectedRevisions.streamRevision = 99;
  const r = await c.post(input).expect(409);
  expect(r.body.error).toMatchObject({
    code: 'VERSION_CONFLICT',
    details: { portfolioVersion: 1, positionRevision: 0, targetRevision: 0, allocationRevision: 1 },
  });
});
it('shares a single owner mutation budget across portfolio and purchase routes', async () => {
  const { c, input } = await setup();
  for (let n = 0; n < 15; n++)
    await c.post({ ...input, ownerId: 'forbidden' } as never).expect(422);
  for (let n = 0; n < 15; n++)
    await c.agent
      .post('/api/v1/portfolios')
      .set('Cookie', c.cookie)
      .set('Origin', origin)
      .set('X-CSRF-Token', c.csrf)
      .send({})
      .expect(422);
  await c.post(input).expect(429);
});
it('denies reads and receipt reuse after logout and leaves later workflows unavailable', async () => {
  const { c, input, portfolioId } = await setup(),
    key: string = randomUUID(),
    posted = await c.post(input, key).expect(201);
  for (const path of [`/api/v1/trades/${posted.body.data.trade.tradeId}/charges`])
    await c.agent.post(path).set('Cookie', c.cookie).send({}).expect(404);
  await c.agent
    .post('/api/v1/auth/logout')
    .set('Cookie', c.cookie)
    .set('Origin', origin)
    .set('X-CSRF-Token', c.csrf)
    .send({})
    .expect(204);
  await c.get(`/api/v1/trades?portfolioId=${portfolioId}`).expect(401);
  await c.post(input, key).expect(401);
});
