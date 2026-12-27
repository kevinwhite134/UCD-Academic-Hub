import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

test('the service worker keeps every app file for offline use', () => {
  const root = new URL('../public/', import.meta.url);
  const files = readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => `/${`${entry.parentPath}/${entry.name}`.slice(root.pathname.length).replace(/^\/+/, '')}`)
    .filter((file) => file !== '/sw.js')
    .map((file) => (file === '/index.html' ? '/' : file));
  const listed = readFileSync(new URL('sw.js', root), 'utf8').match(/FILES = \[(.*?)\]/s)[1].match(/[^\s',]+/g);
  assert.deepEqual(listed.sort(), files.sort());
});
