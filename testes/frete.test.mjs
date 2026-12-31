import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { atende, comRegras, ufDoCep } from '../compartilhado/frete.mjs';
import { criarApp } from '../server/app.mjs';
import { abrirBanco } from '../server/banco.mjs';
import { servicosFalsos } from './servicos-falsos.mjs';

const TOKEN = `eyJ0eXAiOiJKV1Qi.${'a'.repeat(60)}`; const RUA = { cep: '20040-002', rua: 'Rua B', numero: '9', complemento: '', bairro: 'Centro', cidade: 'Rio de Janeiro', uf: 'RJ' };
async function loja(t, { conecta = true, gratis = [], frete = {} } = {}) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'frete-')); const banco = abrirBanco(pasta); const f = servicosFalsos(); const app = criarApp(banco, { buscar: f.buscar }); let cookie = ''; let ip = 1;
  const srv = await new Promise((ok) => { const s = app.listen(0, '127.0.0.1', () => ok(s)); }); const base = `http://127.0.0.1:${srv.address().port}`; t.after(() => { srv.close(); banco.fechar(); fs.rmSync(pasta, { recursive: true, force: true }); });
  const vai = async (m, url, corpo, dono = true) => { const r = await fetch(`${base}/api${url}`, { method: m, headers: { 'x-loja': '1', cookie: dono ? cookie : '', 'x-forwarded-for': `10.0.0.${ip++ % 250}`, 'content-type': 'application/json' }, body: corpo === undefined ? undefined : JSON.stringify(corpo) }); const x = await r.text(); let j; try { j = JSON.parse(x); } catch { j = x; } return { s: r.status, j, r }; };
  cookie = (await vai('POST', '/comecar', { nome: 'Dona', email: 'd@l.com', senha: 'senha-grande', loja: 'Passo', tipo: 'calcados', codigo: app.locals.codigo })).r.headers.get('set-cookie').split(';')[0]; const certo = async (...a) => { const r = await vai(...a); assert.ok(r.s < 300, JSON.stringify(r.j)); return r.j; };
  await certo('PUT', '/painel/ajustes/contato', { contato: { whatsapp: '11988887777', email: 'oi@l.com', responsavel: 'Passo Ltda', documento: '11.222.333/0001-81' } });
  await certo('PUT', '/painel/ajustes/entregas', { entregas: [{ id: 'retirada', nome: 'Retirar', preco: 0, endereco: false, gratisAcima: null }, { id: 'moto', nome: 'Motoboy', preco: 1200, endereco: true, gratisAcima: null, ceps: '01 a 05' }] });
  const l = banco.loja(); await certo('PUT', '/painel/ajustes/frete', { frete: { ...l.frete, origem: { cep: '01001-000', rua: 'Praça da Sé', numero: '1', bairro: 'Sé', cidade: 'São Paulo', uf: 'SP' }, ...frete } }); await certo('PUT', '/painel/ajustes/pagamento', { pagamento: { quem: {}, entrega: true } });
  if (gratis.length) await certo('PUT', '/painel/ajustes/gratis', { gratis }); if (conecta) await certo('PUT', '/painel/conexoes/melhorenvio', { email: 'd@l.com', chave: TOKEN });
  const p = await certo('POST', '/painel/produtos', { nome: 'Tênis', preco: 10000, peso: 1000, fotos: [], opcoes: [], variantes: [{ valores: [], estoque: 50 }] }); const v = p.variantes[0].id; const itens = [{ variante: v, quantidade: 1 }];
  const cotar = (d = {}, dono = false) => vai('POST', '/frete', { cep: RUA.cep, itens, ...d }, dono).then((r) => r.j);
  const compra = (d = {}, dono = false) => vai('POST', '/pedidos', { repeticao: crypto.randomUUID(), nome: 'Ana Lima', telefone: '11988887777', email: 'ana@teste.com', documento: '529.982.247-25', entrega: 'frete-melhorenvio-1', endereco: RUA, pagamento: 'entrega', itens, totalVisto: 12200, ...d }, dono);
  const noPainel = async (n) => (await vai('GET', '/painel/tudo')).j.pedidos.find((x) => x.numero === n); const etiqueta = (n, d = {}) => vai('POST', `/painel/pedidos/${n}/etiqueta`, { servico: '1', visto: 2200, ...d });
  const preco = (r, id) => r.opcoes.find((o) => o.id === id)?.preco;
  return { banco, f, app, vai, cotar, compra, noPainel, etiqueta, preco, v, produto: p.id, certo };
}
const REGRA = { nome: 'Grátis', liga: true, minimo: 0, ufs: [], produtos: [], primeira: false, teto: null, vale: 'barata' };

