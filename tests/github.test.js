const test = require('node:test'), assert = require('node:assert/strict');
const Core = require('../src/core.js'), Store = require('../src/storage.js');
const Shared = require('../src/shared.js'), GitHub = require('../src/github.js');
const esp = Core.defaultCoffee();
const a = { ...Core.defaultCoffee(), id: 'a', name: 'A' };

// fetch falso: registra [url, opts] e responde pela fila; nada vai à rede.
function fake(...queue) {
  const f = async function (url, opts) {
    'use strict';
    assert.equal(this, undefined, 'fetch chamado como método');
    f.calls.push([url, opts]);
    assert.ok(queue.length, 'chamada inesperada: ' + url);
    const next = queue.shift();
    if (next instanceof Error) throw next;
    return next;
  };
  f.calls = [];
  return f;
}
const reply = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => body });
// Como a API devolve: base64 quebrado em linhas.
const file = (coffees, sha) => {
  const text = Shared.serialize({ updatedAt: '2026-01-01T00:00:00.000Z', coffees });
  return { content: Buffer.from(text, 'utf8').toString('base64').replace(/.{60}/g, '$&\n'), sha };
};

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
test('ler devolve a lista e o sha; o token vai só no cabeçalho', async () => {
  const f = fake(reply(200, file([esp, a], 'abc')), reply(404), new Error('rede'));
  const gh = GitHub.create(f);
  assert.deepEqual(await gh.read(' segredo\n'), {
    ok: true, doc: { updatedAt: '2026-01-01T00:00:00.000Z', coffees: [esp, a] }, sha: 'abc',
  });
  const [url, opts] = f.calls[0];
  assert.doesNotMatch(url, /segredo/);
  assert.equal(opts.headers.Authorization, 'Bearer segredo');
  assert.equal(opts.headers.Accept, 'application/vnd.github+json');
  assert.deepEqual(await gh.read('t'), { ok: false, error: 'denied' });
  assert.deepEqual(await gh.read('t'), { ok: false, error: 'offline' });
});
test('depois de qualquer falha dá para salvar de novo', async () => {
  const ok = () => reply(200, file([esp], 's'));
  const f = fake(new Error('rede'), reply(200, {}), ok(), new Error('rede'), ok(), ok(), reply(200, {}));
  const gh = GitHub.create(f);
  assert.equal((await gh.save('t', (l) => l)).error, 'offline');   // leitura sem rede
  assert.equal((await gh.save('t', (l) => l)).error, 'unreadable'); // resposta sem conteúdo
  assert.equal((await gh.save('t', (l) => l)).error, 'offline');   // gravação sem rede
  await assert.rejects(gh.save('t', () => { throw new Error('mudança'); }), /mudança/);
  assert.equal((await gh.save('t', (l) => l)).ok, true);
});
test('mudança que deixaria o arquivo ilegível não é gravada', async () => {
  const f = fake(reply(200, file([esp], 's')));
  await assert.rejects(GitHub.create(f).save('t', () => []));
  assert.equal(f.calls.length, 1);
});
test('mudança que desiste vira conflict, sem gravar', async () => {
  const f = fake(reply(200, file([esp], 'abc')));
  const gh = GitHub.create(f);
  assert.deepEqual(await gh.save('t', () => GitHub.STALE), { ok: false, error: 'conflict' });
  assert.equal(f.calls.length, 1);
});
test('relógio atrasado ou data à frente no arquivo: a gravação sempre avança updatedAt', async () => {
  const f = fake(reply(200, file([esp], 's')), reply(200, {}));
  // o arquivo é de 2026-01-01; o aparelho que grava acha que ainda é 2025
  const r = await GitHub.create(f).save('t', (l) => l, new Date('2025-12-31T00:00:00Z'));
  assert.equal(r.doc.updatedAt, '2026-01-01T00:00:00.001Z');
  assert.equal(Shared.parse(Buffer.from(JSON.parse(f.calls[1][1].body).content, 'base64').toString('utf8')).updatedAt, r.doc.updatedAt);
});

const Signal = require('../src/signal.js');
const som = { freq: 2700, duracao: 100 };
const signalFile = (gravadoEm, sha) => ({ content: Buffer.from(Signal.serialize({ ...som, gravadoEm }), 'utf8').toString('base64'), sha });
const sent = (call) => { const body = JSON.parse(call[1].body); return { body, text: Buffer.from(body.content, 'base64').toString('utf8') }; };
const AGORA = new Date('2026-03-01T00:00:00Z');

test('primeiro sinal cria sinal.json sem sha', async () => {
  const f = fake(reply(404, {}), reply(201, {}));
  const r = await GitHub.create(f).saveSignal('t', som, AGORA);
  assert.equal(f.calls[0][0], 'https://api.github.com/repos/mmastria/cafe/contents/sinal.json?ref=main');
  assert.equal(f.calls[1][0], 'https://api.github.com/repos/mmastria/cafe/contents/sinal.json');
  assert.equal(f.calls[1][1].method, 'PUT');
  const { body, text } = sent(f.calls[1]);
  assert.deepEqual([body.sha, body.branch, body.message], [undefined, 'main', 'dados: atualiza o sinal da balança']);
  assert.deepEqual(r, { ok: true, sinal: Signal.parse(text) });
  assert.deepEqual(r.sinal, { ...som, gravadoEm: '2026-03-01T00:00:00.000Z' });
});
test('regravar usa o sha e avança gravadoEm', async () => {
  const f = fake(reply(200, signalFile('2026-05-01T00:00:00.000Z', 's1')), reply(200, {}),
    reply(200, { content: Buffer.from('x').toString('base64'), sha: 's2' }), reply(200, {}));
  const gh = GitHub.create(f);
  const r = await gh.saveSignal('t', som, AGORA);
  assert.equal(sent(f.calls[1]).body.sha, 's1');
  assert.equal(r.sinal.gravadoEm, '2026-05-01T00:00:00.001Z');
  assert.equal((await gh.saveSignal('t', som, AGORA)).ok, true);
  assert.equal(sent(f.calls[3]).body.sha, 's2');
});
test('erros do sinal não viram sucesso', async () => {
  const f = fake(reply(401), reply(404, {}), reply(409), new Error('rede'), reply(404, {}), reply(201, {}));
  const gh = GitHub.create(f);
  assert.deepEqual(await gh.saveSignal('t', som, AGORA), { ok: false, error: 'denied' });
  assert.equal(f.calls.length, 1);
  assert.deepEqual(await gh.saveSignal('t', som, AGORA), { ok: false, error: 'conflict' });
  assert.deepEqual(await gh.saveSignal('t', som, AGORA), { ok: false, error: 'offline' });
  assert.equal((await gh.saveSignal('t', som, AGORA)).ok, true);
});
