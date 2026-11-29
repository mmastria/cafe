const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const code = fs.readFileSync(path.join(__dirname, '../src/sw.js'), 'utf8');
const SITE = 'https://exemplo.test/cafe/';

// Navegador mínimo: o suficiente para disparar os eventos do service worker.
function worker({ timeout = false } = {}) {
  const handlers = {}, stores = new Map(), asked = [];
  let network = async (url) => new Response(`rede ${url}`);
  const key = (r) => new URL(typeof r === 'string' ? r : r.url, SITE).href.split('?')[0];
  const open = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const s = stores.get(name);
    return {
      put: async (r, res) => { s.set(key(r), res); },
      match: async (r) => s.get(key(r))?.clone(),
    };
  };
  vm.runInNewContext(code, {
    self: { addEventListener: (t, f) => { handlers[t] = f; }, location: new URL(SITE + 'sw.js'), skipWaiting() {}, clients: { claim: async () => {} } },
    caches: { open, keys: async () => [...stores.keys()], delete: async (n) => stores.delete(n) },
    fetch: (url, opts) => { asked.push([String(url), opts]); return network(String(url)); },
    setTimeout: timeout ? (f) => setImmediate(f) : () => 0, clearTimeout() {}, URL, Response,
  });
  const run = async (type) => { let p; handlers[type]({ waitUntil: (x) => { p = x; } }); await p; };
  const get = async (url, method = 'GET') => {
    let p;
    handlers.fetch({ request: { url: new URL(url, SITE).href, method }, respondWith: (x) => { p = x; }, waitUntil() {} });
    return p && (await p).text();
  };
  return { stores, asked, run, get, net: (f) => { network = f; } };
}
const offline = async () => { throw new TypeError('sem rede'); };

test('instalado com internet, abre a página e a lista sem rede', async () => {
  const w = worker();
  await w.run('install');
  w.net(offline);
  assert.equal(await w.get('./'), `rede ${SITE}`);
  assert.equal(await w.get('./?v=2'), `rede ${SITE}`);
  assert.equal(await w.get('index.html'), `rede ${SITE}`);
  assert.equal(await w.get('cafes.json'), `rede ${SITE}cafes.json`);
});

test('com internet vale a rede, revalidando, e a cópia é atualizada', async () => {
  const w = worker();
  await w.run('install');
  w.net(async () => new Response('nova'));
  assert.equal(await w.get('./'), 'nova');
  assert.equal(w.asked.at(-1)[1].cache, 'no-cache');
  w.net(offline);
  assert.equal(await w.get('./'), 'nova');
});

test('erro do servidor não substitui a cópia boa', async () => {
  const w = worker();
  await w.run('install');
  w.net(async () => new Response('fora do ar', { status: 503 }));
  assert.equal(await w.get('./'), `rede ${SITE}`);
  w.net(offline);
  assert.equal(await w.get('./'), `rede ${SITE}`);
});

test('rede que não responde cai na cópia', async () => {
  const w = worker({ timeout: true });
  await w.run('install');
  w.net(() => new Promise(() => {}));
  assert.equal(await w.get('./'), `rede ${SITE}`);
});

test('não intercepta a API do GitHub, outras páginas nem gravações', async () => {
  const w = worker();
  assert.equal(await w.get('https://api.github.com/user'), undefined);
  assert.equal(await w.get('https://exemplo.test/outro/'), undefined);
  assert.equal(await w.get('cafes.json', 'PUT'), undefined);
});

test('ao ativar, apaga só cópias antigas deste app', async () => {
  const w = worker();
  await w.run('install');
  w.stores.set('cafe-offline-v0', new Map());
  w.stores.set('outro-app', new Map());
  await w.run('activate');
  assert.deepEqual([...w.stores.keys()].sort(), ['cafe-offline-v1', 'outro-app']);
});
