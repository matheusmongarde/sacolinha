import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { DIA, precoClube, somaMeses } from '../compartilhado/clube.mjs';
import { criarApp } from '../server/app.mjs';
import { abrirBanco } from '../server/banco.mjs';
import { correioFalso } from './correio-falso.mjs';
import { servicosFalsos } from './servicos-falsos.mjs';

const CASA = { cep: '01310-100', rua: 'Paulista', numero: '1', bairro: 'Bela Vista', cidade: 'São Paulo', uf: 'sp' }; const CARTAO = 'cartao-bom-0123456789'; const ANA = 'ana@teste.com';
const CLUBE = { liga: true, nome: 'Turma', frase: '', preco: 1990, quem: null, desconto: 10, comCupom: true, frete: { liga: true, minimo: 0, teto: null, vale: 'barata' } };
async function loja(t, { stripe = false, pagamento = true, clube = {} } = {}) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'clube-')); const banco = abrirBanco(pasta); const correio = await correioFalso(); const fora = servicosFalsos(); let pulo = 0; const agora = () => Date.now() + pulo; fora.agora = agora; let some = null;
  const buscar = async (u, o) => { const r = await fora.buscar(u, o); if (some?.(String(u), o)) { some = null; throw new TypeError('fetch failed'); } return r; };
  const app = criarApp(banco, { buscar, agora }); const srv = await new Promise((ok) => { const s = app.listen(0, '127.0.0.1', () => ok(s)); }); const base = `http://127.0.0.1:${srv.address().port}`; t.after(() => { srv.close(); correio.fechar(); banco.fechar(); fs.rmSync(pasta, { recursive: true, force: true }); }); let ip = 1;
  let bilhete = ''; // o navegador guarda qual código ele pediu
  const vai = async (m, url, corpo, cookie = '') => { const r = await fetch(base + url, { method: m, headers: { 'x-loja': '1', cookie: [cookie, bilhete].filter(Boolean).join('; '), 'x-forwarded-for': `10.2.0.${ip++ % 250}`, 'content-type': 'application/json' }, body: corpo === undefined ? undefined : JSON.stringify(corpo) }); const b = r.headers.getSetCookie().find((x) => x.startsWith('loja_codigo=')); if (b) bilhete = b.split(';')[0]; return { s: r.status, j: await r.json().catch(() => null), cookie: r.headers.get('set-cookie')?.split(';')[0] }; };
  const dono = (await vai('POST', '/api/comecar', { nome: 'Dona', email: 'dona@loja.com', senha: 'senha-grande', loja: 'Passo', tipo: 'calcados', codigo: app.locals.codigo })).cookie; const painel = (m, u, c) => vai(m, `/api/painel${u}`, c, dono); await painel('GET', '/tudo');
  assert.equal((await painel('PUT', '/conexoes/email', { endereco: 'loja@passo.com', senha: 'certa', servidor: '127.0.0.1', porta: correio.porta })).s, 200);
  if (pagamento) assert.equal((await (stripe ? painel('PUT', '/conexoes/stripe', { chave: 'sk_live_0123456789abcdef' }) : painel('PUT', '/conexoes/mercadopago', { publica: 'APP_USR-publica-123456', chave: 'APP_USR-secreta-123456' }))).s, 200);
  await painel('PUT', '/ajustes/pagamento', { pagamento: { entrega: true } }); await painel('PUT', '/ajustes/entregas', { entregas: [{ id: 'casa', nome: 'Em casa', preco: 1500, endereco: true, gratisAcima: null }] });
  assert.equal((await painel('PUT', '/ajustes/clube', { clube: { ...CLUBE, ...clube } })).s, 200);
  const produto = async (x = {}) => (await painel('POST', '/produtos', { nome: 'Tênis', preco: 10000, fotos: [], opcoes: [], variantes: [{ valores: [], estoque: 9 }], ...x })).j; const p = await produto();
  const compra = (cookie = '', extra = {}) => vai('POST', '/api/pedidos', { repeticao: crypto.randomUUID(), nome: 'Ana Lima', telefone: '11988887777', email: ANA, documento: '529.982.247-25', entrega: 'casa', endereco: CASA, pagamento: 'entrega', itens: [{ variante: p.variantes[0].id, quantidade: 1 }], ...extra }, cookie);
  const manda = async () => { banco.faz("UPDATE tarefas SET quando = 0 WHERE estado = 'espera'"); await app.locals.tarefas.rodar(); };
  const entra = async (e = ANA) => { await vai('POST', '/api/conta/codigo', { email: e }); return (await vai('POST', '/api/conta/entrar', { email: e, codigo: correio.cartas.at(-1).assunto.slice(0, 6) })).cookie; };
  const l = { banco, correio, fora, app, vai, painel, dono, produto, p, compra, manda, entra, agora, anda: (d) => { pulo += d * DIA; }, perde: (f) => { some = f; }, vigia: () => app.locals.clube.vigiar(), ela: () => banco.um('SELECT * FROM assinaturas ORDER BY id DESC LIMIT 1'), para: (e) => correio.cartas.filter((c) => c.para === e).map((c) => c.assunto),
    clube: async (c) => (await vai('GET', '/api/clube', undefined, c)).j.clube, assina: (c, d = {}) => vai('POST', '/api/clube', stripe ? d : { cartao: CARTAO, ...d }, c), faz: (c, oque, d = {}) => vai('POST', `/api/clube/${oque}`, d, c),
    /** Chega o dia da cobrança e a loja fica sabendo. */ mes: async (ok = true) => { fora.mes([...fora.clubes.keys()].at(-1), ok); banco.faz('UPDATE assinaturas SET conferido_em = 0'); await l.vigia(); } };
  l.paga = async (c, total, extra = {}) => { const r = await compra(c, { totalVisto: total, ...extra }); assert.equal(r.s, 201, JSON.stringify(r.j)); assert.equal(r.j.total, total); return r; };
  l.entrou = async () => { const c = await entra(); assert.equal((await l.assina(c)).s, 200); await l.mes(); return c; }; return l;
}

