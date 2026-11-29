const Store = (() => {
  const core = typeof module !== 'undefined' ? require('./core.js') : Core;
  const KEY = 'cafe.v1';

  function parse(text) {
    const data = JSON.parse(text);
    const list = data.version === 1 ? data.coffees : null;
    const valid = Array.isArray(list)
      && list.every((c) => c && typeof c.id === 'string' && core.validate(c).length === 0)
      && list.some((c) => c.id === 'especial');
    if (!valid) throw new Error('formato desconhecido');
    return list.map(core.normalize);
  }

  function create(backend) {
    let writable = false;
    const api = {
      load() {
        writable = false;
        let text;
        try { text = backend.getItem(KEY); } catch (e) { return { ok: false, error: 'unavailable' }; }
        try {
          const coffees = text === null ? [core.defaultCoffee()] : parse(text);
          writable = true;
          return { ok: true, coffees };
        } catch (e) {
          return { ok: false, error: 'unreadable' };
        }
      },
      save(coffees) {
        if (!writable) return false;
        try {
          backend.setItem(KEY, JSON.stringify({ version: 1, coffees }));
          return true;
        } catch (e) {
          return false;
        }
      },
      // Relê antes de gravar, para não apagar o que outra aba salvou.
      update(change) {
        const fresh = api.load();
        if (!fresh.ok) return { ok: false };
        const coffees = change(fresh.coffees);
        return api.save(coffees) ? { ok: true, coffees } : { ok: false };
      },
    };
    return api;
  }

  const upsert = (coffees, coffee) => coffees.some((c) => c.id === coffee.id)
    ? coffees.map((c) => (c.id === coffee.id ? coffee : c))
    : [...coffees, coffee];

  const remove = (coffees, id) => (id === 'especial' ? coffees : coffees.filter((c) => c.id !== id));

  return { KEY, parse, create, upsert, remove };
})();
if (typeof module !== 'undefined') module.exports = Store;
