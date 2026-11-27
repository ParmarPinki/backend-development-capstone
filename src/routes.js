const { Router } = require('express');
const { rateLimit } = require('express-rate-limit');
const { CartItem, Favorite } = require('./models');
const products = require('./controllers/products');
const { selections } = require('./controllers/selections');
const { HttpError } = require('./middleware/http');
const { sessionMiddleware } = require('./middleware/session');
const { category, productParam, validateBody } = require('./middleware/validate');

function limiter(limit) {
  return rateLimit({
    windowMs: 60_000, limit, standardHeaders: 'draft-7', legacyHeaders: false,
    handler(req, res, next) {
      next(new HttpError(429, 'RATE_LIMITED', 'Too many requests. Try again in a minute.'));
    }
  });
}

function createRoutes(secret) {
  const router = Router();
  const session = sessionMiddleware(secret);
  const cart = selections(CartItem);
  const favorites = selections(Favorite);
  const limitApi = limiter(240);

  router.get('/products', limitApi, products.list);
  router.get('/products/:category', limitApi, category, products.list);
  router.post('/api/session', limitApi, limiter(30), session.create);

  router.get(['/cart', '/api/cart'], limitApi, session.requireSession, cart.list);
  router.post('/api/cart', limitApi, session.requireSession,
    validateBody({ product: true, quantity: true, defaultQuantity: true }), cart.add);
  router.patch('/api/cart/:productId', limitApi, session.requireSession, productParam,
    validateBody({ quantity: true }), cart.update);
  router.delete('/api/cart/:productId', limitApi, session.requireSession, productParam, cart.remove);

  router.get(['/favorites', '/api/favorites'], limitApi, session.requireSession, favorites.list);
  router.post('/api/favorites', limitApi, session.requireSession, validateBody({ product: true }), favorites.add);
  router.delete('/api/favorites/:productId', limitApi, session.requireSession, productParam, favorites.remove);
  return router;
}

module.exports = { createRoutes };
