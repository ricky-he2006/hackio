import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

// ALLOWED_ORIGINS is read when server.mjs loads, so set it before importing.
process.env.ALLOWED_ORIGINS = 'http://localhost:8081';
const { Store } = await import('../lib/data.mjs');
const { Engine } = await import('../lib/engine.mjs');
const { createApp } = await import('../server.mjs');

async function boot(t) {
  const store = new Store({ path: ':memory:' });
  const engine = new Engine(store, { delay: 0, search: async () => ({ status: 'unavailable', summary: 'Not connected', sources: [] }) });
  const { server } = createApp({ store, engine }); await new Promise(r => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.closeAllConnections(); server.close(); store.close(); });
  const port = server.address().port;
  return (path, { method = 'GET', headers = {}, body } = {}) => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path, method, headers: { host: `127.0.0.1:${port}`, ...(body ? { 'content-type': 'application/json' } : {}), ...headers } }, res => {
      let text = ''; res.on('data', c => text += c); res.on('end', () => { let json = null; try { json = JSON.parse(text); } catch {} resolve({ status: res.statusCode, headers: res.headers, json }); });
    });
    req.on('error', reject); req.end(body ? JSON.stringify(body) : undefined);
  });
}

test('a listed dev origin gets CORS headers, a preflight answer, and can POST', async t => {
  const request = await boot(t);
  const pre = await request('/api/login', { method: 'OPTIONS', headers: { origin: 'http://localhost:8081' } });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers['access-control-allow-origin'], 'http://localhost:8081');
  assert.match(pre.headers['access-control-allow-headers'], /Authorization/);
  const login = await request('/api/login', { method: 'POST', headers: { origin: 'http://localhost:8081' }, body: { username: 'daniel', password: 'disco2026' } });
  assert.equal(login.status, 200);
  assert.equal(login.headers['access-control-allow-origin'], 'http://localhost:8081');
});

test('an unlisted origin is still rejected and gets no CORS headers', async t => {
  const request = await boot(t);
  const res = await request('/api/login', { method: 'POST', headers: { origin: 'http://evil.example' }, body: { username: 'daniel', password: 'disco2026' } });
  assert.equal(res.status, 403);
  assert.equal(res.headers['access-control-allow-origin'], undefined);
  const pre = await request('/api/login', { method: 'OPTIONS', headers: { origin: 'http://evil.example' } });
  assert.notEqual(pre.status, 204);
});
