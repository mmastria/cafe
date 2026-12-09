const App = (() => {
  const backend = (() => { try { return window.localStorage; } catch (e) { return null; } })();
  const store = Store.create(backend); // cafés antigos do aparelho: só leitura
  const cache = Shared.cache(backend);
  // Fica ligada à janela: o Safari recusa fetch chamado fora dela.
  const github = GitHub.create((url, opts) => window.fetch(url, opts));
  const root = document.getElementById('app');
  const UNREADABLE = 'O arquivo de cafés está com formato desconhecido.';
  const REASON = {
    denied: 'Token sem permissão ou vencido.',
    conflict: 'A lista mudou, tente de novo.',
    offline: 'Sem conexão.',
    unreadable: UNREADABLE,
  };

  let cachedText = null;
  try { cachedText = backend && backend.getItem(Shared.KEY); } catch (e) { cachedText = null; }
  let published = cache.read();
  let coffees = published ? published.coffees : [Core.defaultCoffee()];
  const cacheBad = cachedText != null && !published; // ilegível: não é usado nem sobrescrito
  let fileBad = false, unloaded = false;
  let sinal = Signal.read(backend); // sinal da balança em vigor
  let token = null; // só nesta variável: nunca em armazenamento, endereço ou página
  let owned = null; // lista lida do GitHub para editar
  let publishing = false; // Publicar em andamento: a oferta não é desenhada de novo
  let current = '', visit = 0;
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
  const alertText = (text = '') => h('p', { className: 'notice', role: 'alert', textContent: text });
  const water = (coffee) => Core.derive(coffee.steps).water;
  const decimal = (n) => String(n).replace('.', ',');
  const shown = (n) => (n == null ? '' : decimal(n));
  const failText = (error) => ('Não foi possível salvar. ' + (REASON[error] || '')).trim();
  // Desabilita os botões da tela, menos os de navegação.
  const lock = (on, keep) => root.querySelectorAll('button').forEach((b) => { if (!keep.includes(b)) b.disabled = on; });

  const gearIcon = () => document.getElementById('gear').content.cloneNode(true);

  function problems() {
    const list = [];
    if (cacheBad || fileBad) list.push(UNREADABLE);
    if (unloaded && !published) list.push('Não foi possível carregar os cafés.');
    return list;
  }

  // Fica com a lista mais nova; só grava a cópia com o que veio de Shared.parse ou do GitHub.
  function adopt(doc) {
    const best = Shared.newest(published, doc);
    if (best === published) return;
    published = best;
    coffees = best.coffees;
    cache.write(best);
  }

  const homeState = () => JSON.stringify([problems(), coffees]);

  // Sinal publicado ao lado dos cafés; ausente ou ilegível não muda nada.
  async function refreshSignal() {
    try {
      const res = await window.fetch('sinal.json', { cache: 'no-store' });
      if (!res.ok) return;
      const best = Signal.newest(sinal, Signal.parse(await res.text()));
      if (best === sinal) return;
      sinal = best;
      Signal.write(backend, best);
    } catch (e) { /* vale a cópia do aparelho */ }
  }

  async function refresh() {
    refreshSignal(); // sem atrasar os cafés
    const before = homeState();
    try {
      const res = await window.fetch('cafes.json', { cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      const text = await res.text();
      try {
        adopt(Shared.parse(text));
        fileBad = false; // uma releitura boa desfaz o aviso da anterior
      } catch (e) {
        fileBad = true;
        unloaded = true;
      }
    } catch (e) {
      unloaded = true;
    }
    // Só o Início é redesenhado; as outras telas veem a lista nova quando abrirem.
    if (current === 'home' && homeState() !== before) show('home');
  }

  // Grava no GitHub; o salvo vale para o aparelho mesmo se a tela já mudou.
  async function publish(change) {
    let result;
    try {
      result = await github.save(token, change);
    } catch (e) {
      result = { ok: false, error: 'invalid' };
    }
    if (result.ok) {
      published = result.doc;
      coffees = result.doc.coffees;
      cache.write(result.doc);
    }
    return result;
  }

  function home() {
    root.append(
      h('button', { type: 'button', className: 'gear', 'aria-label': 'Configurações', onclick: () => show(token ? 'config' : 'login') }, gearIcon()),
      h('h1', { textContent: 'Meus cafés' }),
      ...problems().map((text) => alertText(text)),
      ...coffees.map((c) => button(c.name, () => show('prep', c), 'primary')),
    );
  }

  // O build troca a marca pela versão e a data da publicação.
  const settingsTitle = () => [h('h1', { textContent: 'Configurações' }), h('p', { className: 'sub', textContent: '__VERSAO__' })];

  function login() {
    const mine = visit;
    const message = alertText();
    const user = h('input', { type: 'text', name: 'username', autocomplete: 'username', value: GitHub.OWNER,
      className: 'escondido', tabIndex: -1, 'aria-hidden': 'true' });
    const secret = h('input', { type: 'password', id: 'token', name: 'password', autocomplete: 'current-password',
      autocapitalize: 'off', spellcheck: false });
    const enter = h('button', { type: 'submit', textContent: 'Entrar', className: 'primary' });

    async function submit(event) {
      event.preventDefault();
      if (enter.disabled) return;
      const value = secret.value.trim();
      if (!value) { message.textContent = 'Token não aceito.'; return; }
      message.textContent = '';
      enter.disabled = true;
      let result;
      try { result = await github.login(value); } catch (e) { result = 'offline'; }
      if (visit !== mine) return; // saiu da tela: a resposta não vale mais
      enter.disabled = false;
      if (result !== 'ok') {
        message.textContent = result === 'denied' ? 'Token não aceito.' : 'Sem conexão com o GitHub.';
        return;
      }
      token = value;
      // Imita uma navegação, para o gerenciador de senhas entender que a entrada deu certo.
      try { history.replaceState(null, '', location.pathname); } catch (e) { /* sem histórico */ }
      show('config'); // o formulário sai da página
    }

    root.append(
      button('‹ Início', () => show('home'), 'link'),
      ...settingsTitle(),
      message,
      h('form', { method: 'post', className: 'login', onsubmit: submit },
        user,
        h('label', { className: 'card field' }, 'Token', secret),
        enter),
    );
  }

  function config(fresh) {
    const mine = visit;
    const message = alertText();
    const waiting = h('p', { className: 'sub', textContent: 'Carregando…' });
    const back = button('‹ Início', () => show('home'), 'link');
    const out = button('Sair', () => { token = null; owned = null; show('home'); }, 'link');
    root.append(back, ...settingsTitle(), message, waiting, out);

    const answered = () => { try { return backend.getItem(Shared.DONE_KEY) !== null; } catch (e) { return true; } };

    function leftovers(doc) {
      if (!backend || publishing || answered()) return null;
      const old = store.load();
      if (!old.ok) {
        if (old.error === 'unreadable') message.textContent = 'Não foi possível ler os cafés antigos deste aparelho.';
        return null;
      }
      const list = Shared.pending(old.coffees, doc.coffees);
      return list.length ? { local: old.coffees, list, before: doc.coffees } : null;
    }
    const settle = () => { try { backend.setItem(Shared.DONE_KEY, new Date().toISOString()); } catch (e) { /* tenta de novo depois */ } };

    function offer({ local, list, before }) {
      const box = card(
        h('p', { textContent: 'Estes cafés estão só neste aparelho:' }),
        ...list.map((c) => h('p', { className: 'strong',
          textContent: c.id === 'especial' ? `${c.name} (substitui o publicado)` : c.name })),
        h('div', { className: 'two' },
          button('Publicar', async () => {
            if (publishing || answered()) { box.remove(); return; } // já respondida em outra visita
            message.textContent = '';
            lock(true, [back, out]);
            publishing = true;
            const result = await publish((current) => Shared.publish(current, local, list, before) || GitHub.STALE);
            publishing = false;
            if (result.ok) settle(); // só depois de publicado
            if (visit !== mine) return;
            lock(false, []);
            if (result.ok) { show('config', result.doc); return; }
            if (result.error !== 'busy') { message.textContent = failText(result.error); root.scrollTop = 0; }
          }, 'primary'),
          button('Ignorar', () => { settle(); box.remove(); }, 'link strong')));
      return box;
    }

    // Gravar o sinal da balança: 5 s de microfone, aprende o bipe e publica.
    function recorder() {
      const box = h('p', { className: 'signal-box', role: 'status' });
      const start = button('Gravar sinal da balança', record, 'primary');
      let busy = false, cancel = null, settled = 0;
      const idle = () => { box.textContent = sinal ? 'Regravar sinal da balança' : 'Gravar sinal da balança'; };
      function finish(text) {
        busy = false;
        cancel = null;
        start.disabled = false;
        box.textContent = text;
      }

      function record() {
        if (busy) return;
        busy = true;
        start.disabled = true;
        clearTimeout(settled);
        const beeps = [];
        let stopped = false, timer = 0;
        const listening = Signal.listen(Device.mic, (beep) => beeps.push(beep));
        cancel = () => {
          stopped = true;
          clearInterval(timer);
          listening.close();
        };
        listening.ready.then((open) => {
          if (stopped) return;
          if (!open) { finish('Não foi possível usar o microfone.'); return; }
          let left = 5;
          const count = () => { box.textContent = `Pressione várias vezes o botão da balança que emite o som. ${left}`; };
          count();
          timer = setInterval(() => {
            left -= 1;
            if (left) { count(); return; }
            clearInterval(timer);
            listening.close();
            cancel = null; // daqui em diante é só salvar
            const learned = Signal.learn(beeps);
            if (learned) save(learned);
            else finish('Sinal não identificado. Tente de novo.');
          }, 1000);
        });
      }

      async function save(learned) {
        box.textContent = 'Salvando…';
        let result;
        try { result = await github.saveSignal(token, learned); } catch (e) { result = { ok: false, error: 'invalid' }; }
        // O salvo vale para o aparelho mesmo se a tela já mudou.
        if (result.ok) {
          sinal = result.sinal;
          Signal.write(backend, sinal);
        }
        if (visit !== mine) return;
        if (!result.ok) { finish(failText(result.error)); return; }
        finish('Sinal identificado e salvo.');
        settled = setTimeout(idle, 3000);
      }

      function stop() {
        if (!cancel) return;
        cancel();
        finish('');
        idle();
      }
      const hidden = () => { if (document.visibilityState !== 'visible') stop(); };
      document.addEventListener('visibilitychange', hidden);
      leave = () => {
        stop();
        clearTimeout(settled);
        document.removeEventListener('visibilitychange', hidden);
      };
      idle();
      return [start, box];
    }

    function ready(doc) {
      owned = doc;
      const rows = doc.coffees.map((c) => h('div', { className: 'item' },
        h('button', { type: 'button', className: 'row', onclick: () => show('edit', c.id) },
          h('span', {}, c.name, h('span', { className: 'sub', textContent: `${decimal(c.dose)} g · ${decimal(water(c))} ml` }))),
        h('button', { type: 'button', className: 'icon', textContent: '+', 'aria-label': `Copiar ${c.name}`, onclick: () => show('edit', { copy: c.id }) }),
        h('button', { type: 'button', className: 'icon', textContent: '›', 'aria-label': `Editar ${c.name}`, onclick: () => show('edit', c.id) })));
      const left = leftovers(doc);
      waiting.replaceWith(...[
        left ? offer(left) : null,
        ...recorder(),
        h('h2', { textContent: 'Cafés cadastrados' }),
        card(...rows),
        button('+ Novo café', () => show('edit'), 'primary'),
      ].filter(Boolean));
    }

    if (fresh) { ready(fresh); return; }
    github.read(token).catch(() => ({ ok: false, error: 'offline' })).then((result) => {
      if (visit !== mine) return;
      if (!result.ok) {
        waiting.remove();
        message.textContent = ('Não foi possível carregar os cafés. ' + (REASON[result.error] || '')).trim();
        return;
      }
      adopt(result.doc);
      ready(result.doc);
    });
  }

  // arg: id do café a editar, { copy: id } para um novo café com os dados de outro, ou nada.
  function edit(arg) {
    if (!token || !owned) { show(token ? 'config' : 'login'); return; }
    const mine = visit;
    const copying = arg && typeof arg === 'object';
    const source = owned.coffees.find((c) => c.id === (copying ? arg.copy : arg));
    const saved = copying ? undefined : source;
    const draft = source
      ? { ...source, id: copying ? crypto.randomUUID() : source.id, name: copying ? '' : source.name,
          turns: shown(source.turns), index: shown(source.index), clicks: shown(source.clicks), dose: decimal(source.dose),
          steps: source.steps.map((s) => ({ water: decimal(s.water), dur: String(s.dur) })) }
      : { id: crypto.randomUUID(), name: '', grinder: '', turns: '', index: '', clicks: '', dose: '', steps: [] };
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

    async function commit(change) {
      message.textContent = '';
      lock(true, [cancel]);
      const result = await publish(change);
      if (visit !== mine) return; // saiu da tela: a lista e a cópia já foram atualizadas
      lock(false, []);
      if (result.ok) { show('config', result.doc); return; }
      if (result.error === 'busy') return;
      message.textContent = failText(result.error); // o digitado continua na tela
      root.scrollTop = 0;
    }

    function save() {
      const bad = Core.validate(draft);
      root.querySelectorAll('[aria-invalid]').forEach((n) => n.removeAttribute('aria-invalid'));
      if (bad.length) {
        bad.forEach((key) => fields[key].setAttribute('aria-invalid', 'true'));
        message.textContent = ''; // só a marcação nos campos; apaga um erro anterior
        root.scrollTop = 0;
        return;
      }
      const coffee = Core.normalize(draft);
      commit((list) => Shared.edit(list, saved || null, coffee) || GitHub.STALE);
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
        button('Excluir', () => commit((list) => Shared.drop(list, saved) || GitHub.STALE), 'danger strong'),
        button('Cancelar', ask)), 'danger'));
      ask();
    }

    // Volta relendo do GitHub: depois de um conflito, o dono vê a lista atual.
    const cancel = button('Cancelar', () => show('config'), 'link');
    root.append(...[
      h('div', { className: 'bar' }, cancel, h('h1', { textContent: 'Café' }), button('Salvar', save, 'link strong')),
      message,
      field('Nome do café', input('name', draft, 'name', '', { maxLength: 60, placeholder: 'Ex.: Café da fazenda' })),
      field('Moedor', grinder),
      h('h2', { textContent: 'Moagem' }),
      h('div', { className: 'three' },
        field('Voltas', input('turns', draft, 'turns', 'numeric', { maxLength: 3 })),
        field('Index', input('index', draft, 'index', 'decimal', { maxLength: 5 })),
        field('Cliques', input('clicks', draft, 'clicks', 'numeric', { maxLength: 3 }))),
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

  // Recebe o café, não o id: a lista pode ter mudado depois que o Início foi desenhado.
  function grind(coffee) {
    const parts = [
      coffee.turns != null && `${coffee.turns} ${coffee.turns === 1 ? 'volta' : 'voltas'}`,
      coffee.index != null && `index ${decimal(coffee.index)}`,
      coffee.clicks != null && `${coffee.clicks} ${coffee.clicks === 1 ? 'clique' : 'cliques'}`,
    ].filter(Boolean);
    return parts.length ? h('p', { className: 'sub', textContent: 'Moagem: ' + parts.join(' · ') }) : null;
  }

  function prep(coffee) {
    const info = Core.derive(coffee.steps);
    const brew = Brew.create({ steps: coffee.steps, now: () => Date.now(), audio: Device.audio });
    const clock = h('div', { className: 'timer', role: 'timer', 'aria-label': 'Tempo de preparo' });
    const phase = h('h2');
    const action = h('p', { className: 'action' });
    const target = h('p', { className: 'target' });
    const fill = h('div');
    const next = h('p', { className: 'sub' });
    const soundProblem = h('p', { className: 'notice', role: 'alert' });
    let silentSince = 0;
    const rows = info.rows.map((r) => h('div', {},
      h('span', { textContent: Core.formatTime(r.start) }),
      h('span', { textContent: `+${decimal(r.water)} g` }),
      h('span', { textContent: `${decimal(r.total)} g` })));
    const list = h('div', { className: 'card list' }, ...rows);
    let shown = -1;
    // O texto cresce com a largura da tela; se ainda assim passar (valores longos ou decimais), encolhe só o necessário.
    function fit() {
      action.style.fontSize = '';
      const over = action.scrollWidth / action.clientWidth;
      if (over > 1) action.style.fontSize = `${parseFloat(getComputedStyle(action).fontSize) / over * 0.99}px`;
    }
    const go = button('', () => { release(); brew.press(); draw(); }, 'primary go');
    const set = (node, text) => { if (node.textContent !== text) node.textContent = text; };
    // Pressionado: escuta o bipe da balança, que dispara o Iniciar.
    const mic = h('button', { type: 'button', className: 'mic', 'aria-label': 'Microfone', 'aria-pressed': 'false', onclick: toggle },
      document.getElementById('mic').content.cloneNode(true));
    let listening = null;
    function release() {
      if (listening) listening.close();
      listening = null;
      mic.setAttribute('aria-pressed', 'false');
    }
    function toggle() {
      if (listening) { release(); return; }
      if (!sinal || brew.snapshot().mode !== 'waiting') return;
      Device.audio.unlock(); // dentro do toque, para os bipes do preparo tocarem depois
      mic.setAttribute('aria-pressed', 'true');
      const mine = listening = Signal.listen(Device.mic, (beep) => {
        if (listening !== mine || !Signal.matches(sinal, beep)) return;
        release(); // fecha o microfone antes de o app começar a apitar
        brew.press();
        draw();
      });
      mine.ready.then((open) => { if (!open && listening === mine) release(); });
    }

    function draw() {
      const s = brew.snapshot();
      const row = info.rows[s.step];
      const after = info.rows[s.step + 1];
      const left = Core.formatTime(s.remaining);
      set(clock, Core.formatTime(s.sec));
      clock.className = 'timer' + (s.cue ? ` ${s.cue.kind}` : '');
      set(phase, s.done ? 'Meta atingida' : `Etapa ${s.step + 1} de ${info.rows.length}`);
      // O total na balança só aparece da 2ª etapa em diante: na 1ª é igual à água.
      const say = s.done ? 'Pronto' : `Despeje ${decimal(row.water)} g` + (s.step > 0 ? ` (até ${decimal(row.total)} g)` : '');
      if (action.textContent !== say) { action.textContent = say; fit(); }
      set(target, s.done ? `Total de água: ${decimal(info.water)} g` : '');
      fill.style.width = `${Math.round(s.progress * 100)}%`;
      set(next, s.done ? (s.mode === 'running' ? 'Cronômetro segue até você encerrar' : 'Bom café')
        : after ? `Próxima: +${decimal(after.water)} g em ${left}` : `Termina em ${left}`);
      rows.forEach((node, i) => { node.className = !s.done && i === s.step ? 'now' : s.done || i < s.step ? 'past' : ''; });
      if (shown !== s.step) {
        shown = s.step;
        list.scrollTop = rows[s.step].offsetTop - 8;
      }
      if (s.mode !== 'running' || !Device.audio.silent()) silentSince = 0;
      else if (!silentSince) silentSince = Date.now();
      set(soundProblem, silentSince && Date.now() - silentSince > 1000 ? 'Toque na tela para reativar o som.' : '');
      set(go, { waiting: 'Iniciar', running: s.done ? 'Encerrar' : 'Parar', stopped: 'Zerar' }[s.mode]);
      mic.disabled = !sinal || s.mode !== 'waiting';
    }

    const awake = () => Device.keepAwake(true);
    function visible() {
      if (document.visibilityState !== 'visible') { release(); return; }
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
      h('div', { className: 'card center' }, h('p', { className: 'strong', textContent: coffee.grinder }), grind(coffee)),
      card(clock, h('div', { className: 'goal', textContent: `meta ${Core.formatTime(info.time)}` })),
      h('div', { className: 'card center' }, phase, action, target, h('div', { className: 'progress', 'aria-hidden': 'true' }, fill), next),
      list,
      soundProblem,
      h('div', { className: 'actions' }, go, mic),
    );

    const timer = setInterval(draw, 40);
    document.addEventListener('visibilitychange', visible);
    document.addEventListener('click', touched);
    window.addEventListener('resize', fit);
    leave = () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
      document.removeEventListener('click', touched);
      window.removeEventListener('resize', fit);
      release();
      brew.dispose();
      Device.keepAwake(false);
    };
    draw();
    awake();
  }

  function show(screen, arg) {
    leave();
    leave = () => {};
    visit += 1;
    current = screen;
    root.replaceChildren();
    ({ home, login, config, edit, prep })[screen](arg);
    root.scrollTop = 0;
  }

  show('home');
  refresh();
  // O app da Tela de Início volta da memória sem recarregar: relê ao voltar a ficar visível.
  // Registrado uma única vez, fora das telas e do refresh.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
  // Cópia da página para abrir sem internet. Se o navegador não permitir, o app segue sem ela.
  try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) { /* sem suporte */ }
  return { show };
})();
