import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { emptyState, upsert } from '../public/js/model.js';

const directory = await mkdtemp(path.join(tmpdir(), 'hub-'));
process.env.HUB_DATA_DIR = directory;
after(() => rm(directory, { recursive: true }));
const session = await import('../api/session.js');
const sync = await import('../api/sync.js');

const request = (method, body, cookie, type = 'application/json') => new Request('https://hub.example/api', {
  method, headers: { ...(cookie && { cookie }), ...(body && { 'content-type': type }) }, body: body && JSON.stringify(body),
});
const PASSWORD = 'correct horse battery';
let cookie;

test('a new hub asks for a password to be chosen, and only once', async () => {
  assert.deepEqual(await (await session.GET(request('GET'))).json(), { signedIn: false, configured: false });
  assert.equal((await session.POST(request('POST', { password: 'short', create: true }))).status, 400);
  const created = await session.POST(request('POST', { password: PASSWORD, create: true }));
  assert.equal(created.status, 200);
  assert.match(created.headers.get('set-cookie'), /HttpOnly; Secure; SameSite=Strict/);
  assert.equal((await session.POST(request('POST', { password: 'someone else entirely', create: true }))).status, 409);
  assert.ok(!(await readFile(path.join(directory, 'auth.json'), 'utf8')).includes(PASSWORD));
});

test('signs in with the right password only', async () => {
  assert.equal((await session.POST(request('POST', { password: 'wrong password' }))).status, 401);
  const response = await session.POST(request('POST', { password: PASSWORD }));
  cookie = response.headers.get('set-cookie').split(';')[0];
  assert.deepEqual(await (await session.GET(request('GET', null, cookie))).json(), { signedIn: true, configured: true });
});

test('refuses data to anyone without a valid session', async () => {
  const [name, token] = cookie.split('=');
  const [expires, signature] = token.split('.');
  const forged = [undefined, `${name}=x`, `${name}=${Number(expires) + 1000}.${signature}`, `${name}=${expires}.${'A'.repeat(signature.length)}`];
  for (const attempt of forged) {
    assert.equal((await sync.GET(request('GET', null, attempt))).status, 401);
    assert.equal((await sync.POST(request('POST', { state: emptyState() }, attempt))).status, 401);
  }
});

test('ignores posts that are not JSON', async () => {
  assert.equal((await sync.POST(request('POST', { state: emptyState() }, cookie, 'text/plain'))).status, 400);
});

test('keeps every change when several devices save at the same moment', async () => {
  const saves = Array.from({ length: 4 }, (_, i) => {
    const state = emptyState();
    upsert(state, 'tasks', { id: `task-${i}`, title: `Task ${i}` });
    return sync.POST(request('POST', { state }, cookie));
  });
  for (const response of await Promise.all(saves)) assert.equal(response.status, 200);
  const { state } = await (await sync.GET(request('GET', null, cookie))).json();
  assert.equal(state.tasks.length, 4);
});

test('locks out repeated wrong passwords', async () => {
  for (let i = 0; i < 10; i++) await session.POST(request('POST', { password: `guess number ${i}` }));
  assert.equal((await session.POST(request('POST', { password: PASSWORD }))).status, 429);
});
