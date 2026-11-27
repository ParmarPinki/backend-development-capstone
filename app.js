const path = require('node:path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoose = require('mongoose');
const swagger = require('swagger-ui-express');
const { createRoutes } = require('./src/routes');
const { HttpError, logRequest, errorHandler } = require('./src/middleware/http');
const openapi = require('./src/openapi.json');

function createApp({ secret, projectName = 'Storefront API', origins = [], behindRenderProxy = false }) {
  const app = express();
  app.disable('x-powered-by');
  if (behindRenderProxy) app.set('trust proxy', 1);
  app.use(logRequest);
  app.use(helmet({
    contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } }
  }));
  app.use(cors({
    origin: origins,
    allowedHeaders: ['Content-Type', 'Authorization'],
    exposedHeaders: ['X-Request-Id', 'Retry-After'],
    methods: ['GET', 'HEAD', 'POST', 'PATCH', 'DELETE', 'OPTIONS']
  }));
  app.use(express.json({ limit: '4kb', inflate: false }));

  app.get('/health', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      if (mongoose.connection.readyState !== 1) throw new Error('Database disconnected');
      await mongoose.connection.db.command({ ping: 1 }, { timeoutMS: 2000 });
      res.json({ status: 'ok', database: 'connected' });
    } catch {
      throw new HttpError(503, 'DATABASE_UNAVAILABLE', 'The database is unavailable.');
    }
  });

  const specification = { ...openapi, info: { ...openapi.info, title: projectName } };
  app.get('/openapi.json', (req, res) => res.json(specification));
  app.use('/docs', swagger.serveFiles(specification), swagger.setup(specification));
  app.get('/api/config', (req, res) => res.json({ projectName }));
  app.use(createRoutes(secret));
  app.use(express.static(path.join(__dirname, 'public')));
  app.use((req, res, next) => next(new HttpError(404, 'NOT_FOUND', 'This route does not exist.')));
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
