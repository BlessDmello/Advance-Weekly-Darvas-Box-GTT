import { randomBytes, randomUUID } from 'node:crypto';
import { beforeAll, beforeEach, afterAll, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../apps/api/src/app.js';
import { parseEnvironment } from '../../apps/api/src/config/env.js';
import { hashToken } from '../../apps/api/src/modules/auth/tokens.js';
import {
  declaredCapitalResponseSchema,
  declaredCapitalApiErrorSchema,
  accountingResponseSchema,
} from '@darvas/contracts';
import { startPortfolioFixture } from '../support/portfolio-fixtures.js';
import { successorCapitalFixture } from '../support/declared-successor-capital-fixtures.js';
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
    token = hashToken(raw),
    agent = request.agent(app);
  await f.models.Session.create({
    userId: f.actors[actor]!.ownerId,
    sessionTokenHash: token,
    expiresAt: new Date(Date.now() + 3600000),
  });
  const csrf = (await agent.get('/api/v1/auth/csrf').set('Cookie', cookie).expect(200)).body.data
    .csrfToken as string;
  return {
    cookie,
    token,
    agent,
    csrf,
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
  'posts and reads only the owner outcome with idempotent 201 for actor %s',
  async (actor) => {
    const x = await successorCapitalFixture(f, actor),
      c = await client(actor),
      key = randomUUID();
    await c.get(x.path).expect(404);
    const r = await c.post(x.path, x.input, key).expect(201);
    expect(declaredCapitalResponseSchema.safeParse(r.body).success).toBe(true);
    expect(r.headers['cache-control']).toContain('no-store');
    expect(r.headers.etag).toBe('"1"');
    expect(r.body.data.outcome).toMatchObject({
      previousTargetPaise: '10400',
      newTargetPaise: '11460',
      postedIncrementPaise: '1060',
      sequenceNo: 2,
    });
    expect(JSON.stringify(r.body)).not.toMatch(
      /originHash|priorOutcomeHash|advancementProofHash|familyId|ownerId|keyHash|intentHash|originalEvidenceHash|stockReferenceVersion|passwordHash/,
    );
    expect((await c.post(x.path, x.input, key).expect(201)).body).toEqual(r.body);
    expect((await c.get(x.path).expect(200)).body).toEqual(r.body);
    const current = await c.get(x.path.replace('/capital-outcome', '/accounting')).expect(200);
    expect(accountingResponseSchema.safeParse(current.body).success).toBe(true);
    expect(current.body.data.accounting).toMatchObject({
      capitalApplied: true,
      phase: 'CAPITAL_OUTCOME_APPLIED',
    });
    expect(
      (await c.get(`/api/v1/portfolios/${x.portfolioId}/positions`).expect(200)).body.data,
    ).toHaveLength(2);
    await c.get(`/api/v1/trades/${x.closed.trade.tradeId}`).expect(200);
    await c.get(`/api/v1/trades/${x.closed.trade.tradeId}/audit`).expect(200);
    const duplicate = await c.post(x.path, x.input).expect(409);
    expect(duplicate.body.error.code).toBe('SEQUENCE_ALREADY_APPLIED');
    expect(declaredCapitalApiErrorSchema.safeParse(duplicate.body).success).toBe(true);
    expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(2);
  },
);
it.each([0, 2])('denies another Admin %s private outcome with no versions', async (actor) => {
  const x = await successorCapitalFixture(f, 1),
    c = await client(actor);
  for (const r of [await c.post(x.path, x.input).expect(404), await c.get(x.path).expect(404)])
    expect(JSON.stringify(r.body)).not.toMatch(/details|Revision|TargetPaise|outcomeId/);
  expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(1);
});
it('denies anonymous access', async () => {
  const x = await successorCapitalFixture(f);
  await request(app).post(x.path).send(x.input).expect(401);
  await request(app).get(x.path).expect(401);
});
it.each(['missing-csrf', 'foreign-origin'])('denies %s despite valid session', async (mode) => {
  const x = await successorCapitalFixture(f),
    c = await client();
  let r = c.agent
    .post(x.path)
    .set('Cookie', c.cookie)
    .set('Origin', mode === 'foreign-origin' ? 'https://foreign.invalid' : origin)
    .set('If-Match', '"1"')
    .set('Idempotency-Key', randomUUID());
  if (mode !== 'missing-csrf') r = r.set('X-CSRF-Token', c.csrf);
  await r.send(x.input).expect(403);
  expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(1);
});
it.each([
  'confirmed',
  'reason',
  'authority',
  'amount',
  'missing-key',
  'weak-ifmatch',
  'wrong-ifmatch',
])('rejects invalid %s', async (mode) => {
  const x = await successorCapitalFixture(f),
    c = await client();
  const body: Record<string, unknown> = { ...x.input };
  if (mode === 'confirmed') body.confirmed = false;
  if (mode === 'reason') body.reason = ' ';
  if (mode === 'authority') body.ownerId = f.actors[0]!.ownerId;
  if (mode === 'amount') body.newTargetPaise = '999999';
  let r = c.agent
    .post(x.path)
    .set('Cookie', c.cookie)
    .set('Origin', origin)
    .set('X-CSRF-Token', c.csrf)
    .set('If-Match', mode === 'weak-ifmatch' ? 'W/"1"' : mode === 'wrong-ifmatch' ? '"2"' : '"1"');
  if (mode !== 'missing-key') r = r.set('Idempotency-Key', randomUUID());
  await r.send(body).expect(422);
  expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(1);
});
it('reports incomplete fees and stale accounting without mutation', async () => {
  const x = await successorCapitalFixture(f, 0, false),
    c = await client();
  expect((await c.post(x.path, x.input).expect(409)).body.error.code).toBe(
    'INCOMPLETE_ACTUAL_CHARGES',
  );
  expect(
    (await c.post(x.path, { ...x.input, expectedAccountingRevision: 1 }).expect(409)).body.error
      .code,
  ).toBe('VERSION_CONFLICT');
  expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(1);
});
it('requires protected explicit advancement and keeps execution changes and reconciliation unavailable', async () => {
  const x = await successorCapitalFixture(f),
    c = await client();
  const advancePath = `/api/v1/portfolios/${x.portfolioId}/allocations/${x.closed.trade.stockId}/advance-sequence`;
  await c.post(advancePath, {}).expect(422);
  await c.agent.post(advancePath).set('Cookie', c.cookie).send({}).expect(403);
  await c.post(x.path + '/reverse', {}).expect(404);
  await c.post(x.path, { ...x.input, executionPrice: '120' }).expect(422);
});
it('enforces the shared owner mutation budget even for receipt replay', async () => {
  const x = await successorCapitalFixture(f),
    c = await client(),
    key = randomUUID();
  for (let i = 0; i < 30; i++) await c.post(x.path, x.input, key).expect(201);
  await c.post(x.path, x.input, key).expect(429);
  expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(2);
});
it('retains the JSON body bound', async () => {
  const x = await successorCapitalFixture(f),
    c = await client();
  await c.post(x.path, { ...x.input, reason: 'x'.repeat(40_000) }).expect(413);
  expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(1);
});
it('revalidates expired session before GET or replay', async () => {
  const x = await successorCapitalFixture(f),
    c = await client(),
    key = randomUUID();
  await c.post(x.path, x.input, key).expect(201);
  await f.models.Session.updateOne(
    { sessionTokenHash: c.token },
    { $set: { expiresAt: new Date(0) } },
  );
  await c.post(x.path, x.input, key).expect(401);
  await c.get(x.path).expect(401);
});
