import { randomBytes, randomUUID } from 'node:crypto';
import { beforeAll, beforeEach, afterAll, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../apps/api/src/app.js';
import { parseEnvironment } from '../../apps/api/src/config/env.js';
import { hashToken } from '../../apps/api/src/modules/auth/tokens.js';
import { declaredSequenceResponseSchema, declaredSequenceApiErrorSchema } from '@darvas/contracts';
import { startPortfolioFixture } from '../support/portfolio-fixtures.js';
import { successorSequenceFixture } from '../support/declared-successor-sequence-fixtures.js';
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
it.each([0, 1])('advances owner %s with an exact private 200 receipt', async (actor) => {
  const x = await successorSequenceFixture(f, actor),
    c = await client(actor),
    key = randomUUID();
  const r = await c.post(x.path, x.input, key).expect(200);
  expect(declaredSequenceResponseSchema.safeParse(r.body).success).toBe(true);
  expect(r.body.data.transition).toMatchObject({
    fromSequenceNo: 2,
    toSequenceNo: 3,
    currentPositionId: null,
    initialTargetPaise: '10000',
    currentTargetPaise: '11460',
    phase: 'NEXT_SEQUENCE_AVAILABLE',
  });
  expect(r.headers['cache-control']).toContain('no-store');
  expect(r.headers.etag).toBe('"1"');
  expect(JSON.stringify(r.body)).not.toMatch(
    /familyId|ownerId|keyHash|intentHash|stockReferenceVersion|originalEvidenceHash|passwordHash/,
  );
  await f.repository.renamePortfolio(x.token, randomUUID(), {
    portfolioId: x.portfolioId,
    expectedPortfolioVersion: 1,
    name: 'Later metadata',
  });
  expect((await c.post(x.path, x.input, key).expect(200)).body).toEqual(r.body);
  const duplicate = await c.post(x.path, x.input).expect(409);
  expect(duplicate.body.error.code).toBe('SEQUENCE_ALREADY_ADVANCED');
  expect(declaredSequenceApiErrorSchema.safeParse(duplicate.body).success).toBe(true);
  const accounting = await c
    .get(`/api/v1/portfolios/${x.portfolioId}/positions/${x.positionId}/accounting`)
    .expect(200);
  expect(accounting.body.data.accounting.capitalApplied).toBe(true);
  await c.get(`/api/v1/portfolios/${x.portfolioId}/positions`).expect(200);
  await c.get(`/api/v1/trades/${x.closed.trade.tradeId}/audit`).expect(200);
  expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(2);
});
it.each([0, 2])('denies foreign Admin %s with no private details', async (actor) => {
  const x = await successorSequenceFixture(f, 1),
    c = await client(actor),
    r = await c.post(x.path, x.input).expect(404);
  expect(JSON.stringify(r.body)).not.toMatch(/details|Revision|TargetPaise|outcomeId/);
});
it('denies anonymous access', async () => {
  const x = await successorSequenceFixture(f);
  await request(app).post(x.path).send(x.input).expect(401);
});
it.each(['missing-csrf', 'foreign-origin'])('denies %s despite a valid session', async (mode) => {
  const x = await successorSequenceFixture(f),
    c = await client();
  let r = c.agent
    .post(x.path)
    .set('Cookie', c.cookie)
    .set('Origin', mode === 'foreign-origin' ? 'https://foreign.invalid' : origin)
    .set('If-Match', '"1"')
    .set('Idempotency-Key', randomUUID());
  if (mode !== 'missing-csrf') r = r.set('X-CSRF-Token', c.csrf);
  await r.send(x.input).expect(403);
});
it.each(['confirmation', 'reason', 'authority', 'missing-key', 'bad-etag', 'mismatched-etag'])(
  'rejects invalid %s',
  async (mode) => {
    const x = await successorSequenceFixture(f),
      c = await client();
    const data = { ...x.input } as Record<string, unknown>;
    if (mode === 'confirmation') data.confirmed = false;
    if (mode === 'reason') data.reason = ' ';
    if (mode === 'authority') data.ownerId = f.actors[0]!.ownerId;
    let r = c.agent
      .post(x.path)
      .set('Cookie', c.cookie)
      .set('Origin', origin)
      .set('X-CSRF-Token', c.csrf)
      .set('If-Match', mode === 'bad-etag' ? 'W/"1"' : mode === 'mismatched-etag' ? '"2"' : '"1"');
    if (mode !== 'missing-key') r = r.set('Idempotency-Key', randomUUID());
    await r.send(data).expect(422);
    expect(
      await f.privateModels.Event.countDocuments({ operation: 'ADVANCE_DECLARED_SEQUENCE' }),
    ).toBe(1);
  },
);
it('rejects stale revisions and conflicting key intent without changed state', async () => {
  const x = await successorSequenceFixture(f),
    c = await client(),
    key = randomUUID();
  await c
    .post(x.path, {
      ...x.input,
      expectedRevisions: { ...x.input.expectedRevisions, financialCommandRevision: 999 },
    })
    .expect(409);
  await c.post(x.path, x.input, key).expect(200);
  const r = await c.post(x.path, { ...x.input, reason: 'Changed intent' }, key).expect(409);
  expect(r.body.error.code).toBe('IDEMPOTENCY_CONFLICT');
});
it('denies expired sessions before receipt recovery', async () => {
  const x = await successorSequenceFixture(f),
    c = await client(),
    key = randomUUID();
  await c.post(x.path, x.input, key).expect(200);
  await f.models.Session.updateOne(
    { sessionTokenHash: c.token },
    { $set: { expiresAt: new Date(0) } },
  );
  await c.post(x.path, x.input, key).expect(401);
});
it('does not create GET, DELETE or other advancement aliases', async () => {
  const x = await successorSequenceFixture(f),
    c = await client();
  await c.get(x.path).expect(404);
  await c.agent.delete(x.path).set('Cookie', c.cookie).expect(404);
});
