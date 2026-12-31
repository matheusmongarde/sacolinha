import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { precoDoSocio, precoNaCampanha } from '../compartilhado/campanha.mjs';
import { contaJunto } from '../compartilhado/junto.mjs';
import { diaEscrito, feriado, pascoa, promessa, quando } from '../compartilhado/prazo.mjs';
import { criarApp } from '../server/app.mjs';
import { abrirBanco } from '../server/banco.mjs';

const HORA = 36e5; const as = (d, h = '12:00') => Date.parse(`${d}T${h}:00-03:00`); const CASA = { cep: '01310-100', rua: 'Paulista', numero: '1', bairro: 'Bela Vista', cidade: 'São Paulo', uf: 'sp' };
const SEMANA = [0, 1, 2, 3, 4, 5, 6].map((dia) => ({ dia, aberto: dia > 0 && dia < 6, abre: '09:00', fecha: '18:00' })); const SABADO = SEMANA.map((h) => (h.dia === 6 ? { ...h, aberto: true, fecha: '13:00' } : h));

test('prazo: feriado, fim de semana, hora de corte e recesso', () => {
  assert.equal(pascoa(2026), '2026-04-05'); assert.equal(pascoa(2027), '2027-03-28'); assert.equal(pascoa(2038), '2038-04-25');
  for (const d of ['2027-02-08', '2027-02-09', '2027-03-26', '2027-05-27', '2026-12-25', '2027-01-01']) assert.ok(feriado(d), d); assert.ok(!feriado('2027-02-10'));
  const l = { horarios: SEMANA }; const env = { dias: 2, preparo: 1 };
  // Terça ao meio-dia: sai quarta, e o dia 1º não conta: chega na segunda.
  assert.deepEqual(promessa(l, env, as('2026-12-29')), { sai: '2026-12-30', chega: '2027-01-04', ate: '18:00' });
  assert.deepEqual(promessa(l, env, as('2026-12-29', '18:00')), { sai: '2026-12-31', chega: '2027-01-05', ate: null });
  assert.equal(promessa({ ...l, corte: '11:00' }, env, as('2026-12-29')).sai, '2026-12-31');
  assert.equal(promessa({ ...l, recesso: { de: '2026-12-28', ate: '2027-01-08' } }, env, as('2026-12-29')).sai, '2027-01-12');
  assert.deepEqual(promessa({ horarios: SABADO }, { dias: 0, propria: true }, as('2027-01-09', '10:00')), { sai: '2027-01-09', chega: '2027-01-09', ate: '13:00' });
  assert.equal(promessa({ horarios: SABADO }, { dias: 0, propria: true }, as('2027-01-09', '14:00')).chega, '2027-01-11');
  assert.equal(promessa({ horarios: SABADO }, { dias: 1, preparo: 0 }, as('2027-01-09', '10:00')).sai, '2027-01-11');
  assert.equal(promessa({ horarios: SEMANA.map((h) => ({ ...h, aberto: false })) }, env, as('2027-01-05')).chega, '2027-01-08');
  // Tarde da noite no Brasil já é o dia seguinte em Londres: vale o dia daqui.
  assert.equal(promessa({ ...l, corte: '23:30' }, { dias: 0, propria: true }, as('2027-01-05', '22:00')).chega, '2027-01-05');
  const t = as('2026-12-29'); assert.equal(diaEscrito('2026-12-30', t), 'amanhã'); assert.equal(quando('2027-01-04', true, t), 'Chega até segunda, 4 de janeiro'); assert.equal(quando('2026-12-29', false, t), 'Pronto para buscar hoje');
});

test('compre junto: cada unidade entra num conjunto só e ganha o maior desconto', () => {
  const j = [{ id: 1, nome: 'A', produtos: [1, 2], tipo: 'percentual', valor: 10 }, { id: 2, nome: 'B', produtos: [1, 3], tipo: 'valor', valor: 5000 }]; const i = (produto, preco, quantidade = 1) => ({ produto, preco, quantidade });
  assert.deepEqual(contaJunto([i(1, 10000), i(2, 5000)], j), { total: 1500, quais: [{ id: 1, nome: 'A', vezes: 1, valor: 1500 }] }); assert.equal(contaJunto([i(1, 10000, 3)], j).total, 0);
  assert.deepEqual(contaJunto([i(1, 10000, 2), i(2, 5000), i(3, 9000)], j).quais.map((x) => [x.id, x.vezes, x.valor]), [[2, 1, 5000], [1, 1, 1500]]);
  assert.equal(contaJunto([i(1, 10000), i(1, 20000), i(2, 5000)], j).total, 2500); assert.equal(contaJunto([i(1, 2000), i(3, 1000)], j).total, 0, 'desconto do tamanho do conjunto não sai de graça');
});

