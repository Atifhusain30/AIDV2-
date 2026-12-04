const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const express = require('express');
const { sentryOptionsFromEnv, scrubEvent, scrubSpan, createErrorReporter, withSentryLogger } = require('../sentry');
const { errorHandler } = require('../security');

const DSN = 'https://abc123@o1.ingest.us.sentry.io/42';

test('Sentry is off without a valid DSN; production samples 10% of traces, development all', () => {
  assert.equal(sentryOptionsFromEnv({}), null);
  assert.equal(sentryOptionsFromEnv({ SENTRY_DSN: 'not-a-dsn' }), null);
  const dev = sentryOptionsFromEnv({ SENTRY_DSN: DSN });
  assert.equal(dev.environment, 'development');
  assert.equal(dev.tracesSampleRate, 1);
  assert.equal(dev.sendDefaultPii, false);
  const prod = sentryOptionsFromEnv({ SENTRY_DSN: DSN, SENTRY_ENVIRONMENT: 'production' });
  assert.equal(prod.tracesSampleRate, 0.1);
});

test('events are scrubbed: no contact details, tokens, bodies, query strings, cookies or names', () => {
  const event = scrubEvent({
    message: 'failed for casey@example.com at (214) 555-0100',
    exception: { values: [{ value: 'Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc token', stacktrace: { frames: [{ function: 'f', vars: { password: 'x' } }] } }] },
    request: { method: 'POST', url: 'https://api/x?token=abc', data: { phone: '2145550100' }, cookies: { s: '1' }, headers: { authorization: 'Bearer abc', 'user-agent': 'AID/1' }, query_string: 'token=abc' },
    user: { id: 'u-1', email: 'casey@example.com', ip_address: '1.2.3.4', username: 'Casey' },
    extra: { address: '1500 Marilla St', lat: 32.776123 },
    breadcrumbs: [{ message: 'call 214-555-0100', data: { url: 'https://api/x?email=a@b.co' } }],
  });
  const text = JSON.stringify(event);
  for (const leak of ['casey@example.com', '555-0100', 'eyJhbGci', 'password', '2145550100', 'Marilla', 'token=abc', 'cookies', 'authorization', 'Casey', '1.2.3.4', '32.776123']) {
    assert.equal(text.includes(leak), false, leak);
  }
  assert.deepEqual(event.user, { id: 'u-1' });
  assert.deepEqual(event.request, { method: 'POST', url: 'https://api/x', headers: { 'user-agent': 'AID/1' } });
});

test('performance spans are scrubbed too (v11 streams spans, skipping beforeSendTransaction)', () => {
  assert.equal(typeof sentryOptionsFromEnv({ SENTRY_DSN: DSN }).beforeSendSpan, 'function');
  const span = scrubSpan({ description: 'GET /api/x?email=casey@example.com', data: { 'url.full': 'https://api/x?token=abc', 'http.query': 'phone=2145550100' }, attributes: { 'db.statement': "select * from profiles where email = 'casey@example.com'" } });
  const text = JSON.stringify(span);
  for (const leak of ['casey@example.com', 'token=abc', '2145550100']) assert.equal(text.includes(leak), false, leak);
  assert.equal(span.description, 'GET /api/x');
});

test('a 5xx route error is reported with its stack; expected 4xx answers are not', async () => {
  const reported = [];
  const app = express();
  app.use((_req, res, next) => { res.locals.requestId = 'req-12345678'; next(); });
  app.get('/boom', () => { throw new Error('kaboom'); });
  app.get('/bad', (_req, _res, next) => next(Object.assign(new Error('nope'), { status: 400, expose: true })));
  app.use(errorHandler({ logger: { error() {} }, reportError: (error, ctx) => reported.push({ error, ctx }) }));
  assert.equal((await request(app).get('/boom')).status, 500);
  assert.equal((await request(app).get('/bad')).status, 400);
  assert.equal(reported.length, 1);
  assert.equal(reported[0].error.message, 'kaboom');
  assert.equal(reported[0].ctx.requestId, 'req-12345678');
});

test('background failures logged as errors reach Sentry; request errors are not sent twice', () => {
  const sent = [];
  const fake = { captureMessage: (msg, opts) => sent.push({ msg, opts }), withScope() {}, captureException() {} };
  const logged = [];
  const logger = withSentryLogger({ error: (e) => logged.push(e), info() {}, warn() {}, debug() {} }, fake);
  logger.error({ msg: '[AID expiry] sweep failed: timeout for casey@example.com' });
  logger.error({ msg: 'unhandled error', requestId: 'r' });
  logger.error({ msg: 'request', status: 500 });
  assert.equal(logged.length, 3);
  assert.equal(sent.length, 1);
  assert.match(sent[0].msg, /sweep failed/);
  assert.equal(sent[0].msg.includes('casey@example.com'), false);
  assert.equal(withSentryLogger(logger, null), logger, 'no Sentry → logger unchanged');
  assert.doesNotThrow(() => createErrorReporter(null)(new Error('x')));
});
