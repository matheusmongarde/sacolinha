import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { criarApp } from '../server/app.mjs';
import { abrirBanco } from '../server/banco.mjs';
import { correioFalso } from './correio-falso.mjs';
import { servicosFalsos } from './servicos-falsos.mjs';

async function loja(t, email = true) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'senha-')); const banco = abrirBanco(pasta); const correio = await correioFalso(); const app = criarApp(banco, { buscar: servicosFalsos().buscar });
  const srv = await new Promise((ok) => { const s = app.listen(0, '127.0.0.1', () => ok(s)); }); const base = `http://127.0.0.1:${srv.address().port}/api`; t.after(() => { srv.close(); correio.fechar(); banco.fechar(); fs.rmSync(pasta, { recursive: true, force: true }); });
  let bilhete = ''; // o navegador guarda qual código ele pediu
  const vai = async (m, url, corpo, cookie = '') => { const r = await fetch(base + url, { method: m, headers: { 'x-loja': '1', cookie: [cookie, bilhete].filter(Boolean).join('; '), 'content-type': 'application/json' }, body: corpo && JSON.stringify(corpo) }); const b = r.headers.getSetCookie().find((x) => x.startsWith('loja_codigo=')); if (b) bilhete = b.split(';')[0]; return { s: r.status, j: await r.json().catch(() => null), cookie: r.headers.get('set-cookie')?.split(';')[0] }; };
  const dono = (await vai('POST', '/comecar', { nome: 'Dona', email: 'dona@loja.com', senha: 'senha-grande', loja: 'Passo', tipo: 'calcados', codigo: app.locals.codigo })).cookie;
  if (email) assert.equal((await vai('PUT', '/painel/conexoes/email', { endereco: 'loja@passo.com', senha: 'certa', servidor: '127.0.0.1', porta: correio.porta }, dono)).s, 200);
  const carta = async () => { for (let i = 0; i < 60 && !correio.cartas.length; i += 1) await new Promise((ok) => { setTimeout(ok, 25); }); return correio.cartas.at(-1); };
  return { banco, correio, vai, dono, carta };
}
test('esqueci a senha: o código chega, troca a senha, derruba quem estava dentro e vale uma vez', async (t) => {
  const l = await loja(t); assert.equal((await l.vai('GET', '/eu')).j.porEmail, true); assert.equal((await l.vai('POST', '/senha/codigo', { email: ' DONA@loja.com ' })).s, 200);
  const c = await l.carta(); assert.equal(c.para, 'dona@loja.com'); assert.match(c.assunto, /trocar a senha/); const codigo = c.assunto.slice(0, 6); const nova = (d) => l.vai('POST', '/senha/nova', { email: 'dona@loja.com', codigo, senha: 'outra-senha', ...d });
  assert.equal((await nova({ codigo: codigo === '000000' ? '111111' : '000000' })).s, 401); assert.equal((await nova({ senha: 'curta' })).s, 400); const r = await nova(); assert.equal(r.s, 200); assert.equal((await l.vai('GET', '/eu', undefined, r.cookie)).j.conta.email, 'dona@loja.com');
  assert.equal((await l.vai('GET', '/eu', undefined, l.dono)).j.conta, null); assert.equal((await nova({ senha: 'mais-uma-senha' })).s, 401); assert.equal((await l.vai('POST', '/entrar', { email: 'dona@loja.com', senha: 'senha-grande' })).s, 401); assert.equal((await l.vai('POST', '/entrar', { email: 'dona@loja.com', senha: 'outra-senha' })).s, 200);
});
test('a resposta não diz se o e-mail tem conta, e o código de quem compra não abre o painel', async (t) => {
  const l = await loja(t); const a = await l.vai('POST', '/senha/codigo', { email: 'ninguem@loja.com' }); assert.deepEqual([a.s, a.j], [200, { ok: true }]); await new Promise((ok) => { setTimeout(ok, 200); }); assert.equal(l.correio.cartas.length, 0);
  assert.equal((await l.vai('POST', '/senha/nova', { email: 'ninguem@loja.com', codigo: '123456', senha: 'outra-senha' })).s, 401);
  await l.vai('POST', '/conta/codigo', { email: 'dona@loja.com' }); const codigo = (await l.carta()).assunto.slice(0, 6); assert.equal((await l.vai('POST', '/senha/nova', { email: 'dona@loja.com', codigo, senha: 'outra-senha' })).s, 401); assert.equal((await l.vai('POST', '/conta/entrar', { email: 'dona@loja.com', codigo })).s, 200);
});
test('cinco erros matam o código, e sem e-mail conectado ninguém pede', async (t) => {
  const l = await loja(t); await l.vai('POST', '/senha/codigo', { email: 'dona@loja.com' }); const codigo = (await l.carta()).assunto.slice(0, 6); const errado = codigo === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i += 1) assert.equal((await l.vai('POST', '/senha/nova', { email: 'dona@loja.com', codigo: errado, senha: 'outra-senha' })).s, 401); assert.equal((await l.vai('POST', '/senha/nova', { email: 'dona@loja.com', codigo, senha: 'outra-senha' })).s, 401);
  const s = await loja(t, false); assert.equal((await s.vai('GET', '/eu')).j.porEmail, false); assert.equal((await s.vai('POST', '/senha/codigo', { email: 'dona@loja.com' })).s, 409);
});
