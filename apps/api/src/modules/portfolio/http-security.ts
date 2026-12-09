import { createHmac } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import type { RequestHandler } from 'express';
import type { ApiEnvironment } from '../../config/env.js';
import type { createCsrf } from '../../middleware/csrf.js';
import { authenticatedUser } from '../../middleware/auth.js';
import { PortfolioApiError } from './service.js';
export function privateConfiguration(environment: ApiEnvironment): RequestHandler {
  return (_request, _response, next) => {
    const origin = new URL(environment.WEB_ORIGIN);
    if (
      !['http:', 'https:'].includes(origin.protocol) ||
      origin.username ||
      origin.password ||
      origin.pathname !== '/' ||
      origin.search ||
      origin.hash ||
      (environment.NODE_ENV === 'production' &&
        (!environment.CSRF_SECRET || origin.protocol !== 'https:'))
    )
      throw new PortfolioApiError(
        503,
        'PORTFOLIO_STORAGE_UNAVAILABLE',
        'Private portfolio configuration is unavailable.',
      );
    next();
  };
}
export function createPrivateMutationLimit(secret: string) {
  return rateLimit({
    windowMs: 60_000,
    limit: 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (_req, res) =>
      createHmac('sha256', secret).update(authenticatedUser(res).id).digest('hex'),
    handler: () => {
      throw new PortfolioApiError(
        429,
        'RATE_LIMITED',
        'Too many portfolio changes. Please try again shortly.',
      );
    },
  });
}
export function privateMutation(
  security: { csrf: ReturnType<typeof createCsrf> },
  limit: RequestHandler,
) {
  return [security.csrf.checkOrigin, security.csrf.bind, security.csrf.protect, limit];
}
