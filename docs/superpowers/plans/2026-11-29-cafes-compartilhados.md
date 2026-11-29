# Cafés compartilhados Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Todos que abrem o site veem os mesmos cafés; só o dono altera, com um token vindo do gerenciador de senhas.

**Architecture:** `cafes.json` no repositório é publicado junto da página e lido sem token. A gravação usa a API de conteúdo do GitHub com o token mantido só em memória. Regras de dados e de rede ficam em dois módulos sem DOM, testados em Node.

**Tech Stack:** JavaScript sem bibliotecas, `node --test`, GitHub Pages e Actions.

**Spec:** `docs/superpowers/specs/2026-11-29-cafes-compartilhados-design.md`

## Global Constraints

- Sem bibliotecas; sem `innerHTML`, `alert`, `confirm` ou `prompt`.
- O token nunca vai para `localStorage`, `sessionStorage`, IndexedDB, cookie, URL ou log.
- A chave `cafe.v1` é só lida: nunca apagada nem sobrescrita.
- Dono `mmastria`, repositório `cafe`, branch `main`, arquivo `cafes.json`, formato `{ "version": 1, "updatedAt": "<ISO>", "coffees": [...] }`.
- O único endereço externo na página é `https://api.github.com`.
- Interface em português.
- Módulos seguem o padrão atual: `const Nome = (() => {…})();` e `if (typeof module !== 'undefined') module.exports = Nome;`.
- Commits terminam com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- `git push` publica o site: só nos pontos marcados, com o OK do dono.

## Review Focus

1. Dois toques em "Salvar" durante a gravação: um só commit (Task 3).
2. `cafes.json` ausente ou inválido (página de erro 404): mantém a cópia e não a sobrescreve (Task 2).
3. Token colado com espaços ou quebra de linha: aceito (Task 3).
4. Nome com acentos e emoji: volta igual depois de gravar (Task 3).
5. Recarregar antes de a nova publicação terminar: continua a lista recém-salva (Task 2).

## Arquivos

| Arquivo | Papel |
|---|---|
| `spike/senha.html` | teste do preenchimento de senha |
| `cafes.json` | lista publicada |
| `src/shared.js` (novo) | formato, cópia local e cafés pendentes |
| `src/github.js` (novo) | login, leitura e gravação |
| `src/storage.js` | passa a exportar `parse` |
| `src/app.js`, `src/app.css` | telas |
| `tools/build.js`, `tests/*`, `README.md` | build, testes, uso |

---

### Task 1: Teste do campo de senha nos aparelhos

**Files:** Create `spike/senha.html`; Modify `tools/build.js`, `tests/build.test.js`

**Interfaces:** Produces: marcação do formulário que a Task 5 repete.

- [ ] **Step 1: Teste que falha** em `tests/build.test.js`: `'build publica a página de teste de senha'`, com `assert.equal(read('pages/teste-senha.html'), fs.readFileSync(path.join(root, 'spike/senha.html'), 'utf8'))`.
- [ ] **Step 2:** `node --test` → FAIL (ENOENT).
- [ ] **Step 3:** Criar `spike/senha.html`, página completa (doctype, `lang="pt-BR"`, viewport) com:
  - `<form method="post">` com envio interceptado por `preventDefault`;
  - `<input type="text" name="username" autocomplete="username" value="mmastria" class="escondido" tabindex="-1" aria-hidden="true">`, com `.escondido { position: absolute; opacity: 0; width: 1px; height: 1px; pointer-events: none }`;
  - `<input type="password" name="password" autocomplete="current-password">` e botão `Entrar`;
  - depois de entrar: remove o formulário e mostra só `Recebi N caracteres.` e um botão `Testar de novo`;
  - aviso: `Use um valor de teste, não o seu token.`
  - O build copia o arquivo para `dist/pages/teste-senha.html`.
- [ ] **Step 4:** `node --test` → todos passam.
- [ ] **Step 5:** Commit (inclui spec e plano): `chore: teste do preenchimento de senha`. **Com o OK do dono,** `git push`.
- [ ] **Step 6: PARAR.** O dono testa em https://mmastria.github.io/cafe/teste-senha.html, no iPhone e no Android, no navegador e na Tela de Início: salvar a senha (oferta ou cadastro manual para `mmastria.github.io`), tocar no campo e ver a sugestão com Face ID ou digital, com o usuário escondido. Se o usuário escondido falhar, voltar à conversa antes de seguir.

