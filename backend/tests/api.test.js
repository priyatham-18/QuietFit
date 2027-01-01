const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

test('local database supports registration, authentication and occupancy', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'quietfit-test-'));
  process.env.DB_MODE = 'sqlite';
  process.env.SQLITE_PATH = path.join(dir, 'test.db');
  process.env.JWT_SECRET = 'test-only-not-a-production-secret';
  delete process.env.VERCEL;
  delete process.env.VERCEL_ENV;
  const app = require('../server');
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise(resolve => server.once('listening', resolve));
    const base = 'http://127.0.0.1:' + server.address().port + '/api';
    const call = async (route, { method = 'GET', body, token } = {}) => {
      const res = await fetch(base + route, {
        method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {})
      });
      return { status: res.status, body: await res.json() };
    };
    assert.equal((await call('/health')).status, 200);
    assert.equal((await call('/availability')).body.currentOccupancy, 0);
    assert.equal((await call('/workouts')).status, 200);
    const credentials = { name: 'Test Member', email: 'member@example.test', password: 'test-password-1234', role: 'admin' };
    assert.equal((await call('/users/register', { method: 'POST', body: credentials })).status, 201);
    assert.equal((await call('/users/register', { method: 'POST', body: credentials })).status, 409);
    assert.equal((await call('/users/login', { method: 'POST', body: { ...credentials, password: 'wrong' } })).status, 401);
    const login = await call('/users/login', { method: 'POST', body: credentials });
    assert.equal(login.status, 200);
    assert.equal(login.body.user.role, 'member');
    const token = login.body.token;
    assert.equal((await call('/users/profile', { token })).status, 200);
    assert.equal((await call('/attendance')).status, 401);
    assert.equal((await call('/attendance', { token })).body.activeVisit, null);
    assert.equal((await call('/attendance/check-in', { method: 'POST', token })).status, 201);
    assert.equal((await call('/attendance/check-in', { method: 'POST', token })).status, 400);
    assert.ok((await call('/attendance', { token })).body.activeVisit);
    assert.equal((await call('/availability')).body.currentOccupancy, 1);
    assert.equal((await call('/attendance/check-out', { method: 'POST', token })).status, 200);
    assert.equal((await call('/availability')).body.currentOccupancy, 0);
    assert.equal((await call('/attendance', { token })).body.activeVisit, null);
    assert.ok((await call('/attendance', { token })).body.visits[0].check_out);
    assert.equal((await call('/progress', { method:'POST', body:{weight:70} })).status, 401);
    assert.equal((await call('/progress', { method:'POST', token, body:{weight:"bad"} })).status, 400);
    assert.equal((await call('/progress', { method:'POST', token, body:{} })).status, 400);
    const recorded = await call('/progress', { method:'POST', token, body:{weight:72.5, workout_score:82} });
    assert.equal(recorded.status, 201);
    assert.equal(recorded.body.progress.weight, 72.5);
    assert.equal((await call('/progress', { token })).body.progress.length, 1);
    const other = {...credentials,email:'other@example.test'};
    await call('/users/register',{method:'POST',body:other});
    const second = await call('/users/login',{method:'POST',body:other});
    assert.equal((await call('/progress',{token:second.body.token})).body.progress.length,0);
    assert.equal((await call('/attendance',{token:second.body.token})).body.visits.length,0);
  } finally {
    await new Promise(resolve => server.close(resolve));
    require('../config/db').closeLocal();
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('Vercel without hosted db fails safely instead of creating an ephemeral database', () => {
  const result = spawnSync(process.execPath, ['-e', `
    const db = require('./config/db');
    db.ready().then(() => process.exit(1), () => {
      if (db.mode !== 'unconfigured') process.exit(2);
      process.exit(0);
    });
  `], { cwd: path.resolve(__dirname, '..'), env: {
    ...process.env, VERCEL: '1', DB_MODE: 'unconfigured', MYSQL_URL: '', DB_HOST: '', DB_USER: '', DB_NAME: ''
  } });
  assert.equal(result.status, 0, result.stderr.toString());
});

test('production detects a loopback MySQL host without leaking credentials', () => {
  const result = spawnSync(process.execPath, ['-e', `
    const db = require('./config/db');
    db.ready().then(() => process.exit(1), () => {
      if (db.failureReason() !== 'local_database_address') process.exit(2);
      process.exit(0);
    });
  `], { cwd: path.resolve(__dirname, '..'), env: {
    ...process.env, VERCEL: '1', DB_MODE: 'mysql', MYSQL_URL: '',
    DB_HOST: 'localhost', DB_USER: 'test', DB_NAME: 'test',
    DB_PASSWORD: 'never-log-this-test-password'
  } });
  assert.equal(result.status, 0, result.stderr.toString());
  assert.ok(!result.stderr.toString().includes('never-log-this-test-password'));
});
