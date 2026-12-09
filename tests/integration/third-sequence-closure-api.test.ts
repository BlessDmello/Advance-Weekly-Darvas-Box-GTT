import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../apps/api/src/app.js';
import { parseEnvironment } from '../../apps/api/src/config/env.js';
import { hashToken } from '../../apps/api/src/modules/auth/tokens.js';
import {
  declaredSaleResponseSchema as saleResponseSchema,
  declaredPositionListResponseSchema as positionsResponseSchema,
  declaredTradeResponseSchema as tradeDetailResponseSchema,
  declaredTradeAuditResponseSchema as tradeAuditResponseSchema,
} from '@darvas/contracts';
import { startPortfolioFixture } from '../support/portfolio-fixtures.js';
import { thirdFixture, thirdSaleInput } from '../support/declared-third-sequence-fixtures.js';
import { purchasePolicy } from '../support/declared-purchase-fixtures.js';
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
    cookie,
    csrf,
    agent,
    get: (path: string) => agent.get(path).set('Cookie', cookie),
    post: (path: string, input: object, key = randomUUID()) =>
      agent
        .post(path)
        .set('Cookie', cookie)
        .set('Origin', origin)
        .set('X-CSRF-Token', csrf)
        .set('Idempotency-Key', key)
        .set('If-Match', '"1"')
        .send(input),
  };
}

it.each([0, 1])(
  'posts and reads a private third full-sale response for owner %s',
  async (actor) => {
    const x = await thirdFixture(f, actor),
      first = await f.repository.recordPurchase(x.token, randomUUID(), x.input, purchasePolicy());
    const input = thirdSaleInput(first),
      c = await client(actor),
      key = randomUUID();
    const r = await c.post('/api/v1/trades/sells', input, key).expect(201);
    expect(saleResponseSchema.safeParse(r.body).success).toBe(true);
    expect(r.headers['cache-control']).toContain('no-store');
    expect(r.body.data.position).toMatchObject({
      sequenceNo: 3,
      status: 'CLOSED',
      openQuantity: '0',
      policyVersion: 'declared-third-sequence-closure-v1',
    });
    expect(r.body.data.accounting).toMatchObject({
      capitalApplied: false,
      netGainAvailability: 'NOT_CALCULATED',
    });
    expect(JSON.stringify(r.body)).not.toMatch(
      /ownerId|familyId|originHash|priorOutcomeHash|keyHash|intentHash|originalEvidenceHash|stockReferenceVersion|unitScopeId/,
    );
    expect((await c.post('/api/v1/trades/sells', input, key).expect(201)).body).toEqual(r.body);
    for (const [path, schema] of [
      [`/api/v1/trades/${r.body.data.trade.tradeId}`, tradeDetailResponseSchema],
      [`/api/v1/trades/${r.body.data.trade.tradeId}/audit`, tradeAuditResponseSchema],
      [`/api/v1/portfolios/${x.portfolioId}/positions`, positionsResponseSchema],
    ] as const) {
      const out = await c.get(path).expect(200);
      expect(schema.safeParse(out.body).success).toBe(true);
      expect(out.headers['cache-control']).toContain('no-store');
    }
    const foreign = await client(actor === 0 ? 1 : 0);
    await foreign.get(`/api/v1/trades/${r.body.data.trade.tradeId}`).expect(404);
    await foreign.get(`/api/v1/portfolios/${x.portfolioId}/positions`).expect(404);
  },
);
it.each([
  'anonymous',
  'csrf',
  'origin',
  'missing-key',
  'missing-ifmatch',
  'weak-ifmatch',
  'authority',
] as const)('rejects %s without a sale', async (mode) => {
  const x = await thirdFixture(f),
    first = await f.repository.recordPurchase(x.token, randomUUID(), x.input, purchasePolicy()),
    input = thirdSaleInput(first),
    c = await client();
  let r = (mode === 'anonymous' ? request(app) : c.agent).post('/api/v1/trades/sells');
  if (mode !== 'anonymous') r = r.set('Cookie', c.cookie);
  r = r.set('Origin', mode === 'origin' ? 'https://foreign.invalid' : origin);
  if (mode !== 'csrf') r = r.set('X-CSRF-Token', c.csrf);
  if (mode !== 'missing-key') r = r.set('Idempotency-Key', randomUUID());
  if (mode !== 'missing-ifmatch') r = r.set('If-Match', mode === 'weak-ifmatch' ? 'W/"1"' : '"1"');
  const out = await r.send(
    mode === 'authority' ? { ...input, ownerId: f.actors[0]!.ownerId } : input,
  );
  expect(out.status).toBe(
    mode === 'anonymous' ? 401 : ['csrf', 'origin'].includes(mode) ? 403 : 422,
  );
  expect(
    await f.privateModels.Trade.collection.countDocuments({
      positionId: new f.connection.base.Types.ObjectId(first.position.positionId),
      side: 'SELL',
    }),
  ).toBe(0);
});
it.each(['expired', 'revoked', 'disabled'] as const)(
  'denies %s session for new sale and exact replay',
  async (mode) => {
    const x = await thirdFixture(f),
      first = await f.repository.recordPurchase(x.token, randomUUID(), x.input, purchasePolicy()),
      input = thirdSaleInput(first),
      c = await client(),
      key = randomUUID();
    await c.post('/api/v1/trades/sells', input, key).expect(201);
    if (mode === 'disabled')
      await f.models.User.collection.updateOne(
        { _id: new f.connection.base.Types.ObjectId(f.actors[0]!.ownerId) },
        { $set: { status: 'DISABLED' } },
      );
    else
      await f.models.Session.collection.updateMany(
        { userId: new f.connection.base.Types.ObjectId(f.actors[0]!.ownerId) },
        { $set: mode === 'expired' ? { expiresAt: new Date(0) } : { revokedAt: new Date() } },
      );
    await c.post('/api/v1/trades/sells', input, key).expect(401);
  },
);