test('contas: mês que vem no mesmo dia, desconto do clube e o do produto', () => {
  assert.equal(new Date(somaMeses(Date.UTC(2027, 0, 31, 12))).toISOString().slice(0, 10), '2027-02-28'); assert.equal(new Date(somaMeses(Date.UTC(2026, 11, 15, 12), 2)).toISOString().slice(0, 10), '2027-02-15');
  assert.equal(new Date(somaMeses(Date.UTC(2026, 11, 30, 1))).toISOString().slice(0, 13), '2027-01-30T01'); assert.equal(new Date(somaMeses(Date.UTC(2027, 0, 30, 1))).toISOString().slice(0, 13), '2027-03-01T01');
  assert.equal(precoClube(10000, 10), 9000); assert.equal(precoClube(10000, 10, 25), 7500); assert.equal(precoClube(10000, 10, 0), 10000); assert.equal(precoClube(1, 90), 1);
});

test('assina com cartão: só vira do clube quando a mensalidade cai, e aí paga menos e não paga frete', async (t) => {
  const l = await loja(t); assert.equal((await l.assina('')).s, 401); const c = await l.entra(); const r = await l.assina(c); assert.equal(r.s, 200); assert.equal(r.j.clube.estado, 'confirmando'); assert.equal(r.j.clube.vale, false); await l.paga(c, 11500);
  assert.ok(!l.ela().dados.includes(CARTAO)); await l.mes(); const k = await l.clube(c); assert.equal(k.estado, 'ativa'); assert.equal(k.vale, true); assert.equal(k.cobrancas.length, 1); assert.equal(k.cobrancas[0].valor, 1990);
  await l.paga('', 11500); const p = (await l.compra(c, { totalVisto: 9000 })).j; assert.equal(p.total, 9000); assert.equal(p.itens[0].preco, 9000); assert.equal(p.frete, 0); assert.equal(p.clube.poupou, 2500);
  assert.equal((await l.assina(c)).s, 409); assert.equal(l.fora.clubes.size, 1); await l.manda(); assert.ok(l.para(ANA).includes('Turma: você está dentro')); assert.ok(l.para('dona@loja.com').some((x) => /entrou no clube/.test(x)));
  const n = (await l.painel('GET', '/tudo')).j.clube; assert.equal(n.socios, 1); assert.equal(n.porMes, 1990); assert.equal(n.entrou, 1990); assert.equal(n.pessoas[0].email, ANA);
});