test('CEP: estado certo, faixas e começos', () => {
  assert.equal(ufDoCep('01001-000'), 'SP'); assert.equal(ufDoCep('70040-010'), 'DF'); assert.equal(ufDoCep('73800-000'), 'GO'); assert.equal(ufDoCep('69301-000'), 'RR'); assert.equal(ufDoCep('123'), '');
  assert.ok(atende('', '01001000')); assert.ok(atende('040, 05', '04099-000')); assert.ok(!atende('040, 05', '06000-000')); assert.ok(atende('04500-04999', '04999-999')); assert.ok(atende('04500 a 04999', '04500-000')); assert.ok(!atende('04500-04999', '05000-000')); assert.ok(atende('01001-000', '01001000'));
});
test('regras de frete grátis: valor, região, produto, primeira compra e teto', () => {
  const o = [{ id: 'a', preco: 2000, endereco: true, gratisAcima: null }, { id: 'b', preco: 5000, endereco: true, gratisAcima: null }, { id: 'c', preco: 0, endereco: false, gratisAcima: null }]; const roda = (r, c = {}) => comRegras(o, { regras: [{ ...REGRA, ...r }], subtotal: 10000, cep: '01001000', produtos: [1], ...c }).map((x) => x.preco);
  assert.deepEqual(roda({}), [0, 5000, 0]); assert.deepEqual(roda({ vale: 'todas' }), [0, 0, 0]); assert.deepEqual(roda({ minimo: 10001 }), [2000, 5000, 0]); assert.deepEqual(roda({ ufs: ['RJ'] }), [2000, 5000, 0]); assert.deepEqual(roda({ ufs: ['SP'] }), [0, 5000, 0]);
  assert.deepEqual(roda({ produtos: [1] }), [0, 5000, 0]); assert.deepEqual(roda({ produtos: [1] }, { produtos: [1, 2] }), [2000, 5000, 0]); assert.deepEqual(roda({ primeira: true }), [2000, 5000, 0]); assert.deepEqual(roda({ primeira: true }, { primeira: true }), [0, 5000, 0]); assert.deepEqual(roda({ teto: 1500, vale: 'todas' }), [500, 3500, 0]); assert.deepEqual(roda({ liga: false }), [2000, 5000, 0]);
});
test('cota pelo CEP, esconde quem não atende e o motoboy de fora da área', async (t) => {
  const l = await loja(t); const r = await l.cotar(); assert.deepEqual(r.opcoes.map((o) => [o.id, o.preco]), [['retirada', 0], ['frete-melhorenvio-1', 2200], ['frete-melhorenvio-2', 3700]]); assert.equal(r.opcoes[1].prazo, 'até 7 dias úteis'); assert.equal(JSON.stringify(r).includes('servico'), false);
  assert.ok((await l.cotar({ cep: '01310-100' })).opcoes.some((o) => o.id === 'moto')); const antes = l.f.chamadas.length; await l.cotar(); assert.equal(l.f.chamadas.length, antes); const c = l.f.chamadas.find((x) => x.url.endsWith('/calculate') && x.corpo.includes('20040002') && x.corpo.includes('100')); assert.equal(JSON.parse(c.corpo).from.postal_code, '01001000');
  const pub = (await l.vai('GET', '/loja', undefined, false)).j.loja; assert.equal(pub.frete, undefined); assert.equal(pub.cotar, true); assert.equal(JSON.stringify(pub).includes('Praça da Sé'), false);
});
test('o preço do frete sai do servidor, não do navegador', async (t) => {
  const l = await loja(t); assert.equal((await l.compra({ totalVisto: 10000 })).s, 409); assert.equal((await l.compra({ entrega: 'frete-melhorenvio-99' })).s, 409); assert.equal((await l.compra({ entrega: 'moto', totalVisto: 11200 })).s, 400);
  const { s, j } = await l.compra(); assert.equal(s, 201); assert.equal(j.frete, 2200); assert.equal(j.servico, undefined); const p = await l.noPainel(j.numero); assert.equal(p.freteCheio, 2200); assert.equal(p.servico.id, '1');
});
test('frete grátis cobra zero, guarda o custo e o motivo; primeira compra só vale uma vez', async (t) => {
  const l = await loja(t, { gratis: [{ ...REGRA, nome: 'Boas-vindas', primeira: true }] }); const quem = { email: 'ana@teste.com', documento: '529.982.247-25' }; assert.equal((await l.cotar()).primeira, true); assert.equal(l.preco(await l.cotar(quem), 'frete-melhorenvio-1'), 0);
  const { j } = await l.compra({ totalVisto: 10000 }); assert.equal(j.frete, 0); const p = await l.noPainel(j.numero); assert.equal(p.freteCheio, 2200); assert.equal(p.freteRegra, 'Boas-vindas'); await l.certo('POST', `/painel/pedidos/${j.numero}/pago`, {});
  assert.equal(l.preco(await l.cotar(quem), 'frete-melhorenvio-1'), 2200); assert.equal(l.preco(await l.cotar({ ...quem, email: 'outra@teste.com' }), 'frete-melhorenvio-1'), 2200); assert.equal((await l.compra({ totalVisto: 10000 })).s, 409);
  assert.deepEqual((await l.certo('GET', '/painel/frete')).custo, [{ nome: 'Boas-vindas', pedidos: 1, custo: 2200 }]); assert.deepEqual(await l.certo('POST', '/painel/frete/simular', { ...REGRA, ufs: ['RJ'] }), { de: 1, pedidos: 1, custo: 2200 }); assert.equal((await l.certo('POST', '/painel/frete/simular', { ...REGRA, ufs: ['SP'] })).custo, 0);
});
test('cupom de frete grátis não paga o expresso das transportadoras', async (t) => {
  const l = await loja(t); await l.certo('POST', '/painel/cupons', { codigo: 'FRETE', tipo: 'frete' }); const a = await l.compra({ cupom: 'FRETE', totalVisto: 10000 }); assert.equal(a.j.frete, 0); assert.equal((await l.noPainel(a.j.numero)).freteRegra, 'Cupom FRETE'); const b = await l.compra({ cupom: 'FRETE', entrega: 'frete-melhorenvio-2', totalVisto: 13700 }); assert.equal(b.j.frete, 3700);
});
test('transportadora fora do ar: vale o preço de reserva, ou avisa', async (t) => {
  const l = await loja(t, { frete: { reserva: 2990 } }); l.f.freteFora = true; const r = await l.cotar(); assert.equal(l.preco(r, 'frete-reserva'), 2990); assert.equal(r.falhou, false); const { j } = await l.compra({ entrega: 'frete-reserva', totalVisto: 12990 }); assert.equal(j.frete, 2990);
  const m = await loja(t); m.f.freteFora = true; const q = await m.cotar(); assert.equal(q.falhou, true); assert.deepEqual(q.opcoes.map((o) => o.id), ['retirada']);
});
test('sem transportadora: demonstração só para o dono, e o pedido fica marcado como teste', async (t) => {
  const l = await loja(t, { conecta: false }); assert.equal((await l.cotar()).opcoes.length, 1); assert.equal((await l.vai('GET', '/loja', undefined, false)).j.loja.cotar, false); const r = await l.cotar({}, true); assert.equal(r.demonstracao, true); const o = r.opcoes.find((x) => x.id === 'frete-demonstracao-eco'); assert.equal((await l.compra({ entrega: o.id, totalVisto: 10000 + o.preco })).s, 409);
  const { j } = await l.compra({ entrega: o.id, totalVisto: 10000 + o.preco }, true); assert.equal(j.teste, true); const e = (await l.certo('GET', `/painel/pedidos/${j.numero}/etiqueta`)).opcoes[0]; assert.equal(e.escolhida, true); assert.equal((await l.etiqueta(j.numero, { servico: 'eco', visto: e.preco })).s, 200); assert.match((await l.certo('POST', '/painel/envios/imprimir', { pedidos: [j.numero] })).url, /papel/); await l.certo('POST', '/painel/envios/postar', { pedidos: [j.numero] });
  for (let i = 0; i < 12; i += 1) if ((await l.vai('POST', `/painel/pedidos/${j.numero}/simular`, {})).s !== 200) break; const k = (await l.vai('GET', `/pedidos/${j.codigo}`, undefined, false)).j; assert.ok(k.rastro.passos.length >= 5); assert.equal(k.rastro.destino.cidade, 'Rio de Janeiro'); assert.ok(k.rastro.passos.at(-1).ponto.x > 0); assert.equal(k.demo, false);
});
test('compra a etiqueta uma vez só, imprime e posta', async (t) => {
  const l = await loja(t); const { j } = await l.compra(); assert.equal((await l.etiqueta(j.numero, { visto: 2100 })).s, 409); const [a, b] = await Promise.all([l.etiqueta(j.numero), l.etiqueta(j.numero)]); assert.deepEqual([a.s, b.s].sort(), [200, 409]); assert.equal((await l.etiqueta(j.numero)).s, 409); assert.equal(l.f.saldo, 100000 - 2200); assert.equal(l.f.etiquetas.size, 1);
  const c = [...l.f.etiquetas.values()][0].corpo; assert.equal(c.from.company_document, '11222333000181'); assert.equal(c.from.document, undefined); assert.equal(c.to.document, '52998224725'); assert.equal(c.options.non_commercial, true); assert.equal(c.options.insurance_value, 100); assert.equal(c.products[0].name, 'Tênis');
  assert.match((await l.certo('POST', '/painel/envios/imprimir', { pedidos: [j.numero] })).url, /^https:\/\/melhorenvio/); const p = await l.noPainel(j.numero); assert.equal(p.envios[0].estado, 'pronta'); assert.equal(p.envios[0].preco, 2200); await l.certo('POST', '/painel/envios/postar', { pedidos: [j.numero] }); assert.equal((await l.noPainel(j.numero)).etapa, 'enviado');
});
test('a internet caiu depois de pagar a etiqueta: continua sem pagar de novo', async (t) => {
  const l = await loja(t); const { j } = await l.compra(); const real = l.f.buscar; let caiu = false; l.f.buscar = real;
  const app = l.app; const falso = async (u, o) => { const r = await real(u, o); if (u.endsWith('/checkout') && !caiu) { caiu = true; throw new Error('caiu'); } return r; };
  const { criarEnvios } = await import('../server/envios.mjs'); const { criarFretes } = await import('../server/fretes.mjs'); const fr = criarFretes(l.banco, app.locals.conexoes, { buscar: falso }); const e = criarEnvios(l.banco, app.locals.conexoes, fr, app.locals.tarefas, { buscar: falso });
  await assert.rejects(e.comprar(j.numero, { servico: '1', visto: 2200 }), /não respondeu/); assert.equal(e.doPedido(j.numero)[0].estado, 'carrinho'); await e.comprar(j.numero, { servico: '1', visto: 2200 }); assert.equal(e.doPedido(j.numero)[0].estado, 'pronta'); assert.equal(l.f.etiquetas.size, 1); assert.equal(l.f.saldo, 100000 - 2200);
});
test('sem CPF: a loja pede na compra, e o dono completa num pedido antigo', async (t) => {
  const l = await loja(t); assert.match((await l.compra({ documento: '' })).j.erro, /CPF/); const { j } = await l.compra(); l.banco.faz("UPDATE pedidos SET documento = ''"); assert.equal((await l.etiqueta(j.numero)).s, 409); assert.equal((await l.etiqueta(j.numero, { documento: '111' })).s, 400); assert.equal((await l.etiqueta(j.numero, { documento: '529.982.247-25' })).s, 200); assert.equal((await l.noPainel(j.numero)).documento, '52998224725');
});
test('sem saldo diz o motivo; cancelar o pedido devolve a etiqueta', async (t) => {
  const l = await loja(t); const { j } = await l.compra(); l.f.saldo = 0; const r = await l.etiqueta(j.numero); assert.equal(r.s, 502); assert.match(r.j.erro, /Saldo insuficiente/); l.f.saldo = 5000; assert.equal((await l.etiqueta(j.numero)).s, 200); assert.equal(l.f.saldo, 2800);
  await l.certo('POST', `/painel/pedidos/${j.numero}/cancelado`, {}); await l.app.locals.tarefas.rodar(); assert.equal(l.f.saldo, 5000); assert.deepEqual((await l.noPainel(j.numero)).envios, []);
});
test('o pedido anda sozinho pela transportadora, e o pacote que trava sobe com o motivo', async (t) => {
  const l = await loja(t); const { j } = await l.compra(); await l.etiqueta(j.numero); const e = [...l.f.etiquetas.values()][0]; const olha = () => l.app.locals.envios.acompanhar({ ja: true }); const ve = async () => (await l.vai('GET', `/pedidos/${j.codigo}`, undefined, false)).j; assert.equal((await ve()).rastro, null);
  Object.assign(e, { posted_at: '2026-12-29 12:00:00', tracking: 'AB123456789BR' }); await olha(); await olha(); let p = await ve(); assert.equal(p.etapa, 'enviado'); assert.equal(p.rastreio, 'AB123456789BR'); assert.ok(p.rastro.passos.some((x) => x.texto === 'Postado')); assert.equal(JSON.stringify(p.rastro).includes('Rua B'), false);
  await l.certo('POST', `/painel/pedidos/${j.numero}/problema`, { motivo: 'Endereço não encontrado' }); p = await l.noPainel(j.numero); assert.equal(p.envios[0].erro, 'Endereço não encontrado'); assert.equal((await l.certo('GET', '/painel/pedidos?filtro=problema')).total, 1); assert.equal((await ve()).rastro.fase, 'problema'); assert.equal(JSON.stringify(await ve()).includes('não encontrado'), false);
  await l.certo('POST', `/painel/pedidos/${j.numero}/problema`, { motivo: null }); assert.equal((await l.certo('GET', '/painel/pedidos?filtro=problema')).total, 0);
  // Pagamento na entrega: só o dono sabe se recebeu.
  e.delivered_at = '2026-12-30 12:00:00'; await olha(); assert.equal((await ve()).etapa, 'enviado'); await l.certo('POST', `/painel/pedidos/${j.numero}/entregue`, { recebeu: true }); assert.equal((await ve()).rastro.fase, 'entregue');
});
test('motoboy: o dono anota o caminho na mão e pode tirar', async (t) => {
  const l = await loja(t); const { j } = await l.compra({ entrega: 'moto', endereco: { ...RUA, cep: '01310-100', cidade: 'São Paulo', uf: 'SP' }, totalVisto: 11200 }); assert.equal(j.frete, 1200); await l.certo('POST', `/painel/pedidos/${j.numero}/enviado`, {}); assert.equal((await l.vai('POST', `/painel/pedidos/${j.numero}/rastro`, { cidade: 'Nárnia', uf: 'SP' })).s, 400); await l.certo('POST', `/painel/pedidos/${j.numero}/rastro`, { cidade: 'Osasco', uf: 'SP', texto: 'Já estou perto' });
  const r = (await l.vai('GET', `/pedidos/${j.codigo}`, undefined, false)).j.rastro; assert.equal(r.passos.at(-1).cidade, 'Osasco'); await l.certo('DELETE', `/painel/pedidos/${j.numero}/rastro/${r.passos.at(-1).id}`); assert.equal((await l.certo('GET', `/painel/pedidos/${j.numero}/rastro`)).rastro.passos.length, 1); assert.equal((await l.vai('GET', '/painel/frete', undefined, false)).s, 401);
});
test('o Secret do aplicativo é recusado com o motivo, e token que ninguém reconhece também', async (t) => {
  const l = await loja(t, { conecta: false }); const r = await l.vai('PUT', '/painel/conexoes/melhorenvio', { email: 'd@l.com', chave: 'a1B2'.repeat(10) }); assert.equal(r.s, 400); assert.match(r.j.erro, /Secret/); assert.equal(l.f.etiquetas.size, 0);
});
test('no ambiente de teste a loja pergunta do pacote a cada 5 minutos, e o caminho aparece inteiro', async (t) => {
  const l = await loja(t, { conecta: false }); const c = await l.certo('PUT', '/painel/conexoes/melhorenvio', { email: 'd@l.com', chave: `caixa${TOKEN}` }); assert.match(c.recado, /nada é cobrado/);
  const { j } = await l.compra({ entrega: 'frete-melhorenvio-1', totalVisto: 12200 }, true); const n = j.numero; const r = await l.etiqueta(n); assert.equal(r.s, 200); const x = [...l.f.etiquetas.values()][0]; const passa = (min) => l.banco.faz('UPDATE envios SET conferido_em = ?', Date.now() - min * 6e4);
  x.posted_at = '2026-12-31 10:00:00'; x.tracking = 'BR123456789BR'; passa(3); await l.app.locals.envios.acompanhar(); assert.equal((await l.noPainel(n)).etapa, 'novo'); passa(5); await l.app.locals.envios.acompanhar(); assert.equal((await l.noPainel(n)).etapa, 'enviado');
  l.banco.faz('UPDATE pedidos SET pago_em = ? WHERE id = ?', Date.now(), n); x.delivered_at = '2026-12-31 10:15:00'; passa(5); await l.app.locals.envios.acompanhar(); const k = (await l.vai('GET', `/pedidos/${j.codigo}`, undefined, false)).j; assert.equal(k.etapa, 'entregue'); assert.deepEqual(k.rastro.passos.map((p) => p.texto).slice(-2), ['Postado', 'Entregue']);
});
test('token do ambiente de teste não aparece para cliente', async (t) => {
  const l = await loja(t, { conecta: false }); const c = await l.certo('PUT', '/painel/conexoes/melhorenvio', { email: 'd@l.com', chave: `caixa${TOKEN}` }); assert.equal(c.estado, 'teste'); assert.equal((await l.cotar()).opcoes.length, 1); assert.equal((await l.cotar({}, true)).opcoes.length, 3);
});
test('a etiqueta da casa: motoboy e retirada imprimem, transportadora só depois de comprar, e nada escrito pelo cliente vira código', async () => {
  const { desenhar } = await import('../server/etiqueta.mjs'); const loja = { nome: 'Loja', regras: { prefixo: '#' }, frete: { origem: {} } }; const p = { id: 7, nome: '<img src=x>', telefone: '71999990000', pagamento: 'entrega', pago_em: null, total: 5000, entrega: JSON.stringify({ nome: 'Motoboy', endereco: true }), endereco: JSON.stringify({ cep: '40020000', rua: 'Rua "A"', numero: '1', bairro: 'B', cidade: 'Salvador', uf: 'BA' }) }; const i = [{ nome: 'Tênis', opcao: '', quantidade: 2 }];
  const a = await desenhar(p, loja, undefined, i); assert.ok(!a.includes('<img')); assert.match(a, /<svg/); assert.match(a, /\(71\) 99999-0000/); assert.match(a, /40020-000/); assert.match(a, /Receber R\$\s50,00/); assert.match(a, /2 itens/); assert.ok(!(await desenhar({ ...p, pago_em: 1 }, loja, undefined, i)).includes('Receber'));
  const b = await desenhar({ ...p, endereco: null, entrega: JSON.stringify({ nome: 'Retirar', endereco: false }) }, loja, undefined, i); assert.match(b, /Guardar para/); assert.ok(!b.includes('<svg')); const c = await desenhar({ ...p, entrega: JSON.stringify({ nome: 'X', endereco: true, servico: { id: '1' } }) }, loja, undefined, i); assert.match(c, /quando a etiqueta for comprada/); assert.ok(!c.includes('99999'));
});

