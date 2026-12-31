import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { criarApp } from '../server/app.mjs';
import { abrirBanco } from '../server/banco.mjs';
import { servicosFalsos } from './servicos-falsos.mjs';

async function loja(t, { conecta = ['mercadopago'], regras = {} } = {}) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'pagar-')); const banco = abrirBanco(pasta); const fora = servicosFalsos(); const app = criarApp(banco, { buscar: fora.buscar }); let base; let cookie = ''; let ip = 1;
  const srv = await new Promise((ok) => { const s = app.listen(0, '127.0.0.1', () => ok(s)); }); base = `http://127.0.0.1:${srv.address().port}`;
  t.after(() => { srv.close(); banco.fechar(); fs.rmSync(pasta, { recursive: true, force: true }); });
  const vai = async (m, url, corpo, dono = true) => { const r = await fetch(base + url, { method: m, headers: { 'x-loja': '1', cookie: dono ? cookie : '', 'x-forwarded-for': `10.0.0.${ip++ % 250}`, 'content-type': 'application/json' }, body: corpo === undefined ? undefined : JSON.stringify(corpo) }); const x = await r.text(); let j; try { j = JSON.parse(x); } catch { j = x; } return { s: r.status, j, r }; };
  cookie = (await vai('POST', '/api/comecar', { nome: 'Dona', email: 'd@l.com', senha: 'senha-grande', loja: 'Passo', tipo: 'calcados', codigo: app.locals.codigo })).r.headers.get('set-cookie').split(';')[0];
  const CHAVES = { mercadopago: { publica: 'APP_USR-publica-123456', chave: 'APP_USR-secreta-123456' }, stripe: { chave: 'sk_live_abcdefghijkl' } };
  for (const c of conecta) assert.equal((await vai('PUT', `/api/painel/conexoes/${c}`, CHAVES[c])).s, 200);
  const l = banco.loja(); banco.guardar('loja', { ...l, regras: { ...l.regras, ...regras } });
  const p = (await vai('POST', '/api/painel/produtos', { nome: 'Tênis', preco: 10000, fotos: [], opcoes: [], variantes: [{ valores: [], estoque: 3 }] })).j; const v = p.variantes[0].id;
  const compra = (extra = {}, dono = false) => vai('POST', '/api/pedidos', { repeticao: crypto.randomUUID(), nome: 'Ana Lima', telefone: '11988887777', email: 'ana@teste.com', documento: '529.982.247-25', entrega: 'retirada', pagamento: 'pix', itens: [{ variante: v, quantidade: 1 }], totalVisto: 10000, ...extra }, dono);
  const pagar = (c, corpo, dono = false) => vai('POST', `/api/pedidos/${c}/pagar`, corpo, dono); const ver = async (c, dono = false) => { banco.faz('UPDATE pagamentos SET conferido_em = 0'); return (await vai('GET', `/api/pedidos/${c}`, undefined, dono)).j; };
  const noPainel = async (n) => (await vai('GET', '/api/painel/tudo')).j.pedidos.find((x) => x.numero === n);
  return { banco, fora, app, vai, compra, pagar, ver, noPainel, estoque: () => banco.um('SELECT estoque FROM variantes WHERE id = ?', v).estoque, externo: (n) => banco.um('SELECT externo FROM pagamentos WHERE pedido_id = ? ORDER BY id DESC', n).externo, passos: async (n) => (await noPainel(n)).passos.map((x) => x.passo), vencido: () => banco.faz('UPDATE pedidos SET vence_em = 1') };
}
const CARTAO = { token: 'abcdef0123456789abcdef', parcelas: 3, bandeira: 'visa', emissor: '25' };