test('a resposta se perdeu ao assinar: a loja procura e não cobra duas vezes', async (t) => {
  const l = await loja(t); const c = await l.entra(); l.perde((u, o) => /\/preapproval$/.test(u) && o.method === 'POST'); const r = await l.assina(c); assert.equal(r.s, 200); assert.equal(r.j.clube.estado, 'abrindo'); assert.equal((await l.assina(c)).s, 409);
  l.anda(1); await l.vigia(); assert.equal(l.fora.clubes.size, 1); assert.equal(l.ela().externo, [...l.fora.clubes.keys()][0]); await l.mes(); assert.equal((await l.clube(c)).estado, 'ativa');
});

test('cartão que não passa: a pessoa lê o motivo e tenta com outro', async (t) => {
  const l = await loja(t); const c = await l.entra(); const r = await l.assina(c, { cartao: 'cartao-ruim-0123456789' }); assert.equal(r.s, 409); assert.match(r.j.erro, /cartão/); assert.equal(await l.clube(c), null); assert.equal((await l.assina(c)).s, 200);
});

test('pular um mês: usa até o fim do que pagou, não cobra, e volta sozinho', async (t) => {
  const l = await loja(t); const c = await l.entrou(); assert.equal((await l.faz(c, 'pular', { meses: 5 })).s, 400); const r = await l.faz(c, 'pular', { meses: 1 }); assert.equal(r.s, 200); assert.equal(r.j.clube.estado, 'pausada'); assert.equal(r.j.clube.vale, true); assert.equal([...l.fora.clubes.values()][0].status, 'paused');
  l.anda(31.5); await l.vigia(); await l.paga(c, 11500); const id = l.ela(); assert.ok(['pausada', 'ativa'].includes(id.estado)); l.anda(2); await l.vigia(); assert.equal(l.ela().estado, 'ativa'); assert.equal([...l.fora.clubes.values()][0].status, 'authorized'); assert.equal([...l.fora.clubes.values()][0].meses.length, 1);
  assert.equal((await l.clube(c)).vale, false); l.anda((JSON.parse(l.ela().dados).cobraEm - l.agora()) / DIA - 2); await l.vigia(); await l.manda(); assert.ok(l.para(ANA).some((x) => /^Turma: volta dia/.test(x)), JSON.stringify(l.para(ANA))); l.anda(4); await l.mes(); assert.equal((await l.clube(c)).vale, true);
});

test('cobrança falhou: avisa, aceita cartão novo e volta quando paga', async (t) => {
  const l = await loja(t); const c = await l.entrou(); l.anda(31); await l.mes(false); let k = await l.clube(c); assert.equal(k.estado, 'atrasada'); assert.match(k.recado, /limite/); assert.equal(k.vale, true); l.anda(4); assert.equal((await l.clube(c)).vale, false); await l.manda(); assert.ok(l.para(ANA).includes('A mensalidade não passou'));
  assert.equal((await l.faz(c, 'cartao', {})).s, 400); assert.equal((await l.faz(c, 'cartao', { cartao: 'cartao-novo-0123456789' })).s, 200); assert.equal([...l.fora.clubes.values()][0].cartao, 'cartao-novo-0123456789'); await l.mes(); k = await l.clube(c); assert.equal(k.estado, 'ativa'); assert.equal(k.vale, true);
});

test('cancelar: vale até o fim do pago, e quem volta antes soma os dias', async (t) => {
  const l = await loja(t); const c = await l.entrou(); l.anda(10); const r = await l.faz(c, 'cancelar'); assert.equal(r.s, 200); assert.equal(r.j.clube.estado, 'cancelada'); assert.equal(r.j.clube.vale, true); assert.equal(r.j.clube.desfaz, false); await l.paga(c, 9000);
  const antes = l.ela().valido_ate; assert.equal((await l.assina(c)).s, 200); await l.mes(); assert.ok(Math.abs(l.ela().valido_ate - (somaMeses(l.agora()) + antes - l.agora())) < 2000); await l.manda(); assert.ok(l.para(ANA).includes('Assinatura cancelada'));
});

