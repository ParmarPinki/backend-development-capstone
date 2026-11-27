const assert = require('node:assert/strict');
const { once } = require('node:events');
const { before, after, test } = require('node:test');
const { createHmac, randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server-core');
const SwaggerParser = require('@apidevtools/swagger-parser');
const { createApp } = require('../app');
const { connectDatabase } = require('../src/database');

const secret = 'test-only-signing-key-at-least-32-bytes';
const projectName = 'Capstone Test Store';
const dbName = 'capstone_test_' + randomUUID().replaceAll('-', '');
const missingProduct = '000000000000000000000001';
let mongod;
let server;
let base;
let uri;

async function call(path, { method = 'GET', token, body, raw, origin, contentType } = {}) {
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (origin) headers.Origin = origin;
  if (body !== undefined || raw !== undefined) headers['Content-Type'] = contentType || 'application/json';
  const response = await fetch(base + path, {
    method, headers, body: raw ?? (body === undefined ? undefined : JSON.stringify(body))
  });
  const text = await response.text();
  const json = response.headers.get('content-type')?.includes('application/json') && JSON.parse(text);
  return { status: response.status, headers: response.headers, text, json };
}

async function session() {
  const response = await call('/api/session', { method: 'POST' });
  assert.equal(response.status, 201);
  return response.json.token;
}

async function firstProduct() {
  return (await call('/products')).json[0];
}

before(async () => {
  if (!process.env.TEST_MONGODB_URI) {
    mongod = await MongoMemoryServer.create({ binary: { version: '8.2.6' } });
  }
  const source = process.env.TEST_MONGODB_URI || mongod.getUri();
  const parsed = new URL(source);
  parsed.pathname = '/' + dbName;
  uri = parsed.toString();
  await connectDatabase(uri, true);
  server = createApp({ secret, projectName, origins: ['https://shop.example'] }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port;
});

after(async () => {
  if (server?.listening) await new Promise((resolve, reject) =>
    server.close(error => error ? reject(error) : resolve()));
  try {
    if (mongoose.connection.db?.databaseName === dbName) await mongoose.connection.dropDatabase();
  } finally {
    await mongoose.disconnect();
    await mongod?.stop();
  }
});

test('catalog arrays, categories and stable seed IDs', async () => {
  const response = await call('/products');
  assert.equal(response.status, 200);
  assert.equal(response.json.length, 9);
  const ids = response.json.map(item => item._id);
  assert.equal(new Set(ids).size, 9);
  await connectDatabase(uri, true);
  assert.deepEqual((await call('/products')).json.map(item => item._id), ids);
  const filtered = await call('/products/ELECTRONICS');
  assert.equal(filtered.json.length, 3);
  assert.ok(filtered.json.every(item => item.category === 'electronics' && item.currency === 'INR'));
  assert.deepEqual((await call('/products/unknown')).json, []);
  assert.equal((await call('/products/electronics%20extra')).status, 400);
});

test('cart supports persistent add, read, update, and delete', async () => {
  const [token, product] = await Promise.all([session(), firstProduct()]);
  const productId = product._id;
  const path = '/api/cart/' + productId;
  const add = await call('/api/cart', { method: 'POST', token, body: { productId } });
  assert.equal(add.status, 201);
  assert.equal(add.json.quantity, 1);
  assert.equal(add.json.product._id, productId);
  assert.ok(add.json.createdAt);
  const repeated = await call('/api/cart', { method: 'POST', token, body: { productId, quantity: 9 } });
  assert.equal(repeated.status, 200);
  assert.equal(repeated.json.quantity, 1);
  const updated = await call(path, { method: 'PATCH', token, body: { quantity: 3 } });
  assert.equal(updated.status, 200);
  assert.equal(updated.json.lineTotalPaise, product.pricePaise * 3);
  assert.deepEqual((await call('/cart', { token })).json, [updated.json]);
  assert.deepEqual((await call('/api/cart', { token })).json, [updated.json]);
  assert.equal((await call(path, { method: 'DELETE', token })).status, 204);
  assert.deepEqual((await call('/cart', { token })).json, []);
  assert.equal((await call(path, { method: 'DELETE', token })).status, 404);
});

test('concurrent favorite and cart additions produce one record per guest and product', async () => {
  const [token, otherToken, product] = await Promise.all([session(), session(), firstProduct()]);
  const productId = product._id;
  for (const resource of ['favorites', 'cart']) {
    const path = '/api/' + resource;
    const responses = await Promise.all(Array.from({ length: 8 }, () =>
      call(path, { method: 'POST', token, body: { productId } })));
    assert.deepEqual(responses.map(result => result.status).sort(), [...Array(7).fill(200), 201]);
    assert.equal(new Set(responses.map(result => result.json._id)).size, 1);
    const current = await call('/' + resource, { token });
    assert.equal(current.json.length, 1);
    assert.deepEqual((await call(path, { token: otherToken })).json, []);
    assert.equal((await call(path + '/' + productId, { method: 'DELETE', token: otherToken })).status, 404);
    assert.equal((await call(path + '/' + productId, { method: 'DELETE', token })).status, 204);
    assert.deepEqual((await call(path, { token })).json, []);
  }
});

test('session enforcement rejects missing, changed and expired tokens', async () => {
  const token = await session();
  const altered = token.slice(0, -1) + (token.endsWith('A') ? 'B' : 'A');
  const expired = randomUUID() + '.' + (Math.floor(Date.now() / 1000) - 60);
  const signature = createHmac('sha256', secret).update(expired).digest('base64url');
  for (const denied of [undefined, altered, expired + '.' + signature]) {
    const response = await call('/cart', { token: denied });
    assert.equal(response.status, 401);
    assert.equal(response.json.error.code, 'SESSION_REQUIRED');
    assert.equal(response.json.error.requestId, response.headers.get('x-request-id'));
    assert.match(response.headers.get('www-authenticate'), /Bearer/);
  }
});

test('request validation covers malformed JSON, media type, limits and missing references', async () => {
  const [token, product] = await Promise.all([session(), firstProduct()]);
  const post = options => call('/api/cart', { method: 'POST', token, ...options });
  for (const quantity of [0, 100, 1.5, '2', null]) {
    assert.equal((await post({ body: { productId: product._id, quantity } })).status, 400);
  }
  assert.equal((await post({ body: { productId: 'bad' } })).status, 400);
  assert.equal((await post({ body: { productId: product._id, pricePaise: 1 } })).status, 400);
  assert.equal((await post({ raw: '{' })).json.error.code, 'INVALID_JSON');
  assert.equal((await post({ raw: 'a'.repeat(5000) })).status, 413);
  assert.equal((await post({ raw: 'plain text', contentType: 'text/plain' })).status, 415);
  assert.equal((await post({ body: { productId: missingProduct } })).status, 404);
  assert.equal((await call('/api/cart/not-an-id', { method: 'DELETE', token })).status, 400);
  assert.equal((await call('/no-route')).json.error.code, 'NOT_FOUND');
});

test('readiness, demo and Swagger are served with valid documentation and origin policy', async () => {
  assert.equal((await call('/health')).json.database, 'connected');
  assert.match((await call('/')).text, /id="items"/);
  assert.match((await call('/docs/')).text, /swagger-ui/);
  assert.match((await call('/docs/swagger-ui-init.js')).text, /GuestToken/);
  const openapi = (await call('/openapi.json')).json;
  await SwaggerParser.validate(openapi);
  assert.equal(openapi.info.title, projectName);
  assert.equal((await call('/api/config')).json.projectName, projectName);
  assert.equal((await call('/products', { origin: 'https://shop.example' })).headers.get('access-control-allow-origin'), 'https://shop.example');
  assert.equal((await call('/products', { origin: 'https://other.example' })).headers.get('access-control-allow-origin'), null);
});

test('guest session creation has an independent rate limit', async () => {
  let limited;
  for (let count = 0; count <= 30; count++) {
    const response = await call('/api/session', { method: 'POST' });
    if (response.status === 429) { limited = response; break; }
    assert.equal(response.status, 201);
  }
  assert.ok(limited);
  assert.equal(limited.json.error.code, 'RATE_LIMITED');
  assert.ok(limited.headers.get('retry-after'));
  assert.equal((await call('/products')).status, 200);
});
