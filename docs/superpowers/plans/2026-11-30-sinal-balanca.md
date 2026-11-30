# Sinal da balança Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O app aprende o bipe da balança em Configurações e, no preparo, dispara Iniciar ao ouvi-lo.

**Architecture:** `src/signal.js` (novo, sem DOM) acha o pico do espectro, agrupa quadros em bipes, aprende o sinal e o compara. `src/device.js` abre o microfone com um `AnalyserNode` e entrega os espectros. O sinal é publicado em `sinal.json`, ao lado de `cafes.json`, gravado por `src/github.js`. `src/app.js` só liga as telas a esses dois.

**Tech Stack:** JavaScript sem bibliotecas, Web Audio, `getUserMedia`, `node --test`.

**Spec:** `docs/superpowers/specs/2026-11-30-sinal-balanca-design.md`

## Global Constraints

- Sem bibliotecas; sem `innerHTML`, `alert`, `confirm` ou `prompt`.
- Nenhum áudio é guardado ou enviado. Só `sinal.json` na raiz do repositório (branch `main`): `{ "version": 1, "freq": Hz, "duracao": ms, "gravadoEm": ISO }`, com cópia local na chave `cafe.sinal.v1`. Não criar o arquivo à mão: ele nasce na primeira gravação.
- Textos exatos: `Gravar sinal da balança` (botão, e caixa sem sinal), `Regravar sinal da balança`, `Pressione várias vezes o botão da balança que emite o som. N` (N de 5 a 1), `Sinal identificado e salvo.` (3 s), `Sinal não identificado. Tente de novo.`, `Não foi possível usar o microfone.`, `Salvando…`, `Não foi possível salvar. {motivo}` (via `failText`).
- Gravação de 5 s, contados depois que o microfone abre; válida com ao menos 3 bipes parecidos.
- Microfone sem `echoCancellation`, `noiseSuppression` e `autoGainControl`.
- Módulos no padrão atual: `const Nome = (() => {…})();` e `if (typeof module !== 'undefined') module.exports = Nome;`.
- Trabalhar no branch `sinal-balanca`. Commits terminam com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- `git push` e merge na `main` publicam o site: só com o OK do dono.

## Review Focus

1. Sair da tela (ou o app ficar oculto) com o pedido de permissão ainda aberto: o microfone é fechado assim que abrir (Task 1, `listen`; Tasks 3 e 4).
2. Dois toques rápidos no microfone: nenhum fluxo fica aberto (Task 2 e Task 4).
3. Tom contínuo ou barulho largo: não vira bipe (Task 1).
4. `sinal.json` ausente (404) ou ilegível: vale a cópia; sem cópia, microfone desabilitado, sem erro (Tasks 1 e 4).
5. Falha ao salvar no GitHub (sem conexão, token vencido, conflito): a caixa diz o motivo e o sinal anterior continua (Tasks 3 e 4).

---

### Task 0: Branch e base

- [ ] **Step 1:** `git switch -c sinal-balanca`
- [ ] **Step 2:** `node --test` → 57 pass.
- [ ] **Step 3:** Commitar o que já está pronto: `git add src` e `git commit -m "feat: botão de microfone no preparo e menos avisos"`; depois `git add docs` e `git commit -m "docs: design e plano do sinal da balança"`.

### Task 1: Detector (`src/signal.js`)

**Files:** Create `src/signal.js`, `tests/signal.test.js`; Modify `tools/build.js` (incluir `signal.js` antes de `app.js`), `tests/build.test.js`

**Interfaces — Produces:**
- `Signal.peak(db: Float32Array, binHz: number): number | null`: frequência dominante entre 500 e 8000 Hz, com interpolação parabólica; `null` se o pico for menor que -95 dB ou não passar a mediana da faixa em 20 dB.
- `Signal.tracker(): { push(freq: number | null, ms: number): Beep | null }`, com `Beep = { freq, duracao }`. O bipe é devolvido quando termina (silêncio por mais de 30 ms, ou frequência fora de 3%). Descarta duração menor que 30 ms ou maior que 1500 ms.
- `Signal.learn(beeps: Beep[]): { freq, duracao } | null`: maior grupo com `freq` a até 3% e `duracao` a até 50% (mínimo 40 ms) de um mesmo bipe; `null` com menos de 3; devolve as medianas.
- `Signal.matches(signal, beep): boolean`: mesmas tolerâncias.
- `Sinal = { freq, duracao, gravadoEm }`. `Signal.parse(text): Sinal` (lança se não for `version` 1 com números positivos e data válida); `Signal.serialize(sinal): string` (com `version: 1` e quebra de linha no fim); `Signal.newest(a, b): Sinal | null` (maior `gravadoEm`; aceita `null`).
- `Signal.KEY = 'cafe.sinal.v1'`; cópia local: `Signal.read(backend): Sinal | null`; `Signal.write(backend, sinal): boolean`.
- `Signal.listen(mic, onBeep: (beep) => void): { ready: Promise<boolean>, close(): void }`: usa `mic.open` (Task 2) com `peak` e `tracker`. `ready` é `false` se o microfone falhar. `close()` antes de `ready` fecha o fluxo assim que ele abrir e nenhum bipe é entregue.