test('arrependeu nos 7 dias: cancela, devolve a mensalidade e o clube acaba na hora', async (t) => {
  const l = await loja(t); const c = await l.entrou(); assert.equal((await l.clube(c)).arrepende, true); const r = await l.faz(c, 'cancelar', { devolver: true }); assert.equal(r.s, 200); await l.manda(); await l.paga(c, 11500); const x = l.banco.um('SELECT * FROM assinatura_cobrancas'); assert.equal(x.estado, 'devolvida');
  await l.mes(); assert.equal(l.banco.um('SELECT estado FROM assinatura_cobrancas').estado, 'devolvida'); assert.equal([...l.fora.pagos.values()].filter((p) => p.transaction_amount_refunded || p.status === 'refunded').length, 1);
  const m = await loja(t); const d = await m.entrou(); m.anda(8); assert.equal((await m.clube(d)).arrepende, false); await m.faz(d, 'cancelar', { devolver: true }); assert.equal(m.banco.um('SELECT estado FROM assinatura_cobrancas').estado, 'paga');
});

test('Stripe: página dela, sem Pix quando a conta não tem, pular, cancelar, desfazer, trocar cartão e devolver', async (t) => {
  const l = await loja(t, { stripe: true }); l.fora.semPix = true; l.fora.semPortal = true; const c = await l.entra(); const r = await l.assina(c); assert.equal(r.s, 200); assert.match(r.j.clube.url, /checkout\.stripe/); assert.equal((await l.assina(c)).j.clube.url, r.j.clube.url); const id = l.fora.assinou(l.ela().sessao); const s = l.fora.clubes.get(id);
  l.banco.faz('UPDATE assinaturas SET conferido_em = 0'); await l.vigia(); let k = await l.clube(c); assert.equal(k.estado, 'ativa'); assert.equal(k.vale, true); await l.faz(c, 'pular', { meses: 2 }); assert.equal(s.pause_collection.behavior, 'void'); assert.equal((await l.faz(c, 'voltar')).j.clube.estado, 'ativa'); assert.equal(s.pause_collection, null);
  k = (await l.faz(c, 'cancelar')).j.clube; assert.equal(k.desfaz, true); assert.equal(s.cancel_at_period_end, true); assert.equal((await l.faz(c, 'desfazer')).j.clube.estado, 'ativa'); assert.equal(s.cancel_at_period_end, false);
  assert.match((await l.faz(c, 'cartao')).j.url, /billing\.stripe/); l.anda(0.01); await l.clube(c); assert.equal(s.default_payment_method, 'pm_novo'); const x = l.banco.um('SELECT * FROM assinatura_cobrancas'); assert.equal((await l.painel('POST', `/clube/cobrancas/${x.id}/devolver`)).s, 200); assert.equal((await l.painel('POST', `/clube/cobrancas/${x.id}/devolver`)).s, 409); assert.deepEqual(l.fora.devolvidos, [`pi_${x.externo}`]);
});

test('o clube compra antes: o servidor recusa quem não é, e o preço do produto vale por cima', async (t) => {
  const l = await loja(t); const c = await l.entrou(); const p = await l.produto({ nome: 'Edição', clube: 20, clubeAte: Date.now() + 2 * DIA }); const it = { itens: [{ variante: p.variantes[0].id, quantidade: 1 }] }; const r = await l.compra('', it); assert.equal(r.s, 409); assert.match(r.j.erro, /clube/); await l.paga(c, 8000, it);
  await l.manda(); assert.ok(l.para(ANA).includes('Edição abriu antes para você')); const v = (await l.vai('GET', '/api/loja')).j.produtos.find((x) => x.id === p.id); assert.ok(v.clubeAte);
  await l.painel('PUT', '/ajustes/clube', { clube: { ...CLUBE, liga: false } }); await l.paga('', 11500, it);
});