test('Pix nasce, confirma sozinho e ninguém confirma na mão', async (t) => {
  const l = await loja(t); const { j } = await l.compra(); assert.equal((await l.vai('POST', `/api/painel/pedidos/${j.numero}/pago`, {})).s, 409); assert.equal((await l.vai('POST', `/api/painel/pedidos/${j.numero}/enviado`, {})).s, 409);
  const a = (await l.pagar(j.codigo, { meio: 'pix' })).j; assert.match(a.cobranca.copia, /^PIX/); assert.match(a.qr, /^data:image/); const b = (await l.pagar(j.codigo, { meio: 'pix' })).j; assert.equal(b.cobranca.copia, a.cobranca.copia);
  const corpo = JSON.parse(l.fora.chamadas.find((c) => c.corpo && c.url.endsWith('/payments')).corpo); assert.equal(corpo.transaction_amount, 100); assert.equal(corpo.payer.identification.type, 'CPF'); assert.equal(corpo.notification_url, undefined);
  assert.equal((await l.ver(j.codigo)).pago, false); l.fora.pagar(l.externo(j.numero)); const p = await l.ver(j.codigo); assert.equal(p.pago, true); assert.equal(p.qr, null); assert.deepEqual(p.jeitos, []); assert.deepEqual(await l.passos(j.numero), ['novo', 'pago']);
  assert.equal((await l.pagar(j.codigo, { meio: 'pix' })).s, 409); assert.equal((await l.vai('POST', `/api/painel/pedidos/${j.numero}/nao-pago`, {})).s, 409); assert.equal((await l.vai('POST', `/api/painel/pedidos/${j.numero}/enviado`, {})).s, 200);
});
test('aviso falso não paga pedido; aviso de verdade só faz a loja ir olhar', async (t) => {
  const l = await loja(t); const { j } = await l.compra(); await l.pagar(j.codigo, { meio: 'pix' }); const id = l.externo(j.numero); const pago = async () => { await new Promise((ok) => { setTimeout(ok, 80); }); return Boolean(l.banco.um('SELECT pago_em FROM pedidos WHERE id = ?', j.numero).pago_em); };
  assert.equal((await l.vai('POST', '/api/aviso/mercadopago', { type: 'payment', action: 'payment.updated', data: { id, status: 'approved' } }, false)).s, 200); assert.equal(await pago(), false);
  l.fora.pagar(id); await l.vai('POST', '/api/aviso/mercadopago', { data: { id } }, false); assert.equal(await pago(), true);
});
test('valor ou pedido trocado na resposta não paga nada', async (t) => {
  const l = await loja(t); const { j } = await l.compra(); await l.pagar(j.codigo, { meio: 'pix' }); const x = l.fora.pagos.get(l.externo(j.numero)); x.transaction_amount = 1; l.fora.pagar(l.externo(j.numero)); assert.equal((await l.ver(j.codigo)).pago, false);
});
test('cartão recusado explica, deixa tentar de novo e não guarda o código do cartão', async (t) => {
  const l = await loja(t); const { j } = await l.compra({ pagamento: 'cartao' }); assert.equal((await l.pagar(j.codigo, { meio: 'cartao' })).s, 400);
  const a = (await l.pagar(j.codigo, { meio: 'cartao', cartao: { ...CARTAO, token: 'ruim56789012345678901234' } })).j; assert.equal(a.pago, false); assert.match(a.cobranca.recado, /limite/); assert.equal(a.jeitos.length, 2);
  const b = (await l.pagar(j.codigo, { meio: 'cartao', cartao: CARTAO })).j; assert.equal(b.pago, true); assert.ok(!JSON.stringify(l.banco.todos('SELECT dados FROM pagamentos')).includes(CARTAO.token)); assert.equal(JSON.parse(l.fora.chamadas.at(-1).corpo).installments, 3);
});
test('a resposta se perdeu depois de cobrar o cartão: não cobra de novo e confirma', async (t) => {
  const l = await loja(t); const { j } = await l.compra({ pagamento: 'cartao' }); l.fora.queda = 'depois'; const a = await l.pagar(j.codigo, { meio: 'cartao', cartao: CARTAO }); assert.equal(a.s, 200);
  const b = await l.ver(j.codigo); assert.equal(b.pago, true); assert.equal(l.fora.pagos.size, 1); assert.ok(!JSON.stringify(l.banco.todos('SELECT dados FROM pagamentos')).includes(CARTAO.token));
});
test('dois cliques juntos em pagar fazem uma cobrança só', async (t) => {
  const l = await loja(t); const { j } = await l.compra({ pagamento: 'cartao' }); const r = await Promise.all([1, 2, 3].map(() => l.pagar(j.codigo, { meio: 'cartao', cartao: CARTAO }))); assert.deepEqual(r.map((x) => x.s).sort(), [200, 409, 409]); assert.equal(l.fora.pagos.size, 1);
});
test('mudar de Pix para cartão cancela o Pix e tira o desconto dele', async (t) => {
  const l = await loja(t, { regras: { descontoPix: 10 } }); const { j } = await l.compra({ totalVisto: 9000 }); assert.equal(j.total, 9000); const a = (await l.pagar(j.codigo, { meio: 'pix' })).j; assert.deepEqual(a.jeitos.map((x) => x.total), [9000, 10000]); const pix = l.externo(j.numero);
  const b = (await l.pagar(j.codigo, { meio: 'cartao', cartao: CARTAO })).j; assert.equal(l.fora.pagos.get(pix).status, 'cancelled'); assert.equal(b.total, 10000); assert.equal(b.desconto, 0); assert.equal(b.pago, true);
});
test('Pix que venceu cancela o pedido e devolve o estoque; se pagou no último segundo, vale', async (t) => {
  const l = await loja(t); const a = (await l.compra()).j; const b = (await l.compra()).j; await l.pagar(a.codigo, { meio: 'pix' }); await l.pagar(b.codigo, { meio: 'pix' }); assert.equal(l.estoque(), 1);
  l.fora.pagar(l.externo(b.numero)); l.vencido(); l.fora.queda = 'antes'; await l.app.locals.pagamentos.vigiar(); assert.equal((await l.noPainel(a.numero)).etapa, 'novo');
  l.fora.queda = null; l.banco.faz('UPDATE pagamentos SET conferido_em = 0'); await l.app.locals.pagamentos.vigiar(); assert.equal((await l.noPainel(a.numero)).etapa, 'cancelado'); assert.equal((await l.noPainel(b.numero)).pago, true); assert.equal(l.estoque(), 2); assert.equal(l.fora.pagos.get(l.externo(a.numero)).status, 'cancelled');
});
test('pagou depois de cancelado: volta se tem estoque, devolve sozinho se não tem', async (t) => {
  const l = await loja(t); const a = (await l.compra()).j; const b = (await l.compra()).j; for (const x of [a, b]) await l.pagar(x.codigo, { meio: 'pix' });
  l.banco.faz("UPDATE pedidos SET etapa = 'cancelado'"); l.banco.faz('UPDATE variantes SET estoque = 1'); for (const x of [a, b]) l.fora.pagar(l.externo(x.numero)); await l.ver(a.codigo); await l.ver(b.codigo); await l.app.locals.tarefas.rodar();
  assert.equal((await l.noPainel(a.numero)).etapa, 'novo'); assert.equal(l.estoque(), 0); const x = await l.noPainel(b.numero); assert.equal(x.etapa, 'cancelado'); assert.equal(x.devolvido, 10000); assert.ok((await l.passos(b.numero)).includes('pago-tarde'));
});
test('devolver em partes, nunca mais do que entrou, e a venda diminui', async (t) => {
  const l = await loja(t); const { j } = await l.compra({ pagamento: 'cartao' }); await l.pagar(j.codigo, { meio: 'cartao', cartao: CARTAO }); const dev = (valor) => l.vai('POST', `/api/painel/pedidos/${j.numero}/devolver`, { valor });
  assert.equal((await dev(3000)).s, 200); assert.equal((await l.noPainel(j.numero)).devolvido, 3000); assert.equal((await dev(7001)).s, 409); assert.equal((await dev(0)).s, 400); assert.equal((await l.vai('GET', '/api/painel/analises')).j.agora.total, 7000);
  const r = await Promise.all([dev(7000), dev(7000)]); assert.deepEqual(r.map((x) => x.s).sort(), [200, 409]); assert.equal((await l.noPainel(j.numero)).devolvido, 10000); assert.equal(l.fora.pagos.get(l.externo(j.numero)).transaction_amount_refunded, 100);
});
test('devolução com a internet caindo não devolve duas vezes', async (t) => {
  const l = await loja(t); const { j } = await l.compra({ pagamento: 'cartao' }); await l.pagar(j.codigo, { meio: 'cartao', cartao: CARTAO }); l.fora.queda = 'depois'; await l.vai('POST', `/api/painel/pedidos/${j.numero}/devolver`, { valor: 4000 });
  l.banco.faz("UPDATE tarefas SET quando = 0 WHERE estado = 'espera'"); await l.app.locals.tarefas.rodar(); assert.equal(l.fora.pagos.get(l.externo(j.numero)).transaction_amount_refunded, 40); assert.equal((await l.noPainel(j.numero)).devolucoes[0].estado, 'feita');
});
test('devolução recusada avisa o dono e pode ser refeita', async (t) => {
  const l = await loja(t); const { j } = await l.compra({ pagamento: 'cartao' }); await l.pagar(j.codigo, { meio: 'cartao', cartao: CARTAO }); l.fora.recusar = true; await l.vai('POST', `/api/painel/pedidos/${j.numero}/devolver`, {}); assert.equal((await l.noPainel(j.numero)).devolucoes[0].estado, 'falhou');
  l.fora.recusar = null; const { problemas } = (await l.vai('GET', '/api/painel/conexoes')).j; assert.equal(problemas.length, 1); await l.vai('POST', `/api/painel/tarefas/${problemas[0].id}/de-novo`, {}); await l.app.locals.tarefas.rodar(); assert.equal((await l.noPainel(j.numero)).devolvido, 10000);
});
test('devolução parada: tentar de novo diz na hora se passou, e "já devolvi por fora" fecha sem pagar duas vezes', async (t) => {
  const l = await loja(t); const nova = async () => { const { j } = await l.compra({ pagamento: 'cartao' }); await l.pagar(j.codigo, { meio: 'cartao', cartao: CARTAO }); l.fora.recusar = true; await l.vai('POST', `/api/painel/pedidos/${j.numero}/devolver`, {}); return j; }; const lista = async (f) => (await l.vai('GET', `/api/painel/devolucoes?filtro=${f}`)).j;
  const a = await nova(); const x = (await lista('resolver')).lista[0]; assert.equal(x.pedido, a.numero); assert.equal((await l.vai('GET', '/api/painel/tudo')).j.dinheiro.devolucoes, 1); assert.equal((await l.vai('POST', `/api/painel/devolucoes/${x.id}/de-novo`, {})).s, 409); l.fora.recusar = null;
  assert.deepEqual((await l.vai('POST', `/api/painel/devolucoes/${x.id}/de-novo`, {})).j, { feita: true }); assert.equal((await l.noPainel(a.numero)).devolvido, 10000); assert.equal((await l.vai('POST', `/api/painel/devolucoes/${x.id}/por-fora`, {})).s, 409);
  const b = await nova(); const y = (await lista('resolver')).lista[0]; assert.equal((await l.vai('POST', `/api/painel/devolucoes/${y.id}/por-fora`, {})).s, 200); l.fora.recusar = null; const p = await l.noPainel(b.numero); assert.equal(p.devolvido, 10000); assert.equal(l.fora.pagos.get(l.externo(b.numero)).transaction_amount_refunded, 0);
  for (const o of ['por-fora', 'de-novo']) assert.equal((await l.vai('POST', `/api/painel/devolucoes/${y.id}/${o}`, {})).s, 409); assert.equal((await l.vai('POST', `/api/painel/pedidos/${b.numero}/devolver`, {})).s, 409); const d = await lista('todas'); assert.equal(d.resolver, 0); assert.equal(d.todas, 2); assert.equal(d.mes, 20000); assert.equal((await l.vai('GET', '/api/painel/conexoes')).j.problemas.length, 0);
});
test('dinheiro: por onde entrou, o que falta entrar e o mês passado fechado', async (t) => {
  const l = await loja(t); const { j } = await l.compra({ pagamento: 'cartao' }); await l.pagar(j.codigo, { meio: 'cartao', cartao: CARTAO }); const { j: p } = await l.compra({ pagamento: 'pix' }); const v = async (d) => (await l.vai('GET', `/api/painel/analises?dias=${d}`)).j; const a = await v(30);
  assert.equal(a.lucro.agora.meios.cartao.pedidos, 1); assert.equal(a.lucro.agora.meios.cartao.venda, 10000); assert.equal(a.lucro.agora.meios.pix, undefined); assert.equal(a.receber.espera.n, 1); assert.equal(a.receber.lista[0].pedido, p.numero); assert.equal(a.produtos[0].antes, 0); assert.equal((await v('mes')).agora.pedidos, 1); const m = await v('passado'); assert.equal(m.agora.pedidos, 0); assert.ok(m.dias >= 28 && m.dias <= 31); assert.equal(m.serie.at(-1).dia.slice(8), String(m.dias)); assert.equal(m.serie[0].dia.slice(8), '01');
});
test('cancelar pedido pago devolve tudo; cancelar sem pagar derruba o Pix', async (t) => {
  const l = await loja(t); const a = (await l.compra({ pagamento: 'cartao' })).j; await l.pagar(a.codigo, { meio: 'cartao', cartao: CARTAO }); await l.vai('POST', `/api/painel/pedidos/${a.numero}/cancelado`, {}); const x = await l.noPainel(a.numero); assert.equal(x.etapa, 'cancelado'); assert.equal(x.devolvido, 10000); assert.equal(l.estoque(), 3); assert.equal((await l.vai('POST', `/api/painel/pedidos/${a.numero}/reaberto`, {})).s, 409);
  const b = (await l.compra()).j; await l.pagar(b.codigo, { meio: 'pix' }); await l.vai('POST', `/api/painel/pedidos/${b.numero}/cancelado`, {}); assert.equal(l.fora.pagos.get(l.externo(b.numero)).status, 'cancelled');
  const c = (await l.compra()).j; await l.pagar(c.codigo, { meio: 'pix' }); l.fora.pagar(l.externo(c.numero)); assert.equal((await l.vai('POST', `/api/painel/pedidos/${c.numero}/cancelado`, {})).s, 409); assert.equal((await l.noPainel(c.numero)).pago, true);
});
test('Stripe leva para a página dela, volta paga e devolve pelo pagamento certo', async (t) => {
  const l = await loja(t, { conecta: ['stripe'] }); const { j } = await l.compra({ pagamento: 'cartao' }); const a = (await l.pagar(j.codigo, { meio: 'cartao' })).j; assert.match(a.cobranca.url, /^https:\/\/checkout\.stripe\.com/);
  const c = new URLSearchParams(l.fora.chamadas.at(-1).corpo); assert.equal(c.get('allowed_payment_method_types[0]'), 'card'); assert.equal(c.get('line_items[0][price_data][unit_amount]'), '10000'); assert.match(c.get('success_url'), new RegExp(`/pedido/${j.codigo}$`));
  l.fora.pagar(l.externo(j.numero)); assert.equal((await l.ver(j.codigo)).pago, true); await l.vai('POST', `/api/painel/pedidos/${j.numero}/devolver`, { valor: 2500 }); assert.equal((await l.noPainel(j.numero)).devolvido, 2500);
  l.fora.pagos.get(l.externo(j.numero)).payment_intent.latest_charge.disputed = true; l.banco.faz('UPDATE pagamentos SET conferido_em = 1'); await l.app.locals.pagamentos.vigiar(); assert.ok((await l.passos(j.numero)).includes('contestado'));
});
test('demonstração só existe para o dono e não entra nas vendas', async (t) => {
  const l = await loja(t, { conecta: [] }); assert.equal((await l.vai('GET', '/api/loja', undefined, false)).j.loja.pagamento.pix, false); assert.equal((await l.vai('GET', '/api/loja')).j.loja.pagamento.pix, true); assert.equal((await l.compra()).s, 400);
  const { j } = await l.compra({}, true); assert.equal((await l.pagar(j.codigo, { meio: 'pix' })).s, 409); const a = (await l.pagar(j.codigo, { meio: 'pix' }, true)).j; assert.match(a.cobranca.copia, /^DEMONSTRACAO/); assert.equal(a.teste, true);
  assert.equal((await l.vai('POST', `/api/painel/demonstracao/${j.codigo}`, { resultado: 'pago' }, false)).s, 401); await l.vai('POST', `/api/painel/demonstracao/${j.codigo}`, { resultado: 'pago' }); assert.equal((await l.ver(j.codigo)).pago, true); assert.equal((await l.vai('GET', '/api/painel/analises')).j.agora.total, 0);
  await l.vai('POST', `/api/painel/pedidos/${j.numero}/devolver`, { valor: 4000 }); await l.vai('POST', `/api/painel/pedidos/${j.numero}/cancelado`, {}); assert.equal((await l.noPainel(j.numero)).devolvido, 10000);
});
test('chave de teste não aparece para cliente', async (t) => {
  const l = await loja(t, { conecta: [] }); l.fora.vivo = false; await l.vai('PUT', '/api/painel/conexoes/stripe', { chave: 'sk_test_abcdefghijkl' }); assert.equal((await l.vai('GET', '/api/loja', undefined, false)).j.loja.pagamento.cartao, false); assert.equal((await l.vai('GET', '/api/loja')).j.loja.pagamento.cartao, true);
});
test('dinheiro: meta do mês, sobra por dia, série por produto e motivo das devoluções', async (t) => {
  const l = await loja(t); const { j } = await l.compra({ pagamento: 'cartao' }); await l.pagar(j.codigo, { meio: 'cartao', cartao: CARTAO }); const v = async () => (await l.vai('GET', '/api/painel/analises?dias=30')).j; let a = await v();
  assert.equal(a.mes.meta, null); assert.equal(a.mes.vendeu, 10000); assert.ok(a.mes.fecha >= a.mes.vendeu); assert.equal(a.serieAntes.length, 30); assert.ok(a.serieAntes.at(-1).dia < a.serie[0].dia); assert.equal(a.produtos[0].serie.length, 15); assert.equal(a.produtos[0].serie.reduce((s, x) => s + x, 0), a.produtos[0].unidades); assert.equal(Object.values(a.lucro.porDia).reduce((s, x) => s + x, 0), a.lucro.agora.sobra);
  assert.equal((await l.vai('PUT', '/api/painel/ajustes/meta', { meta: -5 })).s, 400); assert.equal((await l.vai('PUT', '/api/painel/ajustes/meta', { meta: 500000 })).s, 200); a = await v(); assert.equal(a.mes.meta, 500000); assert.equal((await l.vai('GET', '/api/loja', undefined, false)).j.loja.meta, undefined); assert.equal((await l.vai('PUT', '/api/painel/ajustes/meta', { meta: null })).s, 200); assert.equal((await v()).mes.meta, null);
  await l.vai('POST', `/api/painel/pedidos/${j.numero}/devolver`, { valor: 4000 }); const d = (await l.vai('GET', '/api/painel/devolucoes')).j; assert.equal(d.meses.length, 6); assert.equal(d.meses.at(-1).v, 4000); assert.equal(d.lista[0].disse, null); assert.deepEqual(d.motivos, []);
});

