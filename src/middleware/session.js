const { createHmac, randomUUID, timingSafeEqual } = require('node:crypto');
const { HttpError } = require('./http');

const SESSION_SECONDS = 7 * 24 * 60 * 60;
const TOKEN_PATTERN = /^([a-f0-9-]{36})\.([0-9]{10})\.([A-Za-z0-9_-]{43})$/;

function sessionMiddleware(secret) {
  const sign = (owner, expiry) => createHmac('sha256', secret).update(owner + '.' + expiry).digest();

  function create(req, res) {
    const owner = randomUUID();
    const expiry = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
    const token = [owner, expiry, sign(owner, expiry).toString('base64url')].join('.');
    res.set('Cache-Control', 'no-store').status(201).json({
      token,
      expiresAt: new Date(expiry * 1000).toISOString()
    });
  }

  function requireSession(req, res, next) {
    res.set('Cache-Control', 'no-store');
    const authorization = req.get('authorization') || '';
    const match = TOKEN_PATTERN.exec(/^Bearer /i.test(authorization) ? authorization.slice(7) : '');
    if (match) {
      const [, owner, expiry, signature] = match;
      const expected = sign(owner, expiry).toString('base64url');
      if (Number(expiry) > Date.now() / 1000 &&
          timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
        req.session = { owner, expiresAt: new Date(Number(expiry) * 1000) };
        return next();
      }
    }
    res.set('WWW-Authenticate', 'Bearer realm="storefront"');
    next(new HttpError(401, 'SESSION_REQUIRED', 'Create a guest session and provide its Bearer token.'));
  }

  return { create, requireSession };
}

module.exports = { sessionMiddleware };