### Task 2: Dados publicados

**Files:** Create `src/shared.js`, `cafes.json`, `tests/shared.test.js`; Modify `src/storage.js`

**Interfaces:**
- Consumes: `Core.defaultCoffee()`, `Core.normalize`.
- Produces: `Store.parse(text): Coffee[]` (lança erro). `Shared.KEY = 'cafe.pub.v1'`, `Shared.DONE_KEY = 'cafe.pub.migrated'`, `Shared.parse(text): Doc` onde `Doc = {updatedAt: string, coffees: Coffee[]}` (lança erro), `Shared.serialize(doc): string` (JSON com `version: 1`, indentação 2, `\n` final), `Shared.newest(a: Doc|null, b: Doc|null): Doc|null`, `Shared.cache(backend): {read(): Doc|null, write(doc): boolean}`, `Shared.pending(local: Coffee[], published: Coffee[]): Coffee[]`.

- [ ] **Step 1: Testes que falham** em `tests/shared.test.js` (`doc(updatedAt, ...coffees)` e um backend em memória como em `storage.test.js`; `a = {...Core.defaultCoffee(), id: 'a', name: 'A'}`, `old = '2026-01-01T00:00:00.000Z'`, `neu = '2026-02-01T00:00:00.000Z'`):

```js
test('ida e volta do formato', () => assert.deepEqual(Shared.parse(Shared.serialize(doc(old, esp))), doc(old, esp)));
test('recusa HTML, versão errada, sem data e sem o Especial', () => {
  for (const t of ['<!doctype html>', '{"version":2}', JSON.stringify({ version: 1, coffees: [esp] }), Shared.serialize(doc(old, a))])
    assert.throws(() => Shared.parse(t));
});
test('vale o mais recente, e null não apaga', () => {
  assert.equal(Shared.newest(doc(old, esp), doc(neu, esp)).updatedAt, neu);
  assert.equal(Shared.newest(null, doc(old, esp)).updatedAt, old);
  assert.equal(Shared.newest(null, null), null);
});
test('cópia ilegível não é sobrescrita', () => {
  const b = memory({ 'cafe.pub.v1': 'lixo' });
  assert.equal(Shared.cache(b).read(), null);
  assert.equal(Shared.cache(b).write(doc(old, esp)), false);
  assert.equal(b.getItem('cafe.pub.v1'), 'lixo');
});
test('cópia nunca toca em cafe.v1', () => {
  const b = memory({ 'cafe.v1': 'antigo' });
  assert.equal(Shared.cache(b).write(doc(old, esp)), true);
  assert.equal(b.getItem('cafe.v1'), 'antigo');
});
test('pendentes: novos e Especial alterado', () => {
  const mudado = { ...esp, dose: 20 };
  assert.deepEqual(Shared.pending([esp, a], [esp]), [a]);
  assert.deepEqual(Shared.pending([mudado], [esp]), [mudado]);
  assert.deepEqual(Shared.pending([esp], [mudado]), []);       // padrão intocado não é oferta
  assert.deepEqual(Shared.pending([mudado, a], [mudado, a]), []);
});
test('cafes.json do repositório é válido', () => Shared.parse(fs.readFileSync(path.join(__dirname, '../cafes.json'), 'utf8')));
```

- [ ] **Step 2:** `node --test` → FAIL (módulo não existe).
- [ ] **Step 3:** Exportar `parse` em `Store`; implementar `Shared`; criar `cafes.json` com `Shared.serialize({updatedAt: <agora>, coffees: [Core.defaultCoffee()]})`. `pending`: o Especial entra só se difere do padrão **e** do publicado; os demais, só se o `id` não está publicado. `cache` aceita `backend` nulo (`read` → null, `write` → false).
- [ ] **Step 4:** `node --test` → todos passam.
- [ ] **Step 5:** Commit: `feat: formato da lista publicada`.

### Task 3: Cliente do GitHub

**Files:** Create `src/github.js`, `tests/github.test.js`