test('campanha: porcentagem, preço em reais e o clube', () => {
  const c = { desconto: 20, itens: [] }; assert.equal(precoNaCampanha(c, 1, 9990, 9990), 7992); const m = { desconto: 0, itens: [{ produto: 1, preco: 5000 }] }; assert.equal(precoNaCampanha(m, 1, 20000, 10000), 10000); assert.equal(precoNaCampanha(m, 2, 9000, 9000), 9000); assert.equal(precoNaCampanha({ desconto: 95, itens: [] }, 1, 1, 1), 1);
  const s = { antes: 10000, agora: 8000, doClube: 10 }; assert.equal(precoDoSocio(s), 8000); assert.equal(precoDoSocio({ ...s, agora: 9500 }), 9000); assert.equal(precoDoSocio({ ...s, soma: true }), 7200); assert.equal(precoDoSocio({ ...s, agora: 10000 }), 9000);
});

async function loja(t, comeco = as('2027-01-05', '10:00')) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'quatro-')); const banco = abrirBanco(pasta); let pulo = comeco - Date.now(); const agora = () => Date.now() + pulo; const app = criarApp(banco, { agora }); const srv = await new Promise((ok) => { const s = app.listen(0, '127.0.0.1', () => ok(s)); }); t.after(() => { srv.close(); banco.fechar(); fs.rmSync(pasta, { recursive: true, force: true }); }); let ip = 1;
  const vai = async (m, url, corpo, cookie = '') => { const r = await fetch(`http://127.0.0.1:${srv.address().port}${url}`, { method: m, headers: { 'x-loja': '1', cookie, 'x-forwarded-for': `10.3.0.${ip++ % 250}`, 'content-type': 'application/json' }, body: corpo === undefined ? undefined : JSON.stringify(corpo) }); return { s: r.status, j: await r.json().catch(() => null), cookie: r.headers.get('set-cookie')?.split(';')[0] }; };
  const dono = (await vai('POST', '/api/comecar', { nome: 'Dona', email: 'dona@loja.com', senha: 'senha-grande', loja: 'Passo', tipo: 'calcados', codigo: app.locals.codigo })).cookie; const painel = (m, u, c) => vai(m, `/api/painel${u}`, c, dono); const certo = async (...x) => { const r = await painel(...x); assert.ok(r.s < 300, JSON.stringify(r.j)); return r.j; }; await painel('GET', '/tudo');
  await certo('PUT', '/ajustes/pagamento', { pagamento: { entrega: true } }); await certo('PUT', '/ajustes/entregas', { entregas: [{ id: 'casa', nome: 'Em casa', preco: 1500, endereco: true, gratisAcima: null, dias: 1 }] });
  const produto = (x = {}) => certo('POST', '/produtos', { nome: 'Tênis', preco: 10000, fotos: [], opcoes: [], variantes: [{ valores: [], estoque: 20 }], ...x }); const p = await produto(); const m = await produto({ nome: 'Meia', preco: 2000 });
  const compra = (itens, extra = {}) => vai('POST', '/api/pedidos', { repeticao: crypto.randomUUID(), nome: 'Ana Lima', telefone: '11988887777', email: 'ana@teste.com', documento: '529.982.247-25', entrega: 'casa', endereco: CASA, pagamento: 'entrega', itens: itens.map(([x, quantidade = 1]) => ({ variante: x.variantes[0].id, quantidade })), ...extra });
  return { banco, vai, painel, certo, dono, p, m, produto, compra, agora, anda: (ms) => { pulo += ms; }, vitrine: async (c = '') => (await vai('GET', '/api/loja', undefined, c)).j };
}

