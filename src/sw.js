// Deixa o app abrir sem internet. A rede vale sempre; a cópia só entra quando ela falta.
const CACHE = 'cafe-offline-v1';
const WAIT_MS = 4000;
const BASE = new URL('./', self.location).href;

// Endereços da mesma página usam a mesma cópia.
const plain = (url) => url.split(/[?#]/)[0].replace(/\/index\.html$/, '/');

// Busca na rede (revalidando o cache HTTP) e guarda a resposta boa.
async function download(url) {
  const response = await fetch(url, { cache: 'no-cache' });
  if (response.ok) await (await caches.open(CACHE)).put(plain(url), response.clone());
  return response;
}

async function answer(url, network) {
  const saved = async () => (await caches.open(CACHE)).match(plain(url));
  let timer;
  // Rede lenta demais: usa a cópia, se houver; sem cópia, continua esperando.
  const slow = new Promise((resolve) => { timer = setTimeout(async () => resolve(await saved() || network), WAIT_MS); });
  try {
    const response = await Promise.race([network, slow]);
    return response.ok ? response : await saved() || response;
  } catch (e) {
    const copy = await saved();
    if (copy) return copy;
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(Promise.all([BASE, BASE + 'cafes.json'].map(download)));
});

// O endereço mmastria.github.io é dividido com outros sites: apaga só as cópias deste app.
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter((name) => name.startsWith('cafe-offline-') && name !== CACHE);
    await Promise.all(old.map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

// Só os arquivos do próprio app; a API do GitHub passa direto.
self.addEventListener('fetch', (event) => {
  const { url, method } = event.request;
  if (method !== 'GET' || !url.startsWith(BASE)) return;
  const network = download(url);
  event.waitUntil(network.catch(() => {}));
  event.respondWith(answer(url, network));
});
