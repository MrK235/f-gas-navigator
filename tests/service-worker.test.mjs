import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

/** Führt service-worker.js mit minimalen Fakes aus und liefert den fetch-Handler. */
async function loadWorker({ fetchImpl }) {
  const source = await readFile(new URL('../service-worker.js', import.meta.url), 'utf8');
  const store = new Map();
  const handlers = {};
  const cacheApi = {
    open: async () => ({
      put: async (key, response) => {
        store.set(typeof key === 'string' ? key : new URL(key.url).pathname, response);
      },
      addAll: async () => {}
    }),
    match: async request => store.get(typeof request === 'string' ? request : new URL(request.url).pathname),
    keys: async () => [],
    delete: async () => true
  };
  class FakeResponse {
    constructor(body, { status = 200, type = 'basic' } = {}) {
      this.body = body;
      this.status = status;
      this.ok = status >= 200 && status < 300;
      this.type = type;
    }
    clone() {
      return this;
    }
    static error() {
      return new FakeResponse('', { status: 0, type: 'error' });
    }
  }
  const self = {
    location: { origin: 'https://example.test' },
    registration: { scope: 'https://example.test/app/' },
    addEventListener: (name, fn) => {
      handlers[name] = fn;
    },
    clients: { claim: async () => {} },
    skipWaiting: () => {}
  };
  vm.runInNewContext(source, { self, caches: cacheApi, fetch: fetchImpl, Response: FakeResponse, URL, Promise });
  const navigate = async path => {
    let promise;
    handlers.fetch({
      request: { method: 'GET', mode: 'navigate', url: `https://example.test${path}` },
      respondWith: p => {
        promise = p;
      }
    });
    return promise;
  };
  return { navigate, store, FakeResponse };
}

test('service worker caches a successful app-shell navigation as ./index.html', async () => {
  let ctx;
  ctx = await loadWorker({ fetchImpl: async () => new ctx.FakeResponse('<html>app</html>') });
  await ctx.navigate('/app/');
  assert.equal(ctx.store.get('./index.html')?.body, '<html>app</html>');
});

test('service worker never stores a 404 page as the app shell', async () => {
  let ctx;
  ctx = await loadWorker({ fetchImpl: async () => new ctx.FakeResponse('<html>404</html>', { status: 404 }) });
  await ctx.navigate('/app/');
  await ctx.navigate('/app/gibt-es-nicht');
  assert.equal(ctx.store.has('./index.html'), false);
});

test('service worker only stores shell URLs, not arbitrary in-scope pages', async () => {
  let ctx;
  ctx = await loadWorker({ fetchImpl: async () => new ctx.FakeResponse('<html>other</html>') });
  await ctx.navigate('/app/irgendwas.html');
  assert.equal(ctx.store.has('./index.html'), false);
});

test('service worker falls back to the cached shell when offline', async () => {
  let online = true;
  let ctx;
  ctx = await loadWorker({
    fetchImpl: async () => {
      if (!online) throw new Error('offline');
      return new ctx.FakeResponse('<html>app</html>');
    }
  });
  await ctx.navigate('/app/index.html');
  online = false;
  const response = await ctx.navigate('/app/');
  assert.equal(response.body, '<html>app</html>');
});

test('release cache includes updated legal assets and activation removes only outdated F-Gas caches', async () => {
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  const current = `melzer-f-gas-navigator-v${pkg.version}`;
  const previous = 'melzer-f-gas-navigator-v1.2.0';
  const unrelated = 'other-app';
  const source = await readFile(new URL('../service-worker.js', import.meta.url), 'utf8');
  const handlers = {};
  const cached = new Map([
    [previous, []],
    [unrelated, []]
  ]);
  let claimed = false;
  const caches = {
    open: async key => ({
      addAll: async paths => {
        cached.set(key, [...paths]);
      }
    }),
    keys: async () => [...cached.keys()],
    delete: async key => cached.delete(key)
  };
  const self = {
    addEventListener: (name, fn) => {
      handlers[name] = fn;
    },
    clients: {
      claim: async () => {
        claimed = true;
      }
    }
  };
  vm.runInNewContext(source, { self, caches, Promise, URL });
  const dispatch = async type => {
    let promise;
    handlers[type]({ waitUntil: p => (promise = p) });
    await promise;
  };
  await dispatch('install');
  for (const asset of ['./index.html', './js/rules.js', './js/legal-data.js', './js/app.js']) {
    assert.ok(cached.get(current).includes(asset), asset);
  }
  await dispatch('activate');
  assert.equal(claimed, true);
  assert.deepEqual([...cached.keys()].sort(), [current, unrelated].sort());
});