test('pedido com conjunto: servidor dá o desconto, cupom conta sobre o que sobrou e o painel soma o uso', async (t) => {
  const l = await loja(t); const j = await l.certo('POST', '/juntos', { produtos: [l.p.id, l.m.id], tipo: 'percentual', valor: 10 }); assert.equal(j.nome, 'Tênis + Meia'); assert.equal((await l.vitrine()).loja.juntos.length, 1);
  const r = await l.compra([[l.p], [l.m, 3]], { totalVisto: 16000 - 1200 + 1500 }); assert.equal(r.s, 201, JSON.stringify(r.j)); assert.equal(r.j.junto, 1200); assert.equal(r.j.desconto, 1200); assert.equal(r.j.total, 16300);
  assert.equal((await l.compra([[l.p], [l.m]], { totalVisto: 13500 })).s, 409); await l.certo('POST', '/cupons', { codigo: 'DEZ', tipo: 'percentual', valor: 10, minimo: 0 }); const c = await l.compra([[l.p], [l.m]], { cupom: 'DEZ', totalVisto: 12000 - 2280 + 1500 }); assert.equal(c.s, 201, JSON.stringify(c.j)); assert.equal(c.j.desconto, 1200 + 1080); assert.equal(c.j.total, 12000 - 2280 + 1500);
  for (const x of l.banco.todos('SELECT id FROM pedidos')) l.banco.faz('UPDATE pedidos SET pago_em = 1 WHERE id = ?', x.id);
  const d = await l.certo('GET', '/tudo'); assert.equal(d.juntos[0].vezes, 2); assert.equal(d.juntos[0].deu, 2400); assert.equal(d.cupons.find((x) => x.codigo === 'DEZ').dado, 1080);
  for (const x of [{ produtos: [l.p.id], tipo: 'percentual', valor: 10 }, { produtos: [l.p.id, l.m.id], tipo: 'percentual', valor: 95 }, { produtos: [l.p.id, l.m.id], tipo: 'valor', valor: 12000 }]) assert.equal((await l.painel('POST', '/juntos', x)).s, 400);
  await l.certo('PUT', `/juntos/${j.id}`, { ...j, ativo: false }); assert.equal((await l.vitrine()).loja.juntos.length, 0); assert.equal((await l.compra([[l.p], [l.m]], { totalVisto: 13500 })).j.junto, 0);
});

test('campanha: começa e termina sozinha, quem fecha com o preço velho é avisado', async (t) => {
  const l = await loja(t); const ini = l.agora() + HORA; const cores = { fundo: '#111214', tinta: '#ffffff', botao: '#ffd400', ponto: '#ffd400', chao: 'escuro' };
  const c = await l.certo('POST', '/campanhas', { nome: 'Virada', comeca: ini, acaba: ini + 24 * HORA, desconto: 20, itens: [{ produto: l.p.id, preco: null }], escolhidos: true, cores, frete: true, freteMinimo: 5000 }); assert.equal(c.situacao, 'agendada');
  let v = await l.vitrine(); assert.equal(v.loja.campanha, null); assert.equal(v.loja.muda, ini); assert.equal(v.produtos.find((x) => x.id === l.p.id).preco, 10000);
  assert.equal((await l.vai('GET', `/api/loja?campanha=${c.id}`)).j.loja.campanha, null, 'quem não é o dono não vê antes'); assert.equal((await l.vai('GET', `/api/loja?campanha=${c.id}`, undefined, l.dono)).j.prova, true);
  l.anda(HORA + 1000); v = await l.vitrine(); const p = v.produtos.find((x) => x.id === l.p.id); assert.equal(p.preco, 8000); assert.equal(p.precoDe, 10000); assert.equal(v.produtos.find((x) => x.id === l.m.id).preco, 2000); assert.equal(v.loja.visual.fundo, '#111214'); assert.equal(v.loja.campanha.nome, 'Virada');
  assert.equal((await l.compra([[l.p]], { totalVisto: 11500 })).s, 409); const r = await l.compra([[l.p]], { totalVisto: 8000 }); assert.equal(r.s, 201, JSON.stringify(r.j)); assert.equal(r.j.frete, 0); assert.equal(r.j.itens[0].preco, 8000);
  await l.certo('POST', '/cupons', { codigo: 'DEZ', tipo: 'percentual', valor: 10, minimo: 0 }); assert.equal((await l.compra([[l.p]], { cupom: 'DEZ', totalVisto: 7200 })).s, 409); assert.equal((await l.compra([[l.m]], { cupom: 'DEZ', totalVisto: 3300 })).s, 201); assert.equal((await l.vai('POST', '/api/cupom', { codigo: 'DEZ', subtotal: 8000, campanha: true })).s, 409);
  l.banco.faz('UPDATE pedidos SET pago_em = 1'); const k = (await l.certo('GET', '/tudo')).campanhas[0]; assert.equal(k.situacao, 'valendo'); assert.equal(k.pedidos, 1); assert.equal(k.vendeu, 8000); assert.equal(k.deu, 2000);
  assert.equal((await l.certo('GET', '/tudo')).produtos.find((x) => x.id === l.p.id).preco, 10000, 'o painel mostra o preço de verdade'); assert.equal((await l.painel('POST', '/campanhas', { nome: 'Outra', comeca: ini, acaba: ini + HORA, desconto: 5 })).s, 409);
  l.anda(24 * HORA); v = await l.vitrine(); assert.equal(v.loja.campanha, null); assert.equal(v.loja.muda, null); assert.equal(v.produtos.find((x) => x.id === l.p.id).preco, 10000); assert.notEqual(v.loja.visual.botao, '#ffd400'); assert.equal((await l.compra([[l.p]], { totalVisto: 11500 })).s, 201);
});

