require('dotenv').config();
const path = require('node:path');
const { sqliteTables, mysqlTables } = require('./schema');

const onVercel = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);
const hasMySQL = Boolean(process.env.MYSQL_URL ||
  (process.env.DB_HOST && process.env.DB_USER && process.env.DB_NAME));
const mode = (process.env.DB_MODE || (hasMySQL ? 'mysql' : onVercel ? 'unconfigured' : 'sqlite')).toLowerCase();
let queryRaw;
let readyPromise;
let lastFailure = null;

function configError(code) {
  return Object.assign(new Error("Database configuration is invalid"), {code});
}

function failureReason(error) {
  const code = error?.code || "";
  if (code === "DB_LOCAL_HOST") return "local_database_address";
  if (["DB_NOT_CONFIGURED", "DB_INVALID_SETTINGS", "DB_UNSUPPORTED_MODE", "ERR_INVALID_URL"].includes(code)) return "invalid_database_configuration";
  if (["ER_ACCESS_DENIED_ERROR", "ER_DBACCESS_DENIED_ERROR"].includes(code)) return "database_access_denied";
  if (["ER_BAD_DB_ERROR", "ER_NO_SUCH_TABLE", "ER_BAD_FIELD_ERROR"].includes(code)) return "database_schema_missing";
  if (["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "ETIMEDOUT", "EHOSTUNREACH", "ENETUNREACH"].includes(code)) return "database_unreachable";
  if (["HANDSHAKE_SSL_ERROR", "HANDSHAKE_NO_SSL_SUPPORT", "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "SELF_SIGNED_CERT_IN_CHAIN", "DEPTH_ZERO_SELF_SIGNED_CERT", "CERT_HAS_EXPIRED", "ERR_TLS_CERT_ALTNAME_INVALID"].includes(code)) return "database_tls_failed";
  return "database_initialization_failed";
}


async function sqliteQuery() {
  // Load the native SQLite dependency only when it is actually needed.
  const sqlite3 = require('sqlite3');
  const dbPath = process.env.SQLITE_PATH || path.resolve(__dirname, '..', 'quietfit.db');
  const connection = await new Promise((resolve, reject) => {
    const db = new sqlite3.Database(dbPath, err => err ? reject(err) : resolve(db));
  });
  return (sql, params = []) => new Promise((resolve, reject) => {
    if (/^\s*SELECT\b/i.test(sql)) {
      connection.all(sql, params, (err, rows) => err ? reject(err) : resolve([rows, []]));
    } else {
      connection.run(sql, params, function (err) {
        if (err) return reject(err);
        resolve([{ affectedRows: this.changes, changedRows: this.changes, insertId: this.lastID }, []]);
      });
    }
  });
}

function mysqlQuery() {
  if (!hasMySQL) throw configError('DB_NOT_CONFIGURED');
  const mysql = require('mysql2/promise');
  const options = process.env.MYSQL_URL ? (() => {
    const url = new URL(process.env.MYSQL_URL);
    if (url.protocol !== 'mysql:') throw configError('DB_INVALID_SETTINGS');
    return { host: url.hostname, port: Number(url.port || 3306),
      user: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
      database: decodeURIComponent(url.pathname.slice(1)) };
  })() : {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  };
  options.host = String(options.host || '').trim();
  if (!options.host || !options.user || !options.database || !Number.isInteger(options.port) || options.port < 1 || options.port > 65535) {
    throw configError('DB_INVALID_SETTINGS');
  }
  const host = options.host.toLowerCase().replace(/\.$/, '');
  if (onVercel && (/^127\./.test(host) || ['localhost', '::1', '[::1]', '0.0.0.0'].includes(host))) {
    throw configError('DB_LOCAL_HOST');
  }
  const pool = mysql.createPool({
    ...options,
    // Require verified TLS by default for remote production connections.
    ...(onVercel || process.env.DB_SSL === 'true' ? {
      ssl: {
        rejectUnauthorized: true,
        ...(process.env.DB_SSL_CA ? { ca: process.env.DB_SSL_CA.replace(/\\n/g, '\n') } : {})
      }
    } : {}),
    connectionLimit: 3,
    connectTimeout: 5000,
    waitForConnections: true,
    queueLimit: 20,
    timezone: 'Z',
  });
  return (sql, params = []) => pool.query(sql, params);
}

async function initialize() {
  if (mode === 'unconfigured' || (mode === 'sqlite' && onVercel)) {
    throw configError('DB_NOT_CONFIGURED');
  }
  if (!queryRaw) {
    if (mode === 'sqlite') queryRaw = await sqliteQuery();
    else if (mode === 'mysql') queryRaw = mysqlQuery();
    else throw configError('DB_UNSUPPORTED_MODE');
  }
  await queryRaw('SELECT 1');
  // Local databases initialize automatically. Production initialization can be
  // enabled explicitly on a new database. Never overwrite existing records.
  if (mode === 'sqlite' || process.env.DB_AUTO_INIT === 'true') {
    for (const sql of mode === 'mysql' ? mysqlTables : sqliteTables) await queryRaw(sql);
    if (mode === 'sqlite') {
      await queryRaw('INSERT INTO gym_capacity (max_capacity) SELECT 100 WHERE NOT EXISTS (SELECT 1 FROM gym_capacity)');
    }
  }
  // Check the tables needed by the live login and landing page.
  for (const sql of [
    'SELECT id, email, password, role FROM users LIMIT 0',
    'SELECT id, max_capacity FROM gym_capacity LIMIT 0',
    'SELECT id, check_out FROM attendance LIMIT 0',
    'SELECT id, name, duration_minutes, calories_burned FROM workouts LIMIT 0'
  ]) await queryRaw(sql);
}

function ready() {
  if (!readyPromise) {
    readyPromise = initialize().then(() => { lastFailure = null; }).catch(error => {
      readyPromise = undefined;
      lastFailure = failureReason(error);
      // Log only an allowlisted, non-secret category.
      console.error('QuietFit database initialization failed:', lastFailure);
      throw error;
    });
  }
  return readyPromise;
}

module.exports = {
  mode,
  ready,
  failureReason: () => lastFailure,
  async health() {
    await ready();
    await queryRaw('SELECT 1');
  },
  promise: () => ({
    async query(sql, params = []) {
      await ready();
      return queryRaw(sql, params);
    }
  })
};
