const GitHub = (() => {
  const shared = typeof module !== 'undefined' ? require('./shared.js') : Shared;
  const OWNER = 'mmastria';
  const API = 'https://api.github.com';
  const FILE = API + '/repos/' + OWNER + '/cafe/contents/cafes.json';
  const BRANCH = 'main';

  // btoa/atob só entendem bytes: o texto passa por UTF-8.
  const encode = (text) => btoa(Array.from(new TextEncoder().encode(text), (b) => String.fromCharCode(b)).join(''));
  const decode = (base64) => new TextDecoder('utf-8', { fatal: true })
    .decode(Uint8Array.from(atob(base64.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

  // Devolvido pela função de mudança quando a lista atual não permite aplicá-la.
  const STALE = Object.freeze({ stale: true });
  const fail = (error) => ({ ok: false, error });
  const errorFor = (status) => {
    if ([401, 403, 404].includes(status)) return 'denied';
    if ([409, 422].includes(status)) return 'conflict';
    return 'offline';
  };

  function create(fetchFn) {
    let busy = false;

    // O token vai só no cabeçalho; não é guardado nem registrado.
    const request = (url, token, opts = {}) => fetchFn(url, {
      ...opts,
      cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token.trim() },
    });

    async function login(token) {
      try {
        const res = await request(API + '/user', token);
        if (res.ok) return (await res.json()).login === OWNER ? 'ok' : 'denied';
        return errorFor(res.status) === 'denied' ? 'denied' : 'offline';
      } catch (e) {
        return 'offline';
      }
    }

    async function read(token) {
      let body;
      try {
        const res = await request(FILE + '?ref=' + BRANCH, token);
        if (!res.ok) return fail(errorFor(res.status));
        body = await res.json();
      } catch (e) {
        return fail('offline');
      }
      try {
        return { ok: true, doc: shared.parse(decode(body.content)), sha: body.sha };
      } catch (e) {
        return fail('unreadable');
      }
    }

    async function write(token, change, now) {
      const current = await read(token);
      if (!current.ok) return current;
      const coffees = change(current.doc.coffees);
      if (coffees === STALE) return fail('conflict');
      // Sempre depois da data atual: relógio de aparelho errado não deixa os outros presos na lista antiga.
      const updatedAt = new Date(Math.max(now.getTime(), Date.parse(current.doc.updatedAt) + 1)).toISOString();
      const text = shared.serialize({ updatedAt, coffees });
      const doc = shared.parse(text); // nunca grava o que não dá para ler depois
      try {
        const res = await request(FILE, token, {
          method: 'PUT',
          body: JSON.stringify({
            message: 'dados: atualiza os cafés', content: encode(text), sha: current.sha, branch: BRANCH,
          }),
        });
        return res.ok ? { ok: true, doc } : fail(errorFor(res.status));
      } catch (e) {
        return fail('offline');
      }
    }

    async function save(token, change, now = new Date()) {
      if (busy) return fail('busy');
      busy = true;
      try {
        return await write(token, change, now);
      } finally {
        busy = false;
      }
    }

    return { login, read, save };
  }

  return { OWNER, STALE, create };
})();
if (typeof module !== 'undefined') module.exports = GitHub;
