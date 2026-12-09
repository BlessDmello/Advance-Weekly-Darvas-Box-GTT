import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../apps/api/src/app.js';
import { parseEnvironment } from '../../apps/api/src/config/env.js';
import { hashToken } from '../../apps/api/src/modules/auth/tokens.js';
import {
  declaredPurchaseResponseSchema as purchaseResponseSchema,
  declaredPositionListResponseSchema as positionsResponseSchema,
  declaredTradeResponseSchema as tradeDetailResponseSchema,
  declaredTradeAuditResponseSchema as tradeAuditResponseSchema,
} from '@darvas/contracts';
import { startPortfolioFixture } from '../support/portfolio-fixtures.js';
import {
  successorFixture,
  successorAdditionalInput,
} from '../support/declared-successor-fixtures.js';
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
  'posts sequence 2 and reads only explicit private DTOs for actor %s',
  async (actor) => {
    const x = await successorFixture(f, actor),
      c = await client(actor),
      key = randomUUID();
    const first = await c.post('/api/v1/trades/buys', x.input, key).expect(201);
    expect(purchaseResponseSchema.safeParse(first.body).success).toBe(true);
    expect(first.headers['cache-control']).toContain('no-store');
    expect(first.headers.etag).toBe('"1"');
    expect(first.body.data.position).toMatchObject({
      sequenceNo: 2,
      status: 'OPEN',
      policyVersion: 'declared-successor-purchases-v1',
      assurance: {
        evidenceKind: 'USER_DECLARED',
        brokerVerification: 'UNVERIFIED',
        actionable: false,
      },
    });
    expect(JSON.stringify(first.body)).not.toMatch(
      /ownerId|familyId|originHash|priorOutcomeId|advancementEventId|keyHash|intentHash|originalEvidenceHash|stockReferenceVersion|unitScopeId/,
    );
    const internal = await f.repository.recordPurchase(x.token, key, x.input, purchasePolicy());
    const second = await c
      .post('/api/v1/trades/buys', successorAdditionalInput(internal))
      .expect(201);
    expect(second.body.data.position).toMatchObject({
      sequenceNo: 2,
      purchasedQuantity: '3',
      targetPrice: { value: { numerator: '30793', denominator: '300' }, exactDecimal: null },
    });
    expect((await c.post('/api/v1/trades/buys', x.input, key).expect(201)).body).toEqual(
      first.body,
    );
    const positions = await c.get(`/api/v1/portfolios/${x.portfolioId}/positions`).expect(200);
    expect(positionsResponseSchema.safeParse(positions.body).success).toBe(true);
    expect(positions.body.data).toHaveLength(2);
    const trade = await c.get(`/api/v1/trades/${second.body.data.trade.tradeId}`).expect(200);
    expect(tradeDetailResponseSchema.safeParse(trade.body).success).toBe(true);
    const audit = await c.get(`/api/v1/trades/${second.body.data.trade.tradeId}/audit`).expect(200);
    expect(tradeAuditResponseSchema.safeParse(audit.body).success).toBe(true);
    for (const r of [positions, trade, audit]) {
      expect(r.headers['cache-control']).toContain('no-store');
      expect(JSON.stringify(r.body)).not.toMatch(
        /ownerId|familyId|originHash|advancementProofHash|keyHash|intentHash|originalEvidenceHash/,
      );
    }
    expect(
      (await c.post(x.path, x.advancementInput, x.advanceKey).expect(200)).body.data.transition
        .toSequenceNo,
    ).toBe(2);
    expect(
      (
        await c
          .get(`/api/v1/portfolios/${x.portfolioId}/positions/${x.positionId}/accounting`)
          .expect(200)
      ).body.data.accounting.capitalApplied,
    ).toBe(true);
  },
);
it.each([0, 2])('returns 404 to foreign Admin %s without private versions', async (actor) => {
  const x = await successorFixture(f, 1),
    first = await f.repository.recordPurchase(x.token, randomUUID(), x.input, purchasePolicy()),
    c = await client(actor);
  for (const r of [
    await c.post('/api/v1/trades/buys', x.input).expect(404),
    await c.get(`/api/v1/trades/${first.trade.tradeId}`).expect(404),
    await c.get(`/api/v1/trades/${first.trade.tradeId}/audit`).expect(404),
    await c.get(`/api/v1/portfolios/${x.portfolioId}/positions`).expect(404),
  ])
    expect(JSON.stringify(r.body)).not.toMatch(/details|Revision|TargetPaise|positionId/);
});
it('denies anonymous, missing CSRF and foreign Origin before writes', async () => {
  const x = await successorFixture(f),
    c = await client();
  await request(app).post('/api/v1/trades/buys').send(x.input).expect(401);
  await c.agent
    .post('/api/v1/trades/buys')
    .set('Cookie', c.cookie)
    .set('Origin', origin)
    .send(x.input)
    .expect(403);
  await c.agent
    .post('/api/v1/trades/buys')
    .set('Cookie', c.cookie)
    .set('Origin', 'https://foreign.invalid')
    .set('X-CSRF-Token', c.csrf)
    .send(x.input)
    .expect(403);
  expect(await f.privateModels.Position.countDocuments({ sequenceNo: 2 })).toBe(0);
});
it.each([
  'origin',
  'sequenceNo',
  'policyVersion',
  'ownerId',
  'role',
  'manuallyConfirmed',
  'unknown-units',
  'missing-key',
  'weak-ifmatch',
  'missing-ifmatch',
])('rejects invalid %s', async (mode) => {
  const x = await successorFixture(f),
    c = await client(),
    body: Record<string, unknown> = structuredClone(x.input);
  if (['origin', 'sequenceNo', 'policyVersion', 'ownerId', 'role'].includes(mode))
    body[mode] = 'caller supplied';
  if (mode === 'manuallyConfirmed')
    (body.execution as typeof x.input.execution).manuallyConfirmed = false as true;
  if (mode === 'unknown-units')
    (body.execution as typeof x.input.execution).unitDeclaration.compatibility = 'UNKNOWN';
  let r = c.agent
    .post('/api/v1/trades/buys')
    .set('Cookie', c.cookie)
    .set('Origin', origin)
    .set('X-CSRF-Token', c.csrf);
  if (mode !== 'missing-key') r = r.set('Idempotency-Key', randomUUID());
  if (mode !== 'missing-ifmatch') r = r.set('If-Match', mode === 'weak-ifmatch' ? 'W/"1"' : '"1"');
  await r.send(body).expect(mode === 'unknown-units' ? 409 : 422);
  expect(await f.privateModels.Position.countDocuments({ sequenceNo: 2 })).toBe(0);
});
it('rejects invalid successor-sale chronology and retains later-operation denials', async () => {
  const x = await successorFixture(f),
    c = await client(),
    b = (await c.post('/api/v1/trades/buys', x.input).expect(201)).body.data;
  const r = await c
    .post('/api/v1/trades/sells', {
      ...x.sale,
      execution: { ...x.sale.execution, executionRecordId: randomUUID() },
      positionId: b.position.positionId,
      expectedRevisions: b.revisions,
    })
    .expect(409);
  expect(r.body.error.code).toBe('EXECUTION_ORDER_UNKNOWN');
  const cap = await c
    .post(
      `/api/v1/portfolios/${x.portfolioId}/positions/${b.position.positionId}/capital-outcome`,
      x.capitalInput,
    )
    .expect(409);
  expect(cap.body.error.code).toBe('POSITION_NOT_CLOSED');
  const advance = await c.post(x.path, x.advancementInput).expect(409);
  expect(advance.body.error.code).toBe('SEQUENCE_ALREADY_ADVANCED');
});
