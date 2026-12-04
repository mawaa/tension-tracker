import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const scope = 'https://example.invalid/tension-tracker/';
const source = await readFile(new URL('sw.js', root), 'utf8');

test('precache supports a project subpath and serves app assets with network unavailable', async () => {
  const handlers = {};
  const files = new Map();
  const deleted = [];
  const cache = {
    async addAll(urls) {
      for (const url of urls) {
        assert.ok(url.startsWith(scope));
        files.set(url, await readFile(new URL(url.slice(scope.length) || 'index.html', root)));
      }
    },
    async match(request) { return files.get(typeof request === 'string' ? request : request.url); }
  };
  let claimed = false;
  vm.runInNewContext(source, {
    self: { registration: { scope }, addEventListener: (name, callback) => { handlers[name] = callback; },
      clients: { claim: () => { claimed = true; } } },
    caches: { open: async () => cache, keys: async () => ['unrelated', 'tension-tracker-' + scope + '-old'],
      delete: async key => deleted.push(key) },
    URL, fetch: async () => { throw new Error('offline'); }
  });
  let pending;
  handlers.install({ waitUntil: promise => { pending = promise; } });
  await pending;
  handlers.activate({ waitUntil: promise => { pending = promise; } });
  await pending;
  assert.equal(claimed, true);
  assert.deepEqual(deleted, ['tension-tracker-' + scope + '-old']);
  for (const [path, mode] of [['?offline=1', 'navigate'], ['index.html', 'navigate'], ['js/app.js', 'cors'], ['icons/apple.png', 'cors']]) {
    pending = null;
    handlers.fetch({ request: { method: 'GET', mode, url: scope + path },
      respondWith: promise => { pending = promise; } });
    assert.ok(pending);
    assert.ok((await pending).length);
  }
  pending = null;
  handlers.fetch({ request: { method: 'GET', mode: 'navigate', url: scope + 'missing' },
    respondWith: promise => { pending = promise; } });
  assert.equal(pending, null);
});

test('manifest links to valid PNG icon sizes and uses relative scope', async () => {
  const manifest = JSON.parse(await readFile(new URL('manifest.webmanifest', root), 'utf8'));
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.display, 'standalone');
  for (const [path, sizes] of [...manifest.icons.map(icon => [icon.src, icon.sizes]), ['./icons/apple.png', '180x180']]) {
    const png = await readFile(new URL(path, root));
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    assert.equal(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), sizes);
  }
});
