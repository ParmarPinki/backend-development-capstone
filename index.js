const mongoose = require('mongoose');
const { createApp } = require('./app');
const { connectDatabase } = require('./src/database');
const { log } = require('./src/middleware/http');

async function start() {
  const { MONGODB_URI, SESSION_SECRET, PORT = '3000' } = process.env;
  if (!MONGODB_URI || Buffer.byteLength(SESSION_SECRET || '') < 32) {
    throw new Error('Set MONGODB_URI and a SESSION_SECRET of at least 32 bytes.');
  }
  const port = Number(PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT.');

  await connectDatabase(MONGODB_URI, process.env.SEED_CATALOG === 'true');
  const app = createApp({
    secret: SESSION_SECRET,
    projectName: process.env.PROJECT_NAME?.trim() || 'Storefront API',
    origins: (process.env.CORS_ORIGINS || '').split(',').map(value => value.trim()).filter(Boolean),
    behindRenderProxy: process.env.RENDER === 'true'
  });
  const server = app.listen(port, '0.0.0.0', () => log('info', 'server_listening', { port }));
  server.once('error', async error => {
    log('error', 'server_error', { code: error.code });
    await mongoose.disconnect();
    process.exitCode = 1;
  });

  async function shutdown(signal) {
    log('info', 'shutdown_started', { signal });
    const deadline = setTimeout(() => process.exit(1), 10000);
    deadline.unref();
    server.close(async error => {
      try {
        await mongoose.disconnect();
        process.exitCode = error ? 1 : 0;
      } catch {
        process.exitCode = 1;
      }
    });
  }
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

start().catch(async error => {
  const configurationError = ['Error'].includes(error.name) &&
    /^(Set MONGODB_URI|Invalid PORT)/.test(error.message);
  log('error', 'startup_failed', {
    type: error.name,
    detail: configurationError ? error.message : 'Check the database configuration and connectivity.'
  });
  await mongoose.disconnect();
  process.exitCode = 1;
});
