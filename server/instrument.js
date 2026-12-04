// Loaded first by index.js (before Express) so Sentry can instrument HTTP, Express and Postgres.
// Does nothing unless SENTRY_DSN is set. See sentry.js for what is (and isn't) sent.
require('dotenv').config();
const { sentryOptionsFromEnv } = require('./sentry');

const options = sentryOptionsFromEnv(process.env);
let Sentry = null;
if (options) {
  Sentry = require('@sentry/node');
  Sentry.init(options);
}

module.exports = { Sentry };