test('cupom com o preço do clube segue a escolha do dono; frete grátis respeita o mínimo do clube', async (t) => {
  const l = await loja(t, { clube: { comCupom: false, frete: { liga: true, minimo: 20000, teto: null, vale: 'barata' } } }); const c = await l.entrou(); const q = await l.painel('POST', '/cupons', { codigo: 'DEZ', tipo: 'percentual', valor: 10, minimo: 0, limite: null, ate: null }); assert.ok(q.s < 300, JSON.stringify(q.j)); assert.equal((await l.vai('POST', '/api/cupom', { codigo: 'DEZ', subtotal: 9000 }, c)).s, 409); assert.equal((await l.compra(c, { cupom: 'DEZ' })).s, 409);
  await l.paga(c, 10500); await l.paga(c, 27000, { itens: [{ variante: l.p.variantes[0].id, quantidade: 3 }] });
});

test('enquanto cobra, a conta não some e o serviço não desconecta', async (t) => {
  const l = await loja(t); const c = await l.entrou(); assert.equal((await l.vai('DELETE', '/api/conta', undefined, c)).s, 409); assert.equal((await l.painel('DELETE', '/conexoes/mercadopago')).s, 409);
  await l.faz(c, 'cancelar'); const r = await l.vai('DELETE', '/api/conta', undefined, c); assert.ok(r.s < 300, JSON.stringify(r)); assert.equal(l.ela().email, ''); await l.manda();
});

test('demonstração: só o dono entra, e o mês passa quando ele aperta', async (t) => {
  const l = await loja(t, { pagamento: false }); assert.equal((await l.vai('GET', '/api/loja')).j.loja.clube, null); const c = await l.entra(); assert.equal((await l.assina(c)).s, 409); const os = `${c}; ${l.dono}`; assert.equal((await l.vai('GET', '/api/loja', undefined, os)).j.loja.clube.conexao, 'demonstracao');
  const r = await l.vai('POST', '/api/clube', {}, os); assert.equal(r.j.clube.estado, 'aberta'); const id = r.j.clube.id; await l.painel('POST', `/clube/${id}/demonstracao`, { oque: 'pagar' }); assert.equal((await l.clube(os)).estado, 'ativa'); assert.equal(await l.clube(c), null); await l.paga(c, 11500);
  await l.paga(os, 9000); await l.painel('POST', `/clube/${id}/demonstracao`, { oque: 'recusar' }); assert.equal((await l.clube(os)).estado, 'atrasada'); await l.painel('POST', `/clube/${id}/demonstracao`, { oque: 'pagar' }); assert.equal((await l.clube(os)).estado, 'ativa'); assert.equal((await l.painel('GET', '/tudo')).j.clube.socios, 0);
});

test('ajustes: recusa clube sem benefício, mantém o preço de quem já entrou e simula com as vendas', async (t) => {
  const l = await loja(t); assert.equal((await l.painel('PUT', '/ajustes/clube', { clube: { ...CLUBE, desconto: 0, frete: { liga: false } } })).s, 400); assert.equal((await l.painel('PUT', '/ajustes/clube', { clube: { ...CLUBE, preco: 10 } })).s, 400); assert.equal((await l.painel('PUT', '/ajustes/clube', { clube: { ...CLUBE, desconto: 120 } })).s, 400);
  const c = await l.entrou(); await l.painel('PUT', '/ajustes/clube', { clube: { ...CLUBE, preco: 2990 } }); assert.equal((await l.clube(c)).preco, 1990); assert.equal((await l.vai('GET', '/api/loja')).j.loja.clube.preco, 2990);
  const d = (await l.paga('', 31500, { email: 'bia@teste.com', itens: [{ variante: l.p.variantes[0].id, quantidade: 3 }] })).j; l.banco.faz('UPDATE pedidos SET pago_em = ? WHERE codigo = ?', Date.now(), d.codigo); const s = (await l.painel('POST', '/clube/simular', { ...CLUBE, preco: 1000 })).j; assert.deepEqual(s, { de: 1, ganham: 1, recebe: 1000, da: 1500 });
  assert.equal((await l.painel('POST', '/avisos/clubeAntes/previa', { recado: '' })).s, 200);
});