test('dia da entrega: aparece na cotação, fica no pedido e o produto demorado segura tudo', async (t) => {
  const l = await loja(t); const demora = await l.produto({ nome: 'Sob medida', preparo: 5 });
  const f = await l.vai('POST', '/api/frete', { cep: '01310100', itens: [{ variante: l.p.variantes[0].id, quantidade: 1 }] }); assert.equal(f.s, 200, JSON.stringify(f.j)); assert.match(f.j.opcoes[0].chega, /^2027-01-0\d$/); assert.equal(f.j.opcoes[0].conta, undefined);
  const r = await l.compra([[l.p]], { totalVisto: 11500 }); assert.equal(r.j.chega, f.j.opcoes[0].chega); const d = await l.compra([[l.p], [demora]], { totalVisto: 21500 }); assert.ok(d.j.chega > r.j.chega); const p = (await l.certo('GET', '/tudo')).pedidos; assert.ok(p.every((x) => x.sai && x.chega)); assert.equal(r.j.sai, undefined, 'o cliente não vê o dia de sair');
  await l.certo('PUT', '/ajustes/entregas', { entregas: [{ id: 'casa', nome: 'Em casa', preco: 1500, endereco: true, gratisAcima: null, prazo: '2 a 5 dias' }] }); assert.equal((await l.compra([[l.p]], { totalVisto: 11500 })).j.chega, null);
});

test('privacidade: a loja escreve só o que está ligado e o texto do dono vale mais', async (t) => {
  const l = await loja(t); const a = (await l.vitrine()).loja.privacidade; assert.ok(a.length > 3); assert.ok(!JSON.stringify(a).includes('undefined')); const antes = JSON.stringify(a);
  assert.ok(!/mensalidade/i.test(antes)); const pol = l.banco.loja().politicas; await l.certo('PUT', '/ajustes/politicas', { ...l.banco.loja(), politicas: { ...pol, privacidade: 'O meu texto' } }); const v = (await l.vitrine()).loja; assert.equal(v.privacidade, null); assert.equal(v.politicas.privacidade, 'O meu texto');
});

test('datas de venda do ano: Páscoa, Mães, Black Friday e a ordem', async () => {
  const { blackFriday, pascoa, proximasDatas } = await import('../compartilhado/datas.mjs'); const br = (d) => new Date(d).toLocaleDateString('sv');
  assert.deepEqual([2024, 2025, 2026, 2027, 2038].map((a) => br(pascoa(a))), ['2024-03-31', '2025-04-20', '2026-04-05', '2027-03-28', '2038-04-25']); assert.equal(br(blackFriday(2026)), '2026-11-27'); assert.equal(br(blackFriday(2024)), '2024-11-29');
  const l = proximasDatas(new Date(2026, 11, 30, 10).getTime()); assert.deepEqual(l.map((x) => [x.nome, br(x.dia)]), [['Dia do Consumidor', '2027-03-15'], ['Páscoa', '2027-03-28'], ['Dia das Mães', '2027-05-09'], ['Dia dos Namorados', '2027-06-12'], ['Dia dos Pais', '2027-08-08']]); assert.equal(l[0].faltam, 75);
  const n = proximasDatas(new Date(2026, 11, 20).getTime())[0]; assert.equal(n.nome, 'Natal'); assert.equal(br(n.comeca), '2026-12-20');
});

