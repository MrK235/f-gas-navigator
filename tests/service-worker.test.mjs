import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const SCOPE = 'https://example.test/app/';
const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const CURRENT = `melzer-f-gas-navigator-v${version}`;

class FakeRequest {
  constructor(url, { cache = 'default', mode = 'cors', method = 'GET' } = {}) {
    this.url = new URL(url, SCOPE).href;
    Object.assign(this, { cache, mode, method });
  }
}
class FakeResponse {
  constructor(body, { status = 200 } = {}) {
    this.body = body;
    this.status = status;
    this.ok = status >= 200 && status < 300;
  }
  static error() {
    return new FakeResponse('', { status: 0 });
  }
}

/** Führt service-worker.js mit minimalen Fakes aus. `cacheData`: Cache-Name -> { Pfad: Inhalt }. */
async function loadWorker({ fetchImpl, cacheData = {} }) {
  const source = await readFile(new URL('../service-worker.js', import.meta.url), 'utf8');
  const handlers = {};
  const href = key => new URL(typeof key === 'string' ? key : key.url, SCOPE).href;
  const stores = new Map(
    Object.entries(cacheData).map(([name, files]) => [
      name,
      new Map(Object.entries(files).map(([path, body]) => [href(path), new FakeResponse(body)]))
    ])
  );
  const caches = {
    open: async name => {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name);
      return {
        match: async key => store.get(href(key)),
        addAll: async requests => {
          for (const request of requests) store.set(href(request), await fetchImpl(request));
        }
      };
    },
    keys: async () => [...stores.keys()],
    delete: async key => stores.delete(key)
  };
  let claimed = false;
  const self = {
    location: { origin: 'https://example.test' },
    registration: { scope: SCOPE },
    addEventListener: (name, fn) => {
      handlers[name] = fn;
    },
    clients: {
      claim: async () => {
        claimed = true;
      }
    },
    skipWaiting: () => {}
  };
  vm.runInNewContext(source, {
    self,
    caches,
    fetch: fetchImpl,
    Response: FakeResponse,
    Request: FakeRequest,
    URL,
    Promise
  });
  const request = async (path, mode = 'cors') => {
    let promise;
    handlers.fetch({ request: new FakeRequest(path, { mode }), respondWith: p => (promise = p) });
    return promise;
  };
  const dispatch = async type => {
    let promise;
    handlers[type]({ waitUntil: p => (promise = p) });
    await promise;
  };
  return { request, navigate: path => request(path, 'navigate'), dispatch, stores, wasClaimed: () => claimed };
}
const offline = async () => {
  throw new Error('offline');
};

test('app shell comes from the cache of the running version, even if a newer one is online', async () => {
  const ctx = await loadWorker({
    fetchImpl: async () => new FakeResponse('neu'),
    cacheData: { [CURRENT]: { './index.html': 'laufende Version' } }
  });
  for (const path of ['/app/', '/app/index.html'])
    assert.equal((await ctx.navigate(path)).body, 'laufende Version', path);
});

test('assets are never taken from the cache of another version', async () => {
  const asset = `./js/rules.js?v=${version}`;
  const ctx = await loadWorker({
    fetchImpl: async () => new FakeResponse('netz'),
    cacheData: { 'melzer-f-gas-navigator-v1.2.1': { [asset]: 'alt', './index.html': 'alt' }, [CURRENT]: {} }
  });
  assert.equal((await ctx.request('/app/' + asset.slice(2))).body, 'netz');
  assert.equal((await ctx.navigate('/app/')).body, 'netz');
});

test('install bypasses the HTTP cache for every file of the app shell', async () => {
  const requests = [];
  const ctx = await loadWorker({
    fetchImpl: async request => {
      requests.push(request);
      return new FakeResponse('ok');
    }
  });
  await ctx.dispatch('install');
  assert.ok(requests.length > 10);
  for (const request of requests) assert.equal(request.cache, 'reload', request.url);
});

test('other pages come from the network and are not stored; the shell is the offline fallback', async () => {
  const cacheData = { [CURRENT]: { './index.html': 'app' } };
  const online = await loadWorker({ fetchImpl: async () => new FakeResponse('404', { status: 404 }), cacheData });
  assert.equal((await online.navigate('/app/gibt-es-nicht')).status, 404);
  assert.equal(online.stores.get(CURRENT).size, 1);
  const off = await loadWorker({ fetchImpl: offline, cacheData });
  assert.equal((await off.navigate('/app/gibt-es-nicht')).body, 'app');
});

test('release cache holds exactly the files index.html loads; activation removes only outdated F-Gas caches', async () => {
  const ctx = await loadWorker({
    fetchImpl: async () => new FakeResponse('ok'),
    cacheData: { 'melzer-f-gas-navigator-v1.2.0': {}, 'other-app': {} }
  });
  await ctx.dispatch('install');
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  for (const [, asset] of html.matchAll(/(?:src|href)="(\.\/(?:css|js|assets)\/[^"]+)"/g))
    assert.ok(ctx.stores.get(CURRENT).has(new URL(asset, SCOPE).href), asset);
  await ctx.dispatch('activate');
  assert.equal(ctx.wasClaimed(), true);
  assert.deepEqual([...ctx.stores.keys()].sort(), [CURRENT, 'other-app'].sort());
});
