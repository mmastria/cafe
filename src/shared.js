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

  // Cafés locais que ainda não estão na lista publicada.
  function pending(local, published) {
    const same = (a, b) => b !== undefined && JSON.stringify(core.normalize(a)) === JSON.stringify(core.normalize(b));
    return local.filter((c) => {
      const pub = published.find((p) => p.id === c.id);
      return c.id === 'especial' ? !same(c, core.defaultCoffee()) && !same(c, pub) : !pub;
    });
  }

  return { KEY, DONE_KEY, parse, serialize, newest, cache, pending };
})();
if (typeof module !== 'undefined') module.exports = Shared;