- [ ] **Step 1: Testes que falham.** Ajudantes: `spectrum(hz, dbPico)` (fundo -100 dB, 1024 posições, `binHz = 23.4375`) e `run(tracker, [[freq, msDeDuracao]])` com passo de 10 ms.

```js
test('pico: acha o tom e ignora o fraco, o fora da faixa e o barulho largo', () => {
  assert.ok(Math.abs(S.peak(spectrum(2700, -30), BIN) - 2700) < 24);
  assert.equal(S.peak(spectrum(2700, -70), BIN), null);
  assert.equal(S.peak(spectrum(200, -20), BIN), null);
  assert.equal(S.peak(new Float32Array(1024).fill(-40), BIN), null);
});
test('rastreador: um bipe curto vira um bipe; tom contínuo e estalo não', () => {
  const [beep, ...rest] = run(S.tracker(), [[2700, 100], [null, 100]]);
  assert.equal(rest.length, 0);
  assert.ok(Math.abs(beep.duracao - 100) <= 10 && beep.freq === 2700);
  assert.equal(run(S.tracker(), [[2700, 3000], [null, 100]]).length, 0);
  assert.equal(run(S.tracker(), [[2700, 10], [null, 100]]).length, 0);
});
test('aprende com 3 bipes parecidos e não com 2 nem com sons diferentes', () => {
  const b = (freq, duracao) => ({ freq, duracao });
  assert.deepEqual(S.learn([b(2700, 100), b(2710, 110), b(900, 400), b(2690, 90)]), b(2700, 100));
  assert.equal(S.learn([b(2700, 100), b(2700, 100)]), null);
  assert.equal(S.learn([b(900, 100), b(1800, 100), b(2700, 100)]), null);
});
test('compara tom e duração', () => {
  const s = { freq: 2700, duracao: 100 };
  assert.equal(S.matches(s, { freq: 2750, duracao: 130 }), true);
  assert.equal(S.matches(s, { freq: 2900, duracao: 100 }), false);
  assert.equal(S.matches(s, { freq: 2700, duracao: 400 }), false);
});
test('guarda e lê; ilegível conta como sem sinal; recusa de gravação devolve false', () => {
  const data = new Map(), backend = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  const sinal = { freq: 2700, duracao: 100, gravadoEm: '2026-11-30T12:00:00.000Z' };
  assert.equal(S.read(backend), null);
  assert.equal(S.write(backend, sinal), true);
  assert.deepEqual(S.read(backend), sinal);
  assert.deepEqual(S.parse(S.serialize(sinal)), sinal);
  const novo = { ...sinal, gravadoEm: '2026-12-01T00:00:00.000Z' };
  assert.deepEqual([S.newest(sinal, novo), S.newest(novo, sinal), S.newest(null, sinal), S.newest(null, null)], [novo, novo, sinal, null]);
  for (const bad of ['x', '{}', '{"version":1,"freq":"2700","duracao":100,"gravadoEm":"2026-11-30"}', 'null']) { data.set(S.KEY, bad); assert.equal(S.read(backend), null); }
  assert.equal(S.read(null), null);
  assert.equal(S.write({ setItem() { throw new Error('cheio'); } }, sinal), false);
});
test('escuta: entrega o bipe; fechar antes de abrir fecha o fluxo; microfone negado', async () => {
  let frame, closed = 0;
  const mic = { open: async (fn) => { frame = fn; return { close() { closed++; } }; } };
  const got = [];
  const on = S.listen(mic, (b) => got.push(b));
  assert.equal(await on.ready, true);
  for (let ms = 0; ms < 200; ms += 10) frame(ms < 100 ? spectrum(2700, -30) : spectrum(2700, -100), BIN, ms);
  assert.equal(got.length, 1);
  on.close();
  const early = S.listen(mic, (b) => got.push(b));
  early.close();
  await early.ready;
  assert.equal(closed, 2);
  assert.equal(await S.listen({ open: async () => { throw new Error('negado'); } }, () => {}).ready, false);
});
```