test('entrega só na cidade da loja: quem mora fora não vê nem consegue pedir', async (t) => {
  const l = await loja(t, { conecta: false }); const jeitos = (area) => l.certo('PUT', '/painel/ajustes/entregas', { entregas: [{ id: 'retirada', nome: 'Retirar', preco: 0, endereco: false, gratisAcima: null }, { id: 'moto', nome: 'Motoboy', preco: 1200, endereco: true, gratisAcima: null, area, ceps: '01 a 05' }] });
  await jeitos('cidade'); assert.equal(l.banco.loja().entregas[1].area, 'cidade'); assert.equal(l.banco.loja().entregas[1].ceps, ''); const ve = async (cep) => (await l.cotar({ cep })).opcoes.some((o) => o.id === 'moto');
  assert.equal(await ve('20040-002'), false); assert.equal(await ve('01310-100'), true); assert.equal(await ve('08200-000'), true); assert.equal(await ve('13010-000'), false); assert.equal((await l.compra({ entrega: 'moto', totalVisto: 11200 })).s, 400);
  assert.equal((await l.compra({ entrega: 'moto', totalVisto: 11200, endereco: { ...RUA, cep: '01310-100', cidade: 'São Paulo', uf: 'SP' } })).s, 201);
  // Sem o ViaCEP, vale a região do CEP: a venda perto de casa não para, e longe continua fora.
  const m = await loja(t, { conecta: false }); m.f.semViaCep = true; await m.certo('PUT', '/painel/ajustes/entregas', { entregas: l.banco.loja().entregas }); assert.ok((await m.cotar({ cep: '01310-100' })).opcoes.some((o) => o.id === 'moto')); assert.ok(!(await m.cotar({ cep: '20040-002' })).opcoes.some((o) => o.id === 'moto'));
  await jeitos('tudo'); assert.equal(await ve('20040-002'), true); await jeitos('ceps'); assert.equal(await ve('20040-002'), false);
});