test('cupom: só na primeira compra, uma vez por pessoa, e quanto vendeu', async (t) => {
  const l = await loja(t); const cup = (x) => l.certo('POST', '/cupons', { tipo: 'percentual', valor: 10, minimo: 0, ...x }); await cup({ codigo: 'NOVO', quem: 'primeira' }); await cup({ codigo: 'UMA', uma: true }); assert.equal((await l.painel('POST', '/cupons', { codigo: 'X12', tipo: 'percentual', valor: 10, quem: 'vip' })).s, 400);
  const c = (cupom, x = {}) => l.compra([[l.p]], { cupom, totalVisto: 10500, ...x }); const outra = { nome: 'Bia Reis', telefone: '11977776666', email: 'bia@teste.com', documento: '111.444.777-35' };
  assert.equal((await c('NOVO')).s, 201); assert.equal((await c('NOVO')).s, 409, 'já tem um pedido com ele a caminho'); l.banco.faz('UPDATE pedidos SET pago_em = ? WHERE id = 1', l.agora());
  const r = await c('NOVO'); assert.equal(r.s, 409); assert.match(r.j.erro, /primeira compra/); assert.equal((await c('NOVO', { ...outra, telefone: '11988887777' })).s, 409, 'mesmo telefone'); assert.equal((await c('NOVO', { ...outra, email: 'ANA@teste.com' })).s, 409, 'mesmo e-mail'); assert.equal((await c('NOVO', outra)).s, 201);
  assert.equal((await c('UMA')).s, 201); assert.match((await c('UMA')).j.erro, /já usou/); assert.equal((await c('UMA', outra)).s, 201);
  const x = (await l.certo('GET', '/tudo')).cupons.find((y) => y.codigo === 'NOVO'); assert.equal(x.usos, 2); assert.equal(x.vendeu, 10500); assert.equal(x.novos, 1); assert.equal(x.quem, 'primeira');
});

test('campanha compara a venda por dia com os dias de antes', async (t) => {
  const l = await loja(t); const h = l.agora(); const D = 864e5; await l.certo('POST', '/campanhas', { nome: 'Teste', comeca: h - 2 * D, acaba: h + D, desconto: 10, itens: [] }); const ver = async () => (await l.certo('GET', '/tudo')).campanhas[0].ritmo; assert.equal(await ver(), null);
  for (const [i, dias] of [[1, 1], [2, 3], [3, 1.5]]) { assert.equal((await l.compra([[l.m]], { totalVisto: 3300 })).s, 201); l.banco.faz('UPDATE pedidos SET pago_em = ? WHERE id = ?', h - dias * D, i); }
  assert.deepEqual(await ver(), { durante: 3300, antes: 1650 });
});

test('página da loja: ordem das partes, quem passa na abertura, logo e o link', async (t) => {
  const { naOrdem, ORDEM, daAbertura } = await import('../compartilhado/partes.mjs'); assert.deepEqual(naOrdem([]), ORDEM); assert.deepEqual(naOrdem(['vendidos', 'faixa', 'frase', 'vendidos']).slice(0, 3), ['vendidos', 'frase', 'categorias']); assert.equal(naOrdem(['vendidos']).length, ORDEM.length);
  const l = await loja(t); const f = [{ arquivo: 'exemplos/urso.webp' }]; const q = (id, vitrine) => ({ id, vitrine, fotos: f }); assert.deepEqual(daAbertura([q(1, true), q(2, false), q(3, true)], [3]).map((p) => p.id), [3, 1]); assert.deepEqual(daAbertura([q(1, false), { ...q(2, false), fotos: [] }]).map((p) => p.id), [1]);
  const g = (await l.vitrine()).loja.pagina; const salva = (x) => l.certo('PUT', '/ajustes/pagina', { pagina: { ...g, ...x } }); const marcados = () => l.banco.todos('SELECT id FROM produtos WHERE vitrine = 1 ORDER BY id').map((p) => p.id);
  await salva({ vitrine: [l.m.id, l.p.id], ordem: ['vendidos'], logo: 'exemplos/urso.webp', divulga: { titulo: 'Passo, tênis bons', texto: 'De verdade', foto: null } }); assert.deepEqual(marcados(), [l.p.id, l.m.id]); const v = (await l.vitrine()).loja.pagina; assert.equal(v.ordem[0], 'vendidos'); assert.equal(v.logo, 'exemplos/urso.webp'); assert.equal(v.divulga.titulo, 'Passo, tênis bons');
  l.banco.faz('UPDATE produtos SET vitrine = 0 WHERE id = ?', l.p.id); await salva({ ...v, frase: 'Outra' }); assert.deepEqual(marcados(), [l.m.id], 'salvar um texto não remarca produto'); await salva({ vitrine: [l.p.id] }); assert.deepEqual(marcados(), [l.p.id]);
  assert.equal((await l.painel('PUT', '/ajustes/pagina', { pagina: { ...g, logo: '../../loja.sqlite' } })).s, 400); assert.equal((await l.painel('PUT', '/ajustes/pagina', { pagina: { ...g, divulga: { foto: 'https://fora.com/x.png' } } })).s, 400);
});
