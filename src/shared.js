const Shared = (() => {
  const core = typeof module !== 'undefined' ? require('./core.js') : Core;
  const store = typeof module !== 'undefined' ? require('./storage.js') : Store;
  const KEY = 'cafe.pub.v1';
  const DONE_KEY = 'cafe.pub.migrated';

  function parse(text) {
    const coffees = store.parse(text);
    const { updatedAt } = JSON.parse(text);
    if (typeof updatedAt !== 'string' || Number.isNaN(Date.parse(updatedAt))) throw new Error('formato desconhecido');
    return { updatedAt, coffees };
  }

  const serialize = ({ updatedAt, coffees }) => JSON.stringify({ version: 1, updatedAt, coffees }, null, 2) + '\n';

  function newest(a, b) {
    if (!a || !b) return a || b || null;
    return Date.parse(b.updatedAt) > Date.parse(a.updatedAt) ? b : a;
  }

  // Cópia local da lista publicada; nunca usa a chave dos cafés antigos.
  function cache(backend) {
    return {
      read() {
        try {
          const text = backend.getItem(KEY);
          return text === null ? null : parse(text);
        } catch (e) {
          return null;
        }
      },
      write(doc) {
        try {
          const text = backend.getItem(KEY);
          if (text !== null) parse(text); // ilegível não é sobrescrito
          backend.setItem(KEY, serialize(doc));
          return true;
        } catch (e) {
          return false;
        }
      },
    };
  }

  const same = (a, b) => a !== undefined && b !== undefined && JSON.stringify(core.normalize(a)) === JSON.stringify(core.normalize(b));
  const byId = (list, id) => list.find((c) => c.id === id);

  // Cafés locais que ainda não estão na lista publicada.
  function pending(local, published) {
    return local.filter((c) => {
      const pub = published.find((p) => p.id === c.id);
      return c.id === 'especial' ? !same(c, core.defaultCoffee()) && !same(c, pub) : !pub;
    });
  }

  // Mudanças aplicadas sobre a lista lida na hora de gravar. null = a lista mudou desde que o dono a viu.
  // Alterar: o café aberto (original) tem de estar lá, igual; café novo (original null) só entra.
  function edit(current, original, coffee) {
    if (original && !same(byId(current, original.id), original)) return null;
    return store.upsert(current, coffee);
  }

  function drop(current, original) {
    if (!same(byId(current, original.id), original)) return null;
    return store.remove(current, original.id);
  }

  // Publica só os pendentes mostrados (shown) que ainda faltam; o Especial só substitui
  // o publicado se este ainda é o que estava na lista mostrada (before).
  function publish(current, local, shown, before) {
    const fresh = pending(local, current).filter((c) => shown.some((s) => s.id === c.id));
    if (fresh.some((c) => c.id === 'especial') && !same(byId(current, 'especial'), byId(before, 'especial'))) return null;
    return fresh.reduce(store.upsert, current);
  }

  return { KEY, DONE_KEY, parse, serialize, newest, cache, pending, edit, drop, publish };
})();
if (typeof module !== 'undefined') module.exports = Shared;