test('conferir um pagamento de demonstração não muda se ele é teste', async () => {
  const { default: demo } = await import('../server/conexoes/demonstracao.mjs'); const p = { externo: 'x', estado: 'pago', valor: 100, referencia: 'r', dados: {} };
  assert.equal((await demo.cobrar({}, { valor: 100, referencia: 'r', meio: 'pix' })).teste, true); assert.equal((await demo.consultar({}, { ...p, teste: 1 })).teste, true); assert.equal((await demo.consultar({}, { ...p, teste: 0 })).teste, false);
});

test('a loja diz ao checkout onde o cartão é preenchido, sem contar segredo nem demonstração para cliente', async (t) => {
  const l = await loja(t); const ver = async (dono) => (await l.vai('GET', '/api/loja', undefined, dono)).j.loja.pagamento; const c = (await ver(false)).noCartao; assert.equal(c.conexao, 'mercadopago'); assert.equal(c.como, 'formulario'); assert.ok(c.publica); assert.deepEqual(Object.keys(c).sort(), ['como', 'conexao', 'publica', 'tetos']);
  const n = await loja(t, { conecta: [] }); assert.equal((await n.vai('GET', '/api/loja', undefined, false)).j.loja.pagamento.noCartao, null); assert.equal((await n.vai('GET', '/api/loja')).j.loja.pagamento.noCartao.conexao, 'demonstracao');
  // O formulário do Mercado Pago só roda com a permissão que a página já traz ao abrir: tem no checkout e no pedido, e em mais lugar nenhum.
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'dist-')); fs.writeFileSync(path.join(dist, 'index.html'), '<title>Loja</title>'); const s = criarApp(l.banco, { buscar: l.fora.buscar, dist }).listen(0, '127.0.0.1'); await new Promise((ok) => s.once('listening', ok)); t.after(() => { s.close(); fs.rmSync(dist, { recursive: true, force: true }); });
  for (const [u, solta] of [['/fechar', true], ['/pedido/abc', true], ['/', false], ['/painel', false]]) { const csp = (await fetch(`http://127.0.0.1:${s.address().port}${u}`)).headers.get('content-security-policy'); assert.equal(/script-src[^;]*unsafe-inline/.test(csp), solta, u); }
});
