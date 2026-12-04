// H-monitoring: Sentry error + performance reporting for the API.
// Off unless SENTRY_DSN is set. Everything sent passes through the same redaction as the logs
// (redact.js): no credentials, contact details, message text, request bodies or exact positions.
// Only the account id is attached to an event, never a name, email or phone number.

const { redact, redactString } = require('./redact');

const REQUEST_ERROR_MESSAGES = new Set(['request', 'unhandled error', 'error after response started']);

function sentryOptionsFromEnv(env = process.env) {
  const dsn = (env.SENTRY_DSN || '').trim();
  if (!/^https:\/\/[0-9a-f]+@[\w.-]+\/\d+$/.test(dsn)) return null;
  const environment = env.SENTRY_ENVIRONMENT || env.NODE_ENV || 'development';
  const production = environment === 'production';
  const rate = Number(env.SENTRY_TRACES_SAMPLE_RATE);
  return {
    dsn,
    environment,
    release: env.SENTRY_RELEASE || env.RENDER_GIT_COMMIT || undefined,
    sendDefaultPii: false,
    // Every trace locally; 10% in production unless overridden.
    tracesSampleRate: Number.isFinite(rate) && rate >= 0 && rate <= 1 ? rate : production ? 0.1 : 1.0,
    enableLogs: true,
    beforeSend: scrubEvent,
    // @sentry/node v11 streams spans by default (traceLifecycle 'stream'), so transactions aren't
    // sent as one event — each span is scrubbed here instead.
    beforeSendSpan: scrubSpan,
    beforeBreadcrumb: scrubBreadcrumb,
    beforeSendLog: scrubLog,
  };
}

function scrubRequest(request) {
  if (!request) return request;
  const headers = {};
  const agent = request.headers && (request.headers['user-agent'] || request.headers['User-Agent']);
  if (agent) headers['user-agent'] = String(agent).slice(0, 200);
  // No body, cookies, query string or other headers (Authorization, IP forwarding).
  return { method: request.method, url: request.url ? redactString(String(request.url).split('?')[0]) : undefined, headers };
}

function scrubEvent(event) {
  if (!event || typeof event !== 'object') return event;
  if (event.message) event.message = redactString(String(event.message));
  if (event.logentry?.message) event.logentry.message = redactString(String(event.logentry.message));
  for (const exception of event.exception?.values || []) {
    if (exception.value) exception.value = redactString(String(exception.value));
    for (const frame of exception.stacktrace?.frames || []) delete frame.vars;
  }
  if (event.request) event.request = scrubRequest(event.request);
  if (event.user) event.user = event.user.id ? { id: String(event.user.id) } : undefined;
  if (event.extra) event.extra = redact(event.extra);
  if (event.contexts) {
    const { trace, os, runtime, app, device, culture, cloud_resource } = event.contexts;
    event.contexts = { trace, os, runtime, app, device, culture, cloud_resource };
  }
  if (Array.isArray(event.breadcrumbs)) event.breadcrumbs = event.breadcrumbs.map(scrubBreadcrumb).filter(Boolean);
  if (event.spans) {
    for (const span of event.spans) {
      if (span.description) span.description = redactString(String(span.description).split('?')[0]);
      if (span.data) span.data = redact(span.data);
    }
  }
  if (event.transaction) event.transaction = redactString(String(event.transaction));
  return event;
}

/** One performance span: no query strings, ids-only URLs, redacted attributes (SQL text keeps no values). */
function scrubSpan(span) {
  if (!span || typeof span !== 'object') return span;
  if (typeof span.description === 'string') span.description = redactString(span.description.split('?')[0]);
  if (typeof span.name === 'string') span.name = redactString(span.name.split('?')[0]);
  for (const key of ['data', 'attributes']) {
    if (span[key] && typeof span[key] === 'object') {
      const clean = redact(span[key]);
      for (const [name, value] of Object.entries(clean)) {
        if (typeof value === 'string' && /url|target|query/i.test(name)) clean[name] = value.split('?')[0];
      }
      span[key] = clean;
    }
  }
  return span;
}

function scrubBreadcrumb(crumb) {
  if (!crumb) return crumb;
  if (crumb.message) crumb.message = redactString(String(crumb.message));
  if (crumb.data) {
    const data = redact(crumb.data);
    if (typeof data.url === 'string') data.url = data.url.split('?')[0];
    crumb.data = data;
  }
  return crumb;
}

function scrubLog(log) {
  if (!log) return log;
  log.message = redactString(String(log.message || ''));
  if (log.attributes) log.attributes = redact(log.attributes);
  return log;
}

/** Reports an Express error with its stack (5xx only — expected 4xx answers are not bugs). */
function createErrorReporter(Sentry) {
  if (!Sentry) return () => {};
  return (error, { requestId, userId } = {}) => {
    Sentry.withScope((scope) => {
      if (requestId) scope.setTag('request_id', requestId);
      if (userId) scope.setUser({ id: String(userId) });
      Sentry.captureException(error);
    });
  };
}

/**
 * Wraps the JSON logger so background failures (expiry sweep, unhandled rejections, storage
 * cleanup) reach Sentry too. Request errors are skipped here — the error reporter sends those
 * with their real stack trace.
 */
function withSentryLogger(logger, Sentry) {
  if (!Sentry) return logger;
  return {
    ...logger,
    error(entry) {
      logger.error(entry);
      const msg = entry && typeof entry === 'object' ? entry.msg : String(entry);
      if (REQUEST_ERROR_MESSAGES.has(msg)) return;
      Sentry.captureMessage(redactString(String(msg || 'server error')), { level: 'error', extra: redact(entry && typeof entry === 'object' ? entry : {}) });
    },
  };
}

module.exports = { sentryOptionsFromEnv, scrubEvent, scrubSpan, scrubBreadcrumb, scrubLog, createErrorReporter, withSentryLogger };
