const App = (() => {
  const store = Store.create((() => { try { return window.localStorage; } catch (e) { return null; } })());
  const root = document.getElementById('app');
  const loaded = store.load();
  let coffees = loaded.ok ? loaded.coffees : [Core.defaultCoffee()];
  const loadProblem = loaded.ok ? '' : 'Não foi possível ler os cafés salvos.';
  let leave = () => {};

  function h(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else if (key.includes('-')) node.setAttribute(key, value);
      else node[key] = value;
    }
    node.append(...children.filter((c) => c !== null && c !== false));
    return node;
  }
  const button = (text, onclick, className = '') => h('button', { type: 'button', textContent: text, onclick, className });
  const card = (...children) => h('div', { className: 'card' }, ...children);
  const notice = () => loadProblem && h('p', { className: 'notice', role: 'alert', textContent: loadProblem });
  const water = (coffee) => Core.derive(coffee.steps).water;
  const decimal = (n) => String(n).replace('.', ',');

  const gearIcon = () => document.getElementById('gear').content.cloneNode(true);

  function home() {
    root.append(
      h('button', { type: 'button', className: 'gear', 'aria-label': 'Configurações', onclick: () => show('config') }, gearIcon()),
      h('h1', { textContent: 'Meus cafés' }),
      ...[notice(), ...coffees.map((c) => button(c.name, () => show('prep', c.id), 'primary'))].filter(Boolean),
    );
  }

  function config() {
    const rows = coffees.map((c) => h('button', { type: 'button', className: 'row', onclick: () => show('edit', c.id) },
      h('span', {}, c.name, h('span', { className: 'sub', textContent: `${decimal(c.dose)} g · ${decimal(water(c))} ml` })),
      h('span', { textContent: '›', 'aria-hidden': 'true' })));
    root.append(...[
      button('‹ Início', () => show('home'), 'link'),
      h('h1', { textContent: 'Configurações' }),
      notice(),
      h('h2', { textContent: 'Cafés cadastrados' }),
      card(...rows),
      button('+ Novo café', () => show('edit'), 'primary'),
    ].filter(Boolean));
  }

  function edit(id) {
    const saved = coffees.find((c) => c.id === id);
    const draft = saved
      ? { ...saved, turns: String(saved.turns), index: String(saved.index), dose: decimal(saved.dose),
          steps: saved.steps.map((s) => ({ water: decimal(s.water), dur: String(s.dur) })) }
      : { id: crypto.randomUUID(), name: '', grinder: '', turns: '', index: '', dose: '', steps: [] };
    const fields = {};
    const message = h('p', { className: 'notice', role: 'alert' });
    const table = h('div', { className: 'card steps' });
    const totalWater = h('output');
    const totalTime = h('output');
    let outputs = [];

    function recompute() {
      const d = Core.derive(draft.steps);
      totalWater.textContent = decimal(d.water);
      totalTime.textContent = Core.formatTime(d.time);
      d.rows.forEach((row, i) => {
        outputs[i].start.textContent = Core.formatTime(row.start);
        outputs[i].total.textContent = decimal(row.total);
      });
    }

    function input(key, target, prop, mode, extra = {}) {
      const node = h('input', { id: key.replaceAll('.', '-'), type: 'text', value: target[prop], autocomplete: 'off', ...extra,
        oninput: () => { target[prop] = node.value; node.removeAttribute('aria-invalid'); recompute(); } });
      if (mode) node.inputMode = mode;
      fields[key] = node;
      return node;
    }
    const field = (label, control) => h('label', { className: 'card field' }, label, control);

    function steps() {
      outputs = draft.steps.map(() => ({ start: h('output'), total: h('output', { className: 'total' }) }));
      const lines = draft.steps.map((step, i) => h('div', { className: 'line' },
        outputs[i].start,
        input(`steps.${i}.water`, step, 'water', 'decimal', { 'aria-label': `Água da etapa ${i + 1} em gramas`, maxLength: 6 }),
        outputs[i].total,
        input(`steps.${i}.dur`, step, 'dur', 'numeric', { 'aria-label': `Duração da etapa ${i + 1} em segundos`, maxLength: 4 }),
        h('button', { type: 'button', className: 'remove', textContent: '×', 'aria-label': `Remover etapa ${i + 1}`,
          onclick: () => { draft.steps.splice(i, 1); steps(); } })));
      const add = button('+ Adicionar etapa', () => { draft.steps.push({ water: '', dur: '' }); steps(); }, 'link strong');
      fields.steps = add;
      table.replaceChildren(
        h('div', { className: 'line head' }, ...['Início', 'Água (g)', 'Acumu­lado (g)', 'Duração (s)', ''].map((t) => h('span', { textContent: t }))),
        ...lines, add);
      recompute();
    }

    function save() {
      const bad = Core.validate(draft);
      root.querySelectorAll('[aria-invalid]').forEach((n) => n.removeAttribute('aria-invalid'));
      if (bad.length) {
        bad.forEach((key) => fields[key].setAttribute('aria-invalid', 'true'));
        message.textContent = bad.length === 1 && bad[0] === 'steps' ? 'Adicione ao menos uma etapa.' : 'Preencha os campos marcados.';
        root.scrollTop = 0;
        return;
      }
      const result = store.update((list) => Store.upsert(list, Core.normalize(draft)));
      if (!result.ok) {
        message.textContent = 'Não foi possível salvar.';
        root.scrollTop = 0;
        return;
      }
      coffees = result.coffees;
      show('config');
    }

    const grinder = h('select', { id: 'grinder', onchange: () => { draft.grinder = grinder.value; grinder.removeAttribute('aria-invalid'); } },
      h('option', { value: '', textContent: 'Selecione' }),
      ...Core.GRINDERS.map((g) => h('option', { value: g, textContent: g })));
    grinder.value = draft.grinder;
    fields.grinder = grinder;

    let removal = null;
    if (saved && saved.id !== 'especial') {
      removal = h('div', { className: 'card center' });
      const ask = () => removal.replaceChildren(button('Excluir café', () => removal.replaceChildren(
        h('p', { textContent: 'Excluir este café?' }),
        button('Excluir', () => {
          const result = store.update((list) => Store.remove(list, saved.id));
          if (!result.ok) { message.textContent = 'Não foi possível salvar.'; root.scrollTop = 0; return; }
          coffees = result.coffees;
          show('config');
        }, 'danger strong'),
        button('Cancelar', ask)), 'danger'));
      ask();
    }

    root.append(...[
      h('div', { className: 'bar' }, button('Cancelar', () => show('config'), 'link'), h('h1', { textContent: 'Café' }), button('Salvar', save, 'link strong')),
      notice(),
      message,
      field('Nome do café', input('name', draft, 'name', '', { maxLength: 60, placeholder: 'Ex.: Café da fazenda' })),
      field('Moedor', grinder),
      h('h2', { textContent: 'Moagem' }),
      h('div', { className: 'two' }, field('Voltas', input('turns', draft, 'turns', 'numeric', { maxLength: 3 })), field('Index', input('index', draft, 'index', 'numeric', { maxLength: 3 }))),
      h('div', { className: 'three' },
        field('Café (g)', input('dose', draft, 'dose', 'decimal', { maxLength: 6 })),
        h('div', { className: 'card field computed' }, 'Água (ml)', totalWater),
        h('div', { className: 'card field computed' }, 'Tempo total', totalTime)),
      h('h2', { textContent: 'Etapas' }),
      table,
      removal,
    ].filter(Boolean));
    steps();
  }

  function prep(id) {
    const coffee = coffees.find((c) => c.id === id);
    const info = Core.derive(coffee.steps);
    const brew = Brew.create({ steps: coffee.steps, now: () => Date.now(), audio: Device.audio });
    const clock = h('div', { className: 'timer', role: 'timer', 'aria-label': 'Tempo de preparo' });
    const phase = h('h2');
    const action = h('p', { className: 'action' });
    const target = h('p');
    const fill = h('div');
    const next = h('p', { className: 'sub' });
    const wakeProblem = h('p', { className: 'notice', role: 'alert' });
    const soundProblem = h('p', { className: 'notice', role: 'alert' });
    let silentSince = 0;
    const rows = info.rows.map((r) => h('div', {},
      h('span', { textContent: Core.formatTime(r.start) }),
      h('span', { textContent: `+${decimal(r.water)} g` }),
      h('span', { textContent: `${decimal(r.total)} g` })));
    const list = h('div', { className: 'card list' }, ...rows);
    let shown = -1;
    const go = button('', () => { brew.press(); draw(); }, 'primary go');
    const set = (node, text) => { if (node.textContent !== text) node.textContent = text; };

    function draw() {
      const s = brew.snapshot();
      const row = info.rows[s.step];
      const after = info.rows[s.step + 1];
      const left = Core.formatTime(s.remaining);
      set(clock, Core.formatTime(s.sec));
      clock.className = 'timer' + (s.cue ? ` ${s.cue.kind}` : '');
      set(phase, s.done ? 'Meta atingida' : `Etapa ${s.step + 1} de ${info.rows.length}`);
      set(action, s.done ? 'Pronto' : `Despeje ${decimal(row.water)} g`);
      set(target, s.done ? `Total de água: ${decimal(info.water)} g` : `até ${decimal(row.total)} g na balança`);
      fill.style.width = `${Math.round(s.progress * 100)}%`;
      set(next, s.done ? (s.mode === 'running' ? 'Cronômetro segue até você parar' : 'Bom café')
        : after ? `Próxima: +${decimal(after.water)} g em ${left}` : `Termina em ${left}`);
      rows.forEach((node, i) => { node.className = !s.done && i === s.step ? 'now' : s.done || i < s.step ? 'past' : ''; });
      if (shown !== s.step) {
        shown = s.step;
        list.scrollTop = rows[s.step].offsetTop - 8;
      }
      if (s.mode !== 'running' || !Device.audio.silent()) silentSince = 0;
      else if (!silentSince) silentSince = Date.now();
      set(soundProblem, silentSince && Date.now() - silentSince > 1000 ? 'Toque na tela para reativar o som.' : '');
      set(go, { waiting: 'Iniciar', running: 'Parar', stopped: 'Zerar' }[s.mode]);
    }

    async function awake() {
      const ok = await Device.keepAwake(true);
      wakeProblem.textContent = ok ? '' : 'Não foi possível manter a tela acesa.';
    }
    function visible() {
      if (document.visibilityState !== 'visible') return;
      awake();
      brew.resume();
      draw();
    }

    // O iOS só religa o áudio interrompido a partir de um toque.
    function touched() {
      if (Device.audio.silent()) brew.resume();
    }

    root.append(
      h('div', { className: 'top' },
        button('‹ Início', () => show('home'), 'link'),
        h('h1', { className: 'title', textContent: coffee.name })),
      h('p', { className: 'sub center', textContent: `${decimal(coffee.dose)} g de café · ${decimal(info.water)} ml de água` }),
      h('div', { className: 'card center' }, h('p', { className: 'strong', textContent: coffee.grinder }),
        h('p', { className: 'sub', textContent: `Moagem: ${coffee.turns} ${coffee.turns === 1 ? 'volta' : 'voltas'} · index ${coffee.index}` })),
      card(clock, h('div', { className: 'goal', textContent: `meta ${Core.formatTime(info.time)}` })),
      h('div', { className: 'card center' }, phase, action, target, h('div', { className: 'progress', 'aria-hidden': 'true' }, fill), next),
      list,
      wakeProblem,
      soundProblem,
      go,
    );

    const timer = setInterval(draw, 40);
    document.addEventListener('visibilitychange', visible);
    document.addEventListener('click', touched);
    leave = () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
      document.removeEventListener('click', touched);
      brew.dispose();
      Device.keepAwake(false);
    };
    draw();
    awake();
  }

  function show(screen, id) {
    leave();
    leave = () => {};
    root.replaceChildren();
    root.className = screen;
    ({ home, config, edit, prep })[screen](id);
    root.scrollTop = 0;
  }

  show('home');
  return { show };
})();