**Interfaces:**
- Consumes: `Shared.parse`, `Shared.serialize`.
- Produces: `GitHub.OWNER = 'mmastria'`; `GitHub.create(fetchFn)` →
  - `login(token): Promise<'ok'|'denied'|'offline'>`
  - `read(token): Promise<{ok: true, doc, sha} | {ok: false, error}>`
  - `save(token, change: (Coffee[]) => Coffee[], now = new Date()): Promise<{ok: true, doc} | {ok: false, error}>`
  - `error`: `'denied'` (401, 403, 404), `'conflict'` (409, 422), `'offline'` (fetch rejeita ou outro status), `'unreadable'`, `'busy'`.

- [ ] **Step 1: Testes que falham** com um `fetch` falso que registra `[url, opts]` e responde por fila:

```js
test('login só aceita o dono, e apara o token', async () => {
  const f = fake(reply(200, { login: 'mmastria' }), reply(200, { login: 'outro' }), reply(401), new Error('rede'));
  const gh = GitHub.create(f);
  assert.equal(await gh.login('  t0k\n'), 'ok');
  assert.equal(f.calls[0][0], 'https://api.github.com/user');
  assert.equal(f.calls[0][1].headers.Authorization, 'Bearer t0k');
  assert.equal(await gh.login('x'), 'denied');
  assert.equal(await gh.login('x'), 'denied');
  assert.equal(await gh.login('x'), 'offline');
});
test('salvar relê, aplica só a mudança e grava com o sha; acentos e emoji voltam iguais', async () => {
  const remoto = { ...a, name: 'Do outro aparelho' }, novo = { ...a, id: 'n', name: 'Café ☕ São João' };
  const f = fake(reply(200, file([esp, remoto], 'abc')), reply(200, {}));
  const r = await GitHub.create(f).save('t', (l) => Store.upsert(l, novo), new Date('2026-03-01T00:00:00Z'));
  assert.equal(f.calls[0][0], 'https://api.github.com/repos/mmastria/cafe/contents/cafes.json?ref=main');
  assert.equal(f.calls[0][1].cache, 'no-store');
  assert.equal(f.calls[1][1].method, 'PUT');
  const body = JSON.parse(f.calls[1][1].body);
  assert.equal(body.sha, 'abc'); assert.equal(body.branch, 'main');
  const saved = Shared.parse(Buffer.from(body.content, 'base64').toString('utf8'));
  assert.deepEqual(saved.coffees.map((c) => c.name), [esp.name, 'Do outro aparelho', 'Café ☕ São João']);
  assert.equal(saved.updatedAt, '2026-03-01T00:00:00.000Z');
  assert.deepEqual(r, { ok: true, doc: saved });
});
test('erros não viram sucesso', async () => {
  for (const [status, error] of [[401, 'denied'], [403, 'denied'], [409, 'conflict'], [422, 'conflict'], [500, 'offline']]) {
    const f = fake(reply(200, file([esp], 's')), reply(status));
    assert.deepEqual(await GitHub.create(f).save('t', (l) => l), { ok: false, error });
  }
});
test('arquivo ilegível não é sobrescrito', async () => {
  const f = fake(reply(200, { content: btoa('lixo'), sha: 's' }));
  assert.deepEqual(await GitHub.create(f).save('t', (l) => l), { ok: false, error: 'unreadable' });
  assert.equal(f.calls.length, 1);
});
test('segundo salvar durante o primeiro não grava', async () => {
  const f = fake(reply(200, file([esp], 's')), reply(200, {}));
  const gh = GitHub.create(f);
  const [um, dois] = await Promise.all([gh.save('t', (l) => l), gh.save('t', (l) => l)]);
  assert.equal(um.ok, true);
  assert.deepEqual(dois, { ok: false, error: 'busy' });
  assert.equal(f.calls.length, 2);
});
```

- [ ] **Step 2:** `node --test` → FAIL.
- [ ] **Step 3:** Implementar. Base64 em UTF-8 com `TextEncoder`/`TextDecoder` + `btoa`/`atob` (a resposta traz quebras de linha no `content`). Cabeçalho `Accept: application/vnd.github+json`. Mensagem do commit: `dados: atualiza os cafés`.
- [ ] **Step 4:** `node --test` → todos passam.
- [ ] **Step 5:** Commit: `feat: leitura e gravação no GitHub`.

