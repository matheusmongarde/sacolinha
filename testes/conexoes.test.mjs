import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { abrirBanco } from '../server/banco.mjs';
import { criarCofre } from '../server/cofre.mjs';
import { criarConexoes } from '../server/conexoes/index.mjs';
import { criarTarefas } from '../server/tarefas.mjs';

const novo = (t) => { const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'conexao-')); const banco = abrirBanco(pasta); t.after(() => { banco.fechar(); fs.rmSync(pasta, { recursive: true, force: true }); }); return { pasta, banco, cofre: criarCofre(pasta) }; };
const CHAVE = 'sk_test_segredoSuperSecreto1234';
const responde = (status, corpo = {}) => { const f = async (url, o) => { f.pedidos.push({ url, ...o }); if (status === 0) throw new Error('sem rede'); return new Response(JSON.stringify(corpo), { status }); }; f.pedidos = []; return f; };

test('a chave fica embaralhada no banco e nunca volta inteira', async (t) => {
  const { pasta, banco, cofre } = novo(t); const buscar = responde(200, { livemode: false }); const c = criarConexoes(banco, cofre, { buscar });
  const r = await c.salvar('stripe', { chave: ` ${CHAVE}\n` });
  assert.equal(r.estado, 'teste'); assert.equal(r.ligada, true); assert.equal(r.campos[0].fim, '1234'); assert.ok(!JSON.stringify(c.listar()).includes('segredoSuper'));
  assert.equal(buscar.pedidos[0].headers.authorization, `Bearer ${CHAVE}`); assert.equal(buscar.pedidos[0].redirect, 'error');
  assert.ok(!banco.um('SELECT segredos FROM conexoes').segredos.includes('segredo')); assert.equal(c.ligadas('pagamento')[0].segredos.chave, CHAVE);
  if (process.platform !== 'win32') assert.equal(fs.statSync(path.join(pasta, 'chave-mestra')).mode & 0o777, 0o600);
});
test('trocar segredo de uma conexão pela outra, ou perder a chave mestra, não abre nada', async (t) => {
  const { pasta, banco, cofre } = novo(t); const s = cofre.fechar({ a: 1 }, 'stripe'); assert.deepEqual(cofre.abrir(s, 'stripe'), { a: 1 }); assert.throws(() => cofre.abrir(s, 'mercadopago'));
  const c = criarConexoes(banco, cofre, { buscar: responde(200, { livemode: true }) }); assert.equal((await c.salvar('stripe', { chave: CHAVE })).estado, 'ok');
  fs.rmSync(path.join(pasta, 'chave-mestra')); const d = criarConexoes(banco, criarCofre(pasta)); assert.equal(d.listar().find((x) => x.id === 'stripe').estado, 'erro'); assert.deepEqual(d.ligadas('pagamento'), []);
});
test('chave recusada não entra; fora do ar guarda desligada e não derruba quem já funcionava', async (t) => {
  const { banco, cofre } = novo(t); const com = (s) => criarConexoes(banco, cofre, { buscar: responde(s, { livemode: true }) });
  await assert.rejects(com(401).salvar('stripe', { chave: CHAVE }), /não aceitou/); assert.equal(banco.um('SELECT COUNT(*) AS n FROM conexoes').n, 0);
  await assert.rejects(com(200).salvar('stripe', { chave: 'qualquer coisa' }), /não parece/);
  assert.equal((await com(0).salvar('stripe', { chave: CHAVE })).ligada, false); assert.throws(() => com(200).ligar('stripe', true), /Teste/);
  await com(200).testar('stripe'); assert.equal(com(200).ligar('stripe', true).ligada, true);
  assert.equal((await com(503).testar('stripe')).ligada, true); const r = await com(401).testar('stripe'); assert.equal(r.ligada, false); assert.equal(r.estado, 'erro');
});
test('salvar com o campo vazio mantém a chave que já estava', async (t) => {
  const { banco, cofre } = novo(t); const c = criarConexoes(banco, cofre, { buscar: responde(200, []) });
  await assert.rejects(c.salvar('mercadopago', { publica: 'APP_USR-publica-123456' }), /Access Token/);
  await c.salvar('mercadopago', { publica: 'APP_USR-publica-123456', chave: 'APP_USR-secreta-123456' }); await c.salvar('mercadopago', { publica: 'APP_USR-publica-999999' });
  assert.deepEqual(c.ligadas('pagamento')[0].segredos, { publica: 'APP_USR-publica-999999', chave: 'APP_USR-secreta-123456' });
});
test('tarefa não repete, tenta de novo depois, desiste e pode recomeçar', async (t) => {
  const { banco } = novo(t); let hora = 1e12; let vezes = 0; let quebra = true; const f = criarTarefas(banco, { agora: () => hora });
  f.ensinar('x', async (d, { id }) => { vezes += 1; assert.equal(d.a, 1); assert.ok(id); if (quebra) throw new Error('caiu'); });
  assert.ok(f.por('x', { a: 1 }, { unica: 'k' })); assert.equal(f.por('x', { a: 1 }, { unica: 'k' }), null);
  await Promise.all([f.rodar(), f.rodar()]); assert.equal(vezes, 1); await f.rodar(); assert.equal(vezes, 1);
  for (let i = 0; i < 10; i += 1) { hora += 864e5; await f.rodar(); } assert.equal(vezes, 8); assert.equal(f.problemas()[0].erro, 'caiu');
  quebra = false; assert.equal(f.deNovo(f.problemas()[0].id), true); await f.rodar(); assert.equal(f.problemas().length, 0); assert.equal(vezes, 9);
});
test('tarefa interrompida volta, e a que não tem conserto para na hora', async (t) => {
  const { banco } = novo(t); const a = criarTarefas(banco); a.por('y', {}); banco.faz("UPDATE tarefas SET estado = 'fazendo'");
  const b = criarTarefas(banco); let n = 0; b.ensinar('y', async () => { n += 1; throw Object.assign(new Error('recusado'), { definitivo: true }); }); await b.rodar(); assert.equal(n, 1); assert.equal(b.problemas().length, 1);
  assert.throws(() => banco.junto(() => { b.por('y', {}, { unica: 'z' }); throw new Error('pedido falhou'); })); assert.ok(b.por('y', {}, { unica: 'z' }));
});