Em `tests/build.test.js`, somar `'cafe.sinal.v1'` à lista de trechos que o HTML deve conter.

- [ ] **Step 2:** `node --test` → FAIL (`Cannot find module '../src/signal.js'`).
- [ ] **Step 3:** Implementar `src/signal.js` conforme as interfaces e incluí-lo no build.
- [ ] **Step 4:** `node --test` → PASS.
- [ ] **Step 5:** Commit `feat: detector do sinal da balança`.

### Task 2: Microfone e liberação do áudio (`src/device.js`)

**Files:** Modify `src/device.js`, `tests/device.test.js`

**Interfaces — Produces:**
- `Device.createMic(nav, Context, timers = { set: setInterval, clear: clearInterval, now: () => performance.now() })` e `Device.mic`.
- `mic.open(onFrame: (db: Float32Array, binHz: number, ms: number) => void): Promise<{ close(): void }>`. Cria o contexto **antes** do primeiro `await` (exigência do iOS), `fftSize = 2048`, `smoothingTimeConstant = 0`, um quadro a cada 10 ms. `close()` para o intervalo, para todas as trilhas e fecha o contexto; pode ser chamado duas vezes. Rejeita se não houver suporte ou permissão, sem deixar contexto aberto.
- `Device.audio.unlock(): void`: chamado dentro de um toque; cria o contexto dos bipes se preciso, chama `resume()` e toca um som mudo.

- [ ] **Step 1: Testes que falham** com `nav`, contexto e `timers` falsos:
  - `'microfone: pede sem filtros, entrega quadros e fecha tudo'`: `getUserMedia` recebe `{ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }`; um tique chama `onFrame` com `binHz === 48000 / 2048`; depois de `close(); close()`, trilha parada uma vez, intervalo limpo, contexto fechado uma vez.
  - `'microfone negado ou sem suporte rejeita e não deixa contexto aberto'`: `assert.rejects` para `getUserMedia` que rejeita e para `nav = {}`.
  - `'liberar o áudio no toque cria o contexto que os bipes reusam'`: `unlock()` seguido de `schedule(cues, 0)` → `log.contexts === 1`; sem `Context`, `unlock()` não lança.
- [ ] **Step 2:** `node --test tests/device.test.js` → FAIL.
- [ ] **Step 3:** Implementar. O som mudo do `unlock` não entra na lista que `stop()` corta, e o teste existente de `schedule` continua valendo.
- [ ] **Step 4:** `node --test` → PASS.
- [ ] **Step 5:** Commit `feat: acesso ao microfone`.

### Task 3: Gravação em Configurações

**Files:** Modify `src/github.js`, `tests/github.test.js`, `tools/build.js`, `tests/build.test.js`, `src/app.js`, `src/app.css`

**Interfaces — Consumes:** `Signal.listen`, `learn`, `parse`, `serialize`, `write`; `Device.mic`.

**Interfaces — Produces:** `github.saveSignal(token, { freq, duracao }, now = new Date()): Promise<{ ok: true, sinal } | { ok: false, error }>`, com os erros e o `busy` de `save`. Em `app.js`, `let sinal` com o sinal em vigor.

- [ ] **Step A: Testes que falham** em `tests/github.test.js`:
  - `'primeiro sinal cria sinal.json sem sha'`: GET 404 em `.../contents/sinal.json?ref=main`, PUT 201; corpo sem `sha`, `branch` `main`, `message` `dados: atualiza o sinal da balança`; o conteúdo passa em `Signal.parse`.
  - `'regravar usa o sha e avança gravadoEm'`: GET 200 com data à frente de `now` → PUT com o `sha` e `gravadoEm` 1 ms depois do remoto; remoto ilegível é sobrescrito.
  - `'erros do sinal não viram sucesso'`: GET 401 → `denied` sem PUT; PUT 409 → `conflict`; `fetch` que lança → `offline`; depois de falhar, dá para salvar de novo.
- [ ] **Step B:** `node --test` → FAIL; implementar `saveSignal`; `node --test` → PASS.
- [ ] **Step C:** Em `tests/build.test.js`, `'build publica o sinal quando existe'`: `dist/pages/sinal.json` existe se, e só se, `sinal.json` existe na raiz, e com o mesmo conteúdo. FAIL → implementar no build (apagando a cópia velha) → PASS.