### Task 4: Telas, login e gravação

**Files:** Modify `src/app.js`, `src/app.css`, `tools/build.js`, `tests/build.test.js`

**Interfaces:** Consumes: tudo das Tasks 2 e 3 e o formulário da Task 1.

Uma tarefa só, porque ler a lista publicada sem gravar nela deixaria o app quebrado.

- [ ] **Step 1: Testes que falham** em `tests/build.test.js`:

```js
assert.deepEqual([...new Set(html.match(/https?:\/\/[^'"`\s/]+/g))], ['https://api.github.com']);  // substitui o https?:\/\/ proibido
assert.equal(read('pages/cafes.json'), fs.readFileSync(path.join(root, 'cafes.json'), 'utf8'));
assert.doesNotMatch(html, /setItem\([^)]*token/i);
```

- [ ] **Step 2:** `node --test` → FAIL.
- [ ] **Step 3: Build:** incluir `shared.js` e `github.js` antes de `app.js` (depois de `storage.js`); copiar `cafes.json` para `dist/pages/`.
- [ ] **Step 4: Lista:** abrir com a cópia (ou o Café Especial), buscar `cafes.json` com `cache: 'no-store'`, aplicar `Shared.newest` e gravar a cópia. Redesenhar só se a tela atual for o Início. Falha de rede é silenciosa quando há cópia; sem cópia: `Não foi possível carregar os cafés.`
- [ ] **Step 5: Tela `login`:** engrenagem vai para `config` se há token, senão `login`. Formulário igual ao da Task 1 (classe `escondido` em `app.css`), rótulo `Token`, botões `Entrar` e `‹ Início`. Mensagens: `denied` → `Token não aceito.`; `offline` → `Sem conexão com o GitHub.`. No sucesso, o token vai para uma variável de `App` e o formulário sai da página.
- [ ] **Step 6: Configurações:** ao abrir, `read(token)` e usar essa lista; se falhar, mostrar o erro sem permitir editar. Botão `Sair` apaga o token e volta ao Início.
- [ ] **Step 7: Salvar e excluir:** via `save(token, …)` com `Store.upsert`/`Store.remove`; botões desabilitados enquanto grava; sucesso atualiza lista e cópia; falha mantém o digitado e mostra `Não foi possível salvar.` seguido do motivo (`denied`: `Token sem permissão ou vencido.`; `conflict`: `A lista mudou, tente de novo.`; `offline`: `Sem conexão.`; `unreadable`: `O arquivo de cafés está com formato desconhecido.`). `busy` é ignorado.
- [ ] **Step 8: Pendentes:** em `config`, se `cafe.v1` é legível, `DONE_KEY` não existe e `Shared.pending` não é vazio: cartão com os nomes e `Publicar` / `Ignorar`. `Publicar` faz um único `save` com `upsert` de todos; `DONE_KEY` só é gravado após sucesso ou em `Ignorar`. `cafe.v1` ilegível: `Não foi possível ler os cafés antigos deste aparelho.`
- [ ] **Step 9:** `node --test` → todos passam. Conferir na prévia local (`cafes.json` ao lado, em `dist/pages/`): Início, tela de login e mensagem de token não aceito, sem token real.
- [ ] **Step 10:** Commit: `feat: cafés compartilhados com edição só do dono`.

### Task 5: Documentação e publicação

**Files:** Modify `README.md`; Delete `spike/senha.html` e sua cópia no build e no teste.

- [ ] **Step 1:** README: criar o token (*fine-grained*, só `mmastria/cafe`, Contents leitura e escrita, com validade), salvar no gerenciador para `mmastria.github.io` com usuário `mmastria`, `git pull` antes de enviar mudanças, artifact não é mais atualizado, limites (cerca de um minuto para os outros; sem edição sem internet).
- [ ] **Step 2:** Remover a página de teste; `node --test` → todos passam.
- [ ] **Step 3:** Commit: `docs: cafés compartilhados`. **Com o OK do dono,** `git pull --rebase && git push`; acompanhar a publicação com `gh run watch`.
- [ ] **Step 4:** O dono, com o próprio token: entra, publica os cafés antigos, cadastra um café fictício, confere em outro aparelho, exclui; recarrega e confirma que o token é pedido de novo.
