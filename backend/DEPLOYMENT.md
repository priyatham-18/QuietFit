# QuietFit deployment

The frontend calls the same-origin `/api` endpoints. Run the backend locally
with Node.js using `node server.js` and the frontend with its Vite dev server.

## Local environment

Copy `.env.example` to `.env` (never commit it), set a strong random
`JWT_SECRET`, and install dependencies with `npm ci`. SQLite initializes
locally and uses `quietfit.db` (or the optional `SQLITE_PATH`).

Run `npm test` for isolated authentication and gym-occupancy integration tests.

## Vercel production

A Vercel function cannot use its bundled SQLite file as durable writable
storage. Configure an existing hosted MySQL database using Vercel project
environment variables. Use the database provider's connection details:

- `DB_MODE=mysql`
- `MYSQL_URL` (mysql:// connection string) **or** `DB_HOST`, `DB_PORT`,
  `DB_USER`, `DB_PASSWORD`, and `DB_NAME`
- `JWT_SECRET` (a strong random server-only secret; preserve the existing
  production secret if one already exists)
- `DB_SSL_CA` if your provider requires a trusted custom CA certificate

Production MySQL connections require TLS verification. No passwords or keys
should be added to frontend variables, Git, or screenshots.

For a **new empty database**, set `DB_AUTO_INIT=true` temporarily or have
your database administrator create the tables using the schema in
`config/schema.js`. Once the tables are created, initialize the gym's
actual capacity with an authorized database operation. Import existing
records safely if migrating from SQLite; they are not automatically copied.
Do not replace or reset the old database. For an existing database with a
different schema, review and migrate the schema before switching over.

The optional `OPENROUTER_API_KEY` enables the AI API; its absence does not
prevent login or other features.

After updating environment variables, redeploy and open `/api/health`.
HTTP 200 with status ready indicates connectivity and JWT configuration;
HTTP 503 identifies unavailable database or authentication configuration
without revealing secrets. Test a member account and gym workflow after
deployment. The health check does not confirm the successful import of
old account records.