- [ ] **Step 1:** Em `config`, dentro de `ready(doc)`, imediatamente antes de `h2` "Cafés cadastrados": botão `Gravar sinal da balança` com a classe `primary` e, abaixo, `<p class="signal-box" role="status">` com a mesma largura e `min-height: 50px`, borda `var(--line)`, raio 12px, texto centralizado.
- [ ] **Step 2:** Fluxo do toque: desabilita o botão; `Signal.listen`; se `ready` for `false`, texto do microfone; senão, contagem 5→1; ao fim, `close()` e `learn`. Só se `learn` devolver sinal: `Salvando…` e `github.saveSignal`; com `ok`, atualiza `sinal` e a cópia local (`Signal.write`), mesmo que a tela já tenha mudado. Resultado conforme os textos de Global Constraints; o de sucesso troca para `Regravar sinal da balança` após 3 s.
- [ ] **Step 3:** `leave` da tela e `visibilitychange` para oculto cancelam: fecham a escuta e limpam os temporizadores, sem gravar. Um toque com gravação em curso é ignorado (o `lock(false)` de Publicar reabilita botões).
- [ ] **Step 4:** `node --test && node tools/build.js` → PASS. No navegador (`preview_start` `cafe`, `/pages/index.html`), com `window.fetch` falso para `api.github.com`, token de teste e `getUserMedia` substituído por um `MediaStreamDestination` com oscilador em pulsos de 100 ms: conferir os textos de sem sinal, contagem, sucesso e regravar; o `PUT` falso recebe `sinal.json`; sem pulsos → `Sinal não identificado. Tente de novo.`, sem `PUT` e `cafe.sinal.v1` inalterado; `PUT` 401 → `Não foi possível salvar. Token sem permissão ou vencido.`; `getUserMedia` que rejeita → texto do microfone; sair no meio → trilha com `readyState === 'ended'`.
- [ ] **Step 5:** Commit `feat: gravar sinal da balança em Configurações`.

### Task 4: Escuta no preparo e README

**Files:** Modify `src/app.js`, `README.md`

**Interfaces — Consumes:** `Signal.listen`, `matches`, `read`, `write`, `parse`, `newest`; `Device.mic`, `Device.audio.unlock`; `sinal` (Task 3).

- [ ] **Step A:** `sinal` começa com `Signal.read(backend)`. `refresh` também busca `sinal.json` (`cache: 'no-store'`), sem atrasar nem alterar a leitura dos cafés; resposta válida passa por `Signal.newest` e atualiza a cópia; 404, falha ou ilegível não mudam nada. `sw.js` não muda: ele já guarda os arquivos do app.
- [ ] **Step 1:** Em `prep`: `mic.disabled` quando não há sinal ou o modo não é `waiting` (atualizado em `draw`). Substituir o comentário "não usa o microfone".
- [ ] **Step 2:** Toque no microfone solto: `Device.audio.unlock()` (síncrono), `aria-pressed="true"`, `Signal.listen`. Se `ready` for `false`, volta a solto, sem mensagem. Toque no pressionado: solta e fecha.
- [ ] **Step 3:** Bipe que combina: solta e fecha o microfone **antes** de `brew.press()`, depois `draw()`. Também soltam e fecham: tocar em Iniciar (que chama `unlock` pelo próprio `schedule`), sair da tela e `visibilitychange` oculto.
- [ ] **Step 4:** README: seção curta sobre gravar o sinal e usar o microfone, em "Cafés e edição"; o sinal é salvo em `sinal.json` e vale para todos; só quem tem token grava; limites: outros aparelhos recebem após a publicação, microfones diferentes podem não reconhecer, não testado em aparelhos. `src/`: incluir `signal.js`.
- [ ] **Step 5:** `node --test && node tools/build.js` → PASS. No navegador, com o mesmo microfone falso: sem sinal → botão desabilitado; com sinal, pulsos no tom gravado → botão principal vira `Parar`, microfone solto e trilha `ended`; pulsos em outro tom → continua `Iniciar`; dois toques rápidos, sair da tela e Iniciar manual → nenhuma trilha `live`. Sem erros no console.
- [ ] **Step 6:** Commit `feat: bipe da balança dispara o Iniciar`.
- [ ] **Step 7:** **PARAR.** Pedir o OK para merge e push. Depois de publicado, o dono testa no iPhone: gravar o sinal, disparar pela balança e ouvir os bipes do app. Ajustar tolerâncias só com o resultado informado.
