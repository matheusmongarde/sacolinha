import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { criarApp } from '../server/app.mjs';
import { abrirBanco } from '../server/banco.mjs';
import resend from '../server/conexoes/resend.mjs';

/** Um Resend em miniatura, com as respostas do de verdade. */
const R = { dominios: [], soEnvia: false, cota: false, cartas: [], pedidos: [] };
const json = (c, s = 200) => new Response(JSON.stringify(c), { status: s });
const buscar = async (url, o = {}) => {
  const u = new URL(url); assert.equal(u.origin, 'https://api.resend.com'); const h = new Headers(o.headers); R.pedidos.push(h); if (!h.get('user-agent')) return json({ statusCode: 403, message: 'error code: 1010' }, 403);
  if (h.get('authorization') !== 'Bearer re_certa12345') return json({ statusCode: 400, name: 'validation_error', message: 'API key is invalid' }, 400);
  if (u.pathname === '/domains') return R.soEnvia ? json({ statusCode: 401, name: 'restricted_api_key', message: 'This API key is restricted to only send emails' }, 401) : json({ object: 'list', data: R.dominios });
  const c = JSON.parse(o.body); if (R.cota) return json({ statusCode: 429, name: 'daily_quota_exceeded', message: 'You have reached your daily email sending quota.' }, 429);
  const k = h.get('idempotency-key'); const ja = R.cartas.find((x) => k && x.k === k); if (ja) return JSON.stringify(ja.c) === JSON.stringify(c) ? json({ id: 'e1' }) : json({ statusCode: 409, name: 'invalid_idempotent_request', message: 'Same key, different body.' }, 409);
  R.cartas.push({ k, c }); return json({ id: 'e1' });
};
let pasta; let banco; let app; let srv; let base; let cookie = '';
const vai = async (m, u, c) => { const r = await fetch(base + u, { method: m, headers: { 'x-loja': '1', cookie, 'content-type': 'application/json' }, body: c && JSON.stringify(c) }); return { r, s: r.status, j: await r.json().catch(() => null) }; };
const ligar = (d = {}) => vai('PUT', '/api/painel/conexoes/resend', { chave: 're_certa12345', remetente: 'oi@loja.com', ...d }); const tudo = async () => (await vai('GET', '/api/painel/tudo')).j;
before(async () => {
  pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'resend-')); banco = abrirBanco(pasta); app = criarApp(banco, { buscar, postar: () => ({ verify: async () => true, sendMail: async () => ({}), close() {} }) }); await new Promise((ok) => { srv = app.listen(0, '127.0.0.1', ok); }); base = `http://127.0.0.1:${srv.address().port}`;
  const r = await vai('POST', '/api/comecar', { nome: 'Dona', email: 'dona@loja.com', senha: 'senha-grande', loja: 'Passo', tipo: 'calcados', exemplos: true, codigo: app.locals.codigo }); [cookie] = r.r.headers.get('set-cookie').split(';');
});
after(() => { srv.close(); banco.fechar(); fs.rmSync(pasta, { recursive: true, force: true }); });

test('Resend: a recusa diz o que falta fazer lá', async () => {
  assert.equal((await tudo()).carteiro, false); assert.match((await ligar({ chave: 'sk_outra' })).j.erro, /re_/); assert.ok((await ligar({ chave: 're_errada12345' })).s >= 400);
  assert.match((await ligar()).j.erro, /loja\.com não está/); R.dominios = [{ name: 'loja.com', status: 'pending' }]; assert.match((await ligar()).j.erro, /não foi confirmado/); assert.equal((await tudo()).carteiro, false);
});
test('Resend: domínio confirmado liga a loja; chave que só envia passa com recado; endereço de teste fica como teste', async () => {
  R.dominios = [{ name: 'Loja.com', status: 'verified' }]; const r = await ligar(); assert.equal(r.s, 200, JSON.stringify(r.j)); assert.equal(r.j.estado, 'ok'); assert.equal((await tudo()).carteiro, true); assert.ok(!JSON.stringify(r.j).includes('re_certa12345'), 'a chave não volta');
  assert.equal((await ligar({ remetente: 'onboarding@resend.dev' })).j.estado, 'teste'); R.soEnvia = true; const s = await ligar(); assert.equal(s.s, 200); assert.match(JSON.stringify(s.j), /só envia/); R.soEnvia = false; assert.equal(R.cartas.length, 0, 'testar não manda nada');
});
test('Resend: manda uma vez só, com resposta para a loja e nome sem quebrar o remetente', async () => {
  const s = { chave: 're_certa12345', remetente: 'oi@loja.com' }; const m = { para: 'a@t.com', id: 'aviso-1', assunto: 'Oi', html: '<p>a</p>', texto: 'a', loja: 'Passo <x>\r\nBcc: z', responder: 'dona@loja.com' };
  await resend.mandar(s, m, { buscar }); await resend.mandar(s, m, { buscar }); await resend.mandar(s, { ...m, html: 'b' }, { buscar }); assert.equal(R.cartas.length, 1); const { c } = R.cartas[0]; assert.deepEqual(c.to, ['a@t.com']); assert.equal(c.reply_to, 'dona@loja.com'); assert.match(c.from, /^[^<>\r\n]+ <oi@loja\.com>$/);
  R.cota = true; await assert.rejects(resend.mandar(s, { ...m, id: 'aviso-2' }, { buscar }), (e) => /limite de e-mails/.test(e.message) && !e.definitivo); R.cota = false;
});
test('Resend: o pedido avisa o cliente por ele, e só um e-mail manda por vez', async () => {
  R.cartas.length = 0; await vai('PUT', '/api/painel/ajustes/pagamento', { pagamento: { entrega: true } }); const v = (await vai('POST', '/api/painel/produtos', { nome: 'Camisa', descricao: '', categoria: 'Blusas', preco: 5000, precoDe: null, opcoes: [], fotos: [], variantes: [{ valores: [], estoque: 5, preco: null }] })).j.variantes[0].id;
  const p = await vai('POST', '/api/pedidos', { repeticao: crypto.randomUUID(), nome: 'Ana Lima', telefone: '(11) 98888-7777', email: 'ana@teste.com', entrega: 'retirada', pagamento: 'entrega', itens: [{ variante: v, quantidade: 1 }], totalVisto: 5000 }); assert.ok(p.s < 300, JSON.stringify(p.j)); for (let i = 0; i < 4; i += 1) await app.locals.tarefas.rodar();
  assert.equal(R.cartas.filter((x) => x.c.to[0] === 'ana@teste.com').length, 1);
  const e = await vai('PUT', '/api/painel/conexoes/email', { endereco: 'oi@loja.com', senha: 'abcabcabc', servidor: 'smtp.loja.com', porta: '465' }); assert.equal(e.s, 200, JSON.stringify(e.j)); const l = async () => Object.fromEntries((await vai('GET', '/api/painel/conexoes')).j.conexoes.map((x) => [x.id, x.ligada])); let q = await l(); assert.deepEqual([q.email, q.resend], [true, false]);
  await vai('POST', '/api/painel/conexoes/resend/ligar', { ligada: true }); q = await l(); assert.deepEqual([q.email, q.resend], [false, true]);
});
