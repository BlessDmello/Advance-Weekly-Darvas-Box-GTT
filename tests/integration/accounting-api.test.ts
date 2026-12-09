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
import {
  declaredTradeApiErrorSchema,
  accountingResponseSchema,
  accountingAuditResponseSchema,
  chargeAmendmentResponseSchema,
} from '@darvas/contracts';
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

async function closed(actor = 0) {
  const x = await setup(actor);
  const r = await x.c.post(x.input).expect(201);
  return { ...x, closed: r.body.data };
}
function endpoint(x: Awaited<ReturnType<typeof closed>>) {
  return `/api/v1/portfolios/${x.portfolioId}/positions/${x.closed.position.positionId}/accounting`;
}
async function body(
  x: Awaited<ReturnType<typeof closed>>,
  tradeId = x.buy.trade.tradeId,
  amount = '0',
) {
  const a = await f.repository.accounting(x.token, x.portfolioId, x.closed.position.positionId);
  if (a.accounting.capitalApplied) throw new Error('This fixture requires unapplied accounting.');
  const view = a.charges.find((v) => v.tradeId === tradeId)!;
  return {
    ...chargeRequest(
      {
        operation: 'AMEND_DECLARED_CHARGES',
        eventId: randomUUID(),
        trade: view,
        accounting: a.accounting,
        revisions: a.revisions,
      },
      tradeId,
      amount,
    ),
    expectedTradeRevision: view.revision,
  };
}
function patch(
  x: Awaited<ReturnType<typeof closed>>,
  input: Awaited<ReturnType<typeof body>>,
  tradeId = x.buy.trade.tradeId,
  key = randomUUID(),
) {
  return x.c.agent
    .patch(`/api/v1/trades/${tradeId}`)
    .set('Cookie', x.c.cookie)
    .set('Origin', origin)
    .set('X-CSRF-Token', x.c.csrf)
    .set('Idempotency-Key', key)
    .set('If-Match', `"${input.expectedTradeRevision}"`)
    .send(input);
}
it.each([0, 1])(
  'permits private owner role %s to amend charges and read exact accounting',
  async (actor) => {
    const x = await closed(actor);
    const a = await patch(x, await body(x, x.buy.trade.tradeId, '1.00')).expect(200);
    chargeAmendmentResponseSchema.parse(a.body);
    const b = await patch(
      x,
      await body(x, x.closed.trade.tradeId, '4.00'),
      x.closed.trade.tradeId,
    ).expect(200);
    // This API fixture sells at 107: proceeds 214, purchase cost 200, fees 5 => 9.
    expect(b.body.data.accounting.netRealizedGain.exactDecimal).toBe('9');
    for (const path of [
      endpoint(x),
      endpoint(x) + '/audit',
      `/api/v1/trades/${x.buy.trade.tradeId}`,
      `/api/v1/trades/${x.buy.trade.tradeId}/audit`,
    ]) {
      const r = await x.c.get(path).expect(200);
      expect(r.headers['cache-control']).toContain('no-store');
      expect(JSON.stringify(r.body)).not.toMatch(
        /originalEvidenceHash|keyHash|intentHash|familyId/,
      );
    }
    accountingResponseSchema.parse((await x.c.get(endpoint(x))).body);
    accountingAuditResponseSchema.parse((await x.c.get(endpoint(x) + '/audit')).body);
    expect((await x.c.get(`/api/v1/trades/${x.buy.trade.tradeId}`)).headers.etag).toBe('"2"');
    expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(0);
  },
);
it('withdraws net immediately and retains the original final-fee receipt', async () => {
  const x = await closed();
  await patch(x, await body(x, x.buy.trade.tradeId, '0')).expect(200);
  const original = await body(x, x.closed.trade.tradeId, '0'),
    key = randomUUID(),
    r = await patch(x, original, x.closed.trade.tradeId, key).expect(200);
  const demote = await body(x, x.closed.trade.tradeId);
  demote.changes.charges = { completeness: 'INCOMPLETE', amount: null, evidenceReference: null };
  await patch(x, demote, x.closed.trade.tradeId).expect(200);
  expect((await x.c.get(endpoint(x))).body.data.accounting.netRealizedGain).toBeNull();
  expect((await patch(x, original, x.closed.trade.tradeId, key)).body).toEqual(r.body);
  expect(
    (await x.c.get(endpoint(x) + '/audit')).body.data.map(
      (v: { accounting: { availability: string } }) => v.accounting.availability,
    ),
  ).toEqual(['INCOMPLETE', 'AVAILABLE', 'INCOMPLETE']);
});
it.each([
  'missing-key',
  'missing-ifmatch',
  'wrong-ifmatch',
  'reason',
  'execution-price',
  'owner',
  'negative',
  'final-null',
  'numeric',
] as const)('rejects %s amendments without writes', async (mode) => {
  const x = await closed(),
    r = await body(x);
  if (mode === 'reason') r.reason = '';
  if (mode === 'execution-price') Object.assign(r.changes, { executionPrice: '999' });
  if (mode === 'owner') Object.assign(r, { ownerId: f.actors[2]!.ownerId });
  if (mode === 'negative') r.changes.charges.amount = '-1';
  if (mode === 'final-null') r.changes.charges.amount = null;
  if (mode === 'numeric') Object.assign(r.changes.charges, { amount: 0 });
  let req = x.c.agent
    .patch(`/api/v1/trades/${x.buy.trade.tradeId}`)
    .set('Cookie', x.c.cookie)
    .set('Origin', origin)
    .set('X-CSRF-Token', x.c.csrf);
  if (mode !== 'missing-key') req = req.set('Idempotency-Key', randomUUID());
  if (mode !== 'missing-ifmatch')
    req = req.set('If-Match', mode === 'wrong-ifmatch' ? '"9"' : '"1"');
  await req.send(r).expect(422);
  expect(await f.privateModels.Event.countDocuments({ operation: 'AMEND_DECLARED_CHARGES' })).toBe(
    0,
  );
});
it.each(['missing-csrf', 'foreign-origin', 'anonymous'] as const)('rejects %s', async (mode) => {
  const x = await closed(),
    r = await body(x);
  let req = x.c.agent
    .patch(`/api/v1/trades/${x.buy.trade.tradeId}`)
    .set('Idempotency-Key', randomUUID())
    .set('If-Match', '"1"')
    .set('Origin', mode === 'foreign-origin' ? 'https://foreign.invalid' : origin);
  if (mode !== 'anonymous') req = req.set('Cookie', x.c.cookie);
  if (mode !== 'missing-csrf') req = req.set('X-CSRF-Token', x.c.csrf);
  await req.send(r).expect(mode === 'anonymous' ? 401 : 403);
});
it.each([
  [0, 1],
  [0, 2],
  [1, 0],
])('denies foreign actor %s with no revision leakage', async (owner, actor) => {
  const x = await closed(owner),
    foreign = await client(actor),
    r = await body(x);
  const response = await foreign.agent
    .patch(`/api/v1/trades/${x.buy.trade.tradeId}`)
    .set('Cookie', foreign.cookie)
    .set('Origin', origin)
    .set('X-CSRF-Token', foreign.csrf)
    .set('Idempotency-Key', randomUUID())
    .set('If-Match', '"1"')
    .send(r)
    .expect(404);
  expect(response.body.error.details).toBeUndefined();
  for (const p of [endpoint(x), endpoint(x) + '/audit']) await foreign.get(p).expect(404);
});
it('returns owned current revisions on conflict and preserves shared mutation limits', async () => {
  const x = await closed(),
    r = await body(x);
  await patch(x, r).expect(200);
  const stale = await patch(x, r).expect(409);
  declaredTradeApiErrorSchema.parse(stale.body);
  expect(stale.body.error.details.chargeRevision).toBe(2);
  for (let i = 0; i < 27; i++) await patch(x, { ...r, reason: '' }).expect(422);
  // Setup sale consumed one mutation; first amendment + stale + 27 invalid = 30.
  await patch(x, r).expect(429);
});
it('rejects an oversized body and denies all accounting reads after logout', async () => {
  const x = await closed(),
    r = await body(x);
  await patch(x, { ...r, reason: 'x'.repeat(40_000) }).expect(413);
  await x.c.agent
    .post('/api/v1/auth/logout')
    .set('Cookie', x.c.cookie)
    .set('Origin', origin)
    .set('X-CSRF-Token', x.c.csrf)
    .send({})
    .expect(204);
  await x.c.get(endpoint(x)).expect(401);
  await patch(x, r).expect(401);
});
