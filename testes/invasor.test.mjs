// O que um invasor, um cliente esperto ou um funcionário curioso tentaria.
import test from 'node:test'; import assert from 'node:assert/strict'; import crypto from 'node:crypto'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { criarApp } from '../server/app.mjs'; import { abrirBanco } from '../server/banco.mjs'; import { servicosFalsos } from './servicos-falsos.mjs';

const CARTAO = { meio: 'cartao', cartao: { token: 'tokentokentoken1234', parcelas: 1, bandeira: 'visa', emissor: '' } }; const AREAS = ['pedidos', 'preparo', 'envio', 'trocas', 'clientes', 'sacolas', 'avaliacoes', 'clube', 'produtos', 'estoque', 'promocoes', 'dinheiro', 'notas', 'pagina', 'configuracoes'];
async function loja(t, mais = {}) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'invasor-')); const banco = abrirBanco(pasta); const f = servicosFalsos(); const cartas = [];
  const app = criarApp(banco, { ...mais, buscar: f.buscar, postar: () => ({ verify: async () => true, sendMail: async (m) => { cartas.push(m); }, close() {} }) }); const srv = await new Promise((ok) => { const s = app.listen(0, '127.0.0.1', () => ok(s)); }); let ip = 1;
  t.after(() => { srv.closeAllConnections(); srv.close(); banco.fechar(); fs.rmSync(pasta, { recursive: true, force: true }); });
  const navegador = () => { let bilhete = ''; // cada navegador guarda qual código ele pediu
  return async (m, url, corpo, cookie = '', de = `9.9.9.${ip++ % 250}`) => { const r = await fetch(`http://127.0.0.1:${srv.address().port}/api${url}`, { method: m, headers: { 'x-loja': '1', cookie: [cookie, bilhete].filter(Boolean).join('; '), 'x-forwarded-for': de, 'content-type': 'application/json' }, body: corpo === undefined ? undefined : JSON.stringify(corpo) }); const x = await r.text(); const b = r.headers.getSetCookie().find((x) => x.startsWith('loja_codigo=')); if (b) bilhete = b.split(';')[0]; return { s: r.status, x, j: /^[[{"]/.test(x) ? JSON.parse(x) : null, c: r.headers.get('set-cookie')?.split(';')[0] }; }; }; const vai = navegador();
  const dono = (await vai('POST', '/comecar', { nome: 'Dona', email: 'dono@loja.com', senha: 'senha-grande', loja: 'Passo', tipo: 'calcados', codigo: app.locals.codigo })).c; const D = async (m, u, c) => { const r = await vai(m, `/painel${u}`, c, dono); assert.ok(r.s < 300, `${u} ${r.x}`); return r.j; };
  await D('PUT', '/ajustes/entregas', { entregas: [{ id: 'retirada', nome: 'Retirar', preco: 0, endereco: false, gratisAcima: null }] }); await D('PUT', '/ajustes/regras', { regras: { ...banco.loja().regras, foraDoHorario: true } }); await D('PUT', '/ajustes/pagamento', { pagamento: { quem: {}, entrega: true } }); await D('PUT', '/conexoes/mercadopago', { publica: 'APP_USR-publica-123456', chave: 'APP_USR-chave-1234567890' }); await D('PUT', '/conexoes/email', { endereco: 'loja@gmail.com', senha: 'abcdabcdabcdabcd' });
  const p = await D('POST', '/produtos', { nome: 'Tenis', preco: 10000, custo: 4321, fotos: [], opcoes: [], variantes: [{ valores: [], estoque: 50 }] }); const v = p.variantes[0].id;
  const compra = async (d = {}) => (await vai('POST', '/pedidos', { repeticao: crypto.randomUUID(), nome: 'Ana Lima', telefone: '11988887777', email: 'ana@teste.com', documento: '529.982.247-25', entrega: 'retirada', pagamento: 'entrega', itens: [{ variante: v, quantidade: 1 }], totalVisto: 10000, ...d })).j;
  const equipe = async (areas, extras = []) => { const c = await D('POST', '/cargos', { nome: 'Cargo', cor: '#112233', areas: Object.fromEntries(AREAS.map((a) => [a, areas === true ? 2 : areas[a] ?? 0])), extras }); const email = `${crypto.randomUUID().slice(0, 8)}@l.com`; await D('POST', '/equipe', { nome: 'Fulana', email, senha: 'senha-grande', cargo: c.id }); return (await vai('POST', '/entrar', { email, senha: 'senha-grande' })).c; };
  const chegou = async (o, pago = true) => { if (pago) await D('POST', `/pedidos/${o.numero}/pago`, {}); await D('POST', `/pedidos/${o.numero}/enviado`, {}); await D('POST', `/pedidos/${o.numero}/entregue`, {}); };
  const troca = async (o, quer) => { const a = (await vai('GET', `/pedidos/${o.codigo}/troca`)).j; const r = await vai('POST', `/pedidos/${o.codigo}/trocas`, { motivo: 'desistiu', texto: '', quer, itens: a.itens.map((i) => ({ id: i.id, quantidade: 1 })) }); assert.equal(r.s, 201, r.x); await D('POST', `/trocas/${r.j.id}/aprovar`, { como: 'loja' }); await D('POST', `/trocas/${r.j.id}/chegou`, {}); return r.j.id; };
  return { app, banco, f, cartas, vai, navegador, D, dono, p, v, compra, equipe, chegou, troca };
}

test('cargo sem "devolver dinheiro" não devolve, nem com barra no fim do endereço', async (t) => {
  const l = await loja(t); const at = await l.equipe({ pedidos: 2, trocas: 2 }, ['valores', 'contato']); const o = await l.compra(); await l.chegou(o); const id = await l.troca(o, 'credito');
  for (const fim of ['terminar', 'terminar/', 'TERMINAR', 'terminar?x=1']) assert.equal((await l.vai('POST', `/painel/trocas/${id}/${fim}`, {}, at)).s, 403, fim); assert.equal(l.banco.um('SELECT COUNT(*) AS n FROM vales').n, 0); await l.D('POST', `/trocas/${id}/terminar`, {});
});

test('quem não vê telefone, CPF nem custo não recebe em lugar nenhum, e mesmo assim abre a ficha', async (t) => {
  const l = await loja(t); const x = await l.equipe(true); const o = await l.compra(); const segredos = ['11988887777', 'ana@teste.com', '52998224725', o.codigo, '4321']; const limpo = (r, onde) => segredos.forEach((s) => assert.ok(!r.x.includes(s), `${onde} mostra ${s}`));
  await l.D('POST', `/pedidos/${o.numero}/pago`, {}); limpo(await l.vai('POST', `/painel/pedidos/${o.numero}/separado`, {}, x), 'separado'); limpo(await l.vai('POST', `/painel/pedidos/${o.numero}/enviado`, {}, x), 'enviado'); limpo(await l.vai('POST', `/painel/pedidos/${o.numero}/entregue`, {}, x), 'entregue');
  const id = await l.troca(o, 'credito'); for (const u of ['tudo', 'pedidos', `pedidos/${o.numero}`, 'clientes', 'procurar?q=ana', 'trocas', `trocas/${id}`, 'devolucoes', `notas/resolver/${o.numero}`]) limpo(await l.vai('GET', `/painel/${u}`, undefined, x), u);
  const c = (await l.vai('GET', '/painel/clientes', undefined, x)).j.clientes[0]; assert.match(c.telefone, /^c-/); const f = await l.vai('GET', `/painel/clientes/${c.telefone}`, undefined, x); assert.equal(f.s, 200); assert.equal(f.j.nome, 'Ana Lima'); limpo(f, 'ficha'); assert.equal((await l.vai('GET', '/painel/clientes/c-00000000000000000000', undefined, x)).s, 404);
  const p = (await l.vai('GET', '/painel/tudo', undefined, x)).j.produtos.find((y) => y.id === l.p.id); const s = await l.vai('PUT', `/painel/produtos/${p.id}`, p, x); assert.equal(s.s, 200); assert.equal(s.j.custo, null); assert.equal(l.banco.um('SELECT custo FROM produtos WHERE id = ?', p.id).custo, 4321, 'salvar não apaga o custo');
  await l.D('PUT', '/ajustes/custos', { custos: { embalagem: 777, imposto: 6, taxas: {} } }); const a = l.banco.loja(); assert.ok(!(await l.vai('PUT', '/painel/ajustes/aparencia', { tipo: a.tipo, visual: a.visual, recado: '' }, x)).x.includes('777'));
});

test('desconto de primeira compra só se paga uma vez, mesmo abrindo vários pedidos antes', async (t) => {
  const l = await loja(t); await l.D('POST', '/cupons', { codigo: 'PRIMEIRA', tipo: 'percentual', valor: 50, quem: 'primeira' }); const l5 = []; for (let i = 0; i < 4; i += 1) l5.push(await l.compra({ cupom: 'PRIMEIRA', totalVisto: 5000, pagamento: 'cartao' }));
  const r = await Promise.all(l5.map((o) => l.vai('POST', `/pedidos/${o.codigo}/pagar`, CARTAO))); assert.equal(r.filter((x) => x.s === 200).length, 1); assert.ok(r.filter((x) => x.s !== 200).every((x) => x.s === 409 && /primeira compra/.test(x.j.erro)));
  const b = { nome: 'Bia', telefone: '11977776666', email: 'bia@teste.com', documento: '111.444.777-35', cupom: 'PRIMEIRA', totalVisto: 5000, pagamento: 'pix' }; const [um, dois] = [await l.compra(b), await l.compra(b)]; assert.equal((await l.vai('POST', `/pedidos/${um.codigo}/pagar`, { meio: 'pix' })).s, 200); assert.match((await l.vai('POST', `/pedidos/${dois.codigo}/pagar`, { meio: 'pix' })).j.erro, /cancele ele/);
  assert.equal((await l.vai('POST', `/pedidos/${um.codigo}/cancelar`, {})).s, 200); assert.equal((await l.vai('POST', `/pedidos/${dois.codigo}/pagar`, { meio: 'pix' })).s, 200, 'desistiu do primeiro, paga o segundo');
});

test('contestou no banco: a troca espera, ninguém recebe duas vezes', async (t) => {
  const l = await loja(t); const o = await l.compra({ pagamento: 'cartao' }); await l.vai('POST', `/pedidos/${o.codigo}/pagar`, CARTAO); await l.chegou(o, false); const id = await l.troca(o, 'credito'); l.banco.faz("UPDATE pagamentos SET estado = 'contestado' WHERE pedido_id = ?", o.numero);
  const r = await l.vai('POST', `/painel/trocas/${id}/terminar`, {}, l.dono); assert.equal(r.s, 409); assert.match(r.j.erro, /banco/); assert.equal(l.banco.um('SELECT COUNT(*) AS n FROM vales').n, 0); l.banco.faz("UPDATE pagamentos SET estado = 'pago' WHERE pedido_id = ?", o.numero); await l.D('POST', `/trocas/${id}/terminar`, {});
});

test('senha: trocar de endereço IPv6 não dá mais tentativas, e IPv4 continua separado', async (t) => {
  const l = await loja(t); const tenta = async (g) => { let n = 0; for (let i = 0; i < 25; i += 1) if ((await l.vai('POST', '/entrar', { email: 'dono@loja.com', senha: 'errada' }, '', g(i))).s === 401) n += 1; return n; };
  assert.equal(await tenta((i) => `2001:db8:1:1::${(i + 1).toString(16)}`), 10); assert.equal(await tenta((i) => `2001:db8:1:${(i + 10).toString(16)}::1`), 25); assert.equal(await tenta((i) => `::ffff:8.8.4.${i}`), 25);
});

test('ninguém mexe no código da senha do dono pela área do cliente, nem trava a loja com um e-mail gigante', async (t) => {
  const l = await loja(t); await l.vai('POST', '/senha/codigo', { email: 'dono@loja.com' }); await new Promise((k) => setTimeout(k, 60)); const codigo = l.cartas.at(-1).subject.slice(0, 6);
  const outro = await l.navegador(); assert.equal((await outro('POST', '/conta/codigo', { email: 'painel:dono@loja.com' })).s, 400); assert.equal((await outro('POST', '/conta/entrar', { email: 'painel:dono@loja.com', codigo })).s, 400);
  await outro('POST', '/senha/codigo', { email: 'dono@loja.com' }); for (let i = 0; i < 6; i += 1) assert.equal((await outro('POST', '/senha/nova', { email: 'dono@loja.com', codigo, senha: 'senha-do-ladrao' })).s, 401, 'o código só vale onde foi pedido'); assert.equal((await l.vai('POST', '/senha/nova', { email: 'dono@loja.com', codigo, senha: 'outra-senha-1' })).s, 200);
  const { emailLimpo } = await import('../server/pedidos.mjs'); const h = performance.now(); assert.throws(() => emailLimpo(`x@${'.'.repeat(200_000)}@`)); assert.ok(performance.now() - h < 200);
});

test('checkout: preço, forma de pagar, cartão e aviso falsos não passam', async (t) => {
  const l = await loja(t); const paga = (o, c) => l.vai('POST', `/pedidos/${o.codigo}/pagar`, c); const card = (x) => ({ meio: 'cartao', cartao: { ...CARTAO.cartao, ...x } }); const ver = async (o) => (await l.vai('GET', `/pedidos/${o.codigo}`)).j;
  for (const d of [{ totalVisto: 1 }, { totalVisto: -1 }, { itens: [{ variante: l.v, quantidade: 1, preco: 1 }], totalVisto: 1 }, { itens: [{ variante: l.v, quantidade: -1 }] }, { itens: [{ variante: l.v, quantidade: 0.01 }] }, { pagamento: 'credito', totalVisto: 0 }, { pagamento: 'demonstracao' }, { pagamento: 'constructor' }, { pago_em: 1, totalVisto: 0 }]) assert.ok((await l.compra(d)).erro, JSON.stringify(d));
  const o = await l.compra({ pagamento: 'cartao' }); const antes = l.f.pagos.size;
  for (const c of [{}, { meio: 'demonstracao' }, { meio: '__proto__' }, { meio: 'cartao' }, card({ token: 'x' }), card({ token: '../../v1/customers/1' }), card({ parcelas: 0 }), card({ parcelas: 99 }), card({ parcelas: '1' }), card({ bandeira: 'pix"}' }), card({ bandeira: 'pix' }), card({ bandeira: 'bolbradesco' }), card({ bandeira: 'account_money' })]) { const r = await paga(o, c); assert.ok([400, 409].includes(r.s), `${JSON.stringify(c)} ${r.s}`); } assert.equal(l.f.pagos.size, antes, 'nada foi cobrado');
  const r = await paga(o, { ...CARTAO, valor: 1, total: 1, transaction_amount: 0.01 }); assert.equal(r.j.pago, true); assert.equal([...l.f.pagos.values()].at(-1).transaction_amount, 100); assert.equal((await paga(o, CARTAO)).s, 409, 'pagar de novo'); assert.ok(!r.x.includes('tokentoken') && !r.x.includes('APP_USR-chave'));
  // O aviso é só uma campainha: a loja pergunta ao Mercado Pago, e um pagamento barato não quita pedido caro.
  const p = await l.compra({ pagamento: 'pix' }); await paga(p, { meio: 'pix' }); const id = [...l.f.pagos.values()].at(-1).id; await l.vai('POST', '/aviso/mercadopago', { data: { id }, action: 'payment.updated', status: 'approved' }); await new Promise((k) => setTimeout(k, 80)); assert.equal((await ver(p)).pago, false);
  Object.assign(l.f.pagos.get(String(id)), { status: 'approved', transaction_amount: 1 }); l.banco.faz('UPDATE pagamentos SET conferido_em = 1'); await l.vai('POST', '/aviso/mercadopago', { data: { id } }); await new Promise((k) => setTimeout(k, 80)); assert.equal((await ver(p)).pago, false, 'valor diferente não quita');
  Object.assign(l.f.pagos.get(String(id)), { transaction_amount: 100, external_reference: 'outro-pedido' }); l.banco.faz('UPDATE pagamentos SET conferido_em = 1'); await l.vai('POST', '/aviso/mercadopago', { data: { id } }); await new Promise((k) => setTimeout(k, 80)); assert.equal((await ver(p)).pago, false, 'pagamento de outro pedido não quita');
});

test('conta de teste do Mercado Pago: só o dono paga, e a compra não conta como venda', async (t) => {
  const l = await loja(t); const chaves = { publica: 'APP_USR-publica-123456', chave: 'APP_USR-chave-1234567890' }; const estado = async (d) => (await l.D('PUT', '/conexoes/mercadopago', d)).estado; assert.equal(await estado(chaves), 'ok');
  l.f.eu = { tags: ['normal', 'test_user'] }; assert.equal(await estado(chaves), 'teste'); l.f.eu = { tags: ['normal'], nickname: 'LOJADAANA', email: 'ana@loja.com' }; assert.equal(await estado(chaves), 'ok', 'conta de verdade'); l.f.eu = null; assert.equal(await estado({ ...chaves, prova: true }), 'teste');
  assert.equal((await l.D('POST', '/conexoes/mercadopago/testar')).estado, 'teste', 'testar de novo não vira de verdade'); assert.match((await l.compra({ pagamento: 'cartao' })).erro, /como quer pagar/); assert.deepEqual([(await l.vai('GET', '/loja')).j.loja.pagamento].map((p) => [p.pix, p.cartao])[0], [false, false]);
  const o = (await l.vai('POST', '/pedidos', { repeticao: crypto.randomUUID(), nome: 'Dona', telefone: '11988887777', email: 'd@teste.com', documento: '529.982.247-25', entrega: 'retirada', pagamento: 'cartao', itens: [{ variante: l.v, quantidade: 1 }], totalVisto: 10000 }, l.dono)).j; assert.equal((await l.vai('POST', `/pedidos/${o.codigo}/pagar`, CARTAO)).s, 409, 'com o link, visitante não paga'); const r = await l.vai('POST', `/pedidos/${o.codigo}/pagar`, CARTAO, l.dono); assert.equal(r.j.pago, true); assert.equal(l.banco.um('SELECT teste FROM pedidos WHERE id = ?', o.numero).teste, 1);
});

test('pagar ao receber tem teto de unidades, e o dono muda', async (t) => {
  const l = await loja(t); const c = (n, x = {}) => l.compra({ itens: [{ variante: l.v, quantidade: n }], totalVisto: n * 10000, ...x }); assert.match((await c(11)).erro, /até 10 unidades/); assert.ok((await c(11, { pagamento: 'pix' })).codigo, 'pagando antes não tem teto'); assert.ok((await c(10)).codigo);
  await l.D('PUT', '/ajustes/pagamento', { pagamento: { quem: {}, entrega: true, entregaAte: 0 } }); assert.ok((await c(12)).codigo);
});

test('crédito não cresce sozinho: bônus só sobre dinheiro, prêmio por foto só em compra que paga', async (t) => {
  const l = await loja(t); await l.D('PUT', '/ajustes/trocas', { trocas: { ...l.banco.loja().trocas, bonus: 20 } }); const fim = async (o, pago) => { await l.chegou(o, pago); const id = await l.troca(o, 'credito'); return (await l.D('POST', `/trocas/${id}/terminar`, {})).credito; };
  const a = await fim(await l.compra(), true); assert.equal(a.valor, 12000); const q = await l.D('POST', '/produtos', { nome: 'Bota', preco: 12000, fotos: [], opcoes: [], variantes: [{ valores: [], estoque: 5 }] }); const o = await l.compra({ itens: [{ variante: q.variantes[0].id, quantidade: 1 }], vale: a.codigo, pagamento: 'credito', totalVisto: 0 }); assert.equal((await fim(o, false)).valor, 12000, 'sem bônus em cima de crédito');
  const { premioDe } = await import('../server/avaliacoes.mjs'); const p = (total, frete, minimo = null) => premioDe({ avaliar: { premio: 2000, minimo } }, { total, frete }); assert.deepEqual([p(100, 0), p(9999, 0), p(10000, 0), p(10500, 1000), p(100, 0, 0), p(6000, 0, 5000)], [0, 0, 2000, 0, 2000, 2000]);
});

test('ninguém segura o estoque para sempre renovando o prazo do pedido', async (t) => {
  let anda = 0; const l = await loja(t, { agora: () => Date.now() + anda }); const o = await l.compra({ pagamento: 'pix', itens: [{ variante: l.v, quantidade: 50 }], totalVisto: 500000 }); assert.ok(o.codigo); const fim = l.banco.um('SELECT vence_em AS n FROM pedidos WHERE id = ?', o.numero).n;
  assert.equal((await l.compra()).faltas?.[0].restam, 0, 'levou tudo'); anda = fim - Date.now() - 5 * 6e4; assert.equal((await l.vai('POST', `/pedidos/${o.codigo}/pagar`, { meio: 'pix' })).s, 200, 'quem deixou para o fim ainda paga');
  for (let i = 0; i < 6; i += 1) { anda += 30 * 6e4; await l.vai('POST', `/pedidos/${o.codigo}/pagar`, i % 2 ? { meio: 'pix' } : { meio: 'cartao', cartao: { ...CARTAO.cartao, token: 'tokenruimtokenruim' } }); }
  assert.ok(l.banco.um('SELECT vence_em AS n FROM pedidos WHERE id = ?', o.numero).n <= fim + 36e5 + 1000, 'o prazo não anda para sempre'); await l.app.locals.pagamentos.vigiar(); assert.equal(l.banco.um('SELECT etapa FROM pedidos WHERE id = ?', o.numero).etapa, 'cancelado'); assert.equal(l.banco.um('SELECT estoque FROM variantes WHERE id = ?', l.v).estoque, 50, 'o estoque voltou');
});

test('a loja não serve para testar cartão roubado', async (t) => {
  const l = await loja(t); const ruim = { meio: 'cartao', cartao: { ...CARTAO.cartao, token: 'tokenruimtokenruim' } }; const cobrou = () => l.f.chamadas.length; const o = await l.compra({ pagamento: 'cartao' });
  for (let i = 0; i < 8; i += 1) await l.vai('POST', `/pedidos/${o.codigo}/pagar`, ruim); let n = l.f.pagos.size; const r = await l.vai('POST', `/pedidos/${o.codigo}/pagar`, ruim); assert.equal(r.s, 409, 'trocando de endereço de internet, o pedido trava'); assert.equal(l.f.pagos.size, n); assert.equal((await l.vai('POST', `/pedidos/${o.codigo}/pagar`, { meio: 'pix' })).s, 200, 'no Pix continua');
  n = l.f.pagos.size; for (let k = 0; k < 4; k += 1) { const p = await l.compra({ pagamento: 'cartao' }); for (let i = 0; i < 4; i += 1) await l.vai('POST', `/pedidos/${p.codigo}/pagar`, ruim, '', '7.7.7.7'); } assert.ok(l.f.pagos.size - n <= 10, `do mesmo lugar passaram ${l.f.pagos.size - n}`);
});

test('trocar a chave de teste pela de verdade não prende o pedido nem o estoque', async (t) => {
  let anda = 0; const l = await loja(t, { agora: () => Date.now() + anda }); const chaves = { publica: 'APP_USR-publica-123456', chave: 'APP_USR-chave-1234567890' }; await l.D('PUT', '/conexoes/mercadopago', { ...chaves, prova: true });
  const o = (await l.vai('POST', '/pedidos', { repeticao: crypto.randomUUID(), nome: 'Dona', telefone: '11988887777', email: 'd@teste.com', documento: '529.982.247-25', entrega: 'retirada', pagamento: 'pix', itens: [{ variante: l.v, quantidade: 5 }], totalVisto: 50000 }, l.dono)).j; assert.equal((await l.vai('POST', `/pedidos/${o.codigo}/pagar`, { meio: 'pix' }, l.dono)).s, 200);
  l.f.pagos.clear(); await l.D('PUT', '/conexoes/mercadopago', { ...chaves, chave: 'APP_USR-outra-1234567890' }); anda = 3 * 864e5; await l.app.locals.pagamentos.vigiar(); assert.equal(l.banco.um('SELECT etapa FROM pedidos WHERE id = ?', o.numero).etapa, 'cancelado'); assert.equal(l.banco.um('SELECT estoque FROM variantes WHERE id = ?', l.v).estoque, 50);
});

test('cartão em análise espera o banco: não cancela em um dia, não cobra de novo e não manda "falta pagar"', async (t) => {
  let anda = 0; const l = await loja(t, { agora: () => Date.now() + anda }); const passa = async (dias) => { anda = dias * 864e5; await l.app.locals.pagamentos.vigiar(); }; const etapa = (o) => l.banco.um('SELECT etapa, pago_em FROM pedidos WHERE id = ?', o.numero); const la = (o) => l.f.pagos.get(l.banco.um('SELECT externo FROM pagamentos WHERE pedido_id = ?', o.numero).externo);
  const manda = async () => { const o = await l.compra({ pagamento: 'cartao' }); const r = await l.vai('POST', `/pedidos/${o.codigo}/pagar`, { meio: 'cartao', cartao: { ...CARTAO.cartao, token: 'tokenanalisetoken' } }); assert.equal(r.j.cobranca.estado, 'aberto'); return o; }; const a = await manda(); const b = await manda();
  await passa(2); assert.equal(etapa(a).etapa, 'novo', 'o banco ainda pode aprovar'); la(a).status = 'approved'; await passa(2.1); assert.ok(etapa(a).pago_em, 'aprovou depois e valeu');
  la(b).status = 'pending'; await passa(5); assert.equal(etapa(b).etapa, 'cancelado', 'não fica preso para sempre'); await l.app.locals.tarefas.rodar(); assert.ok(!l.cartas.some((c) => /Falta só pagar/.test(c.subject)));
});

test('medição: um link não troca o código da loja pelo de outra pessoa', async (t) => {
  const l = await loja(t); const r = await l.vai('GET', '/../medir?ga=G-LADRAO123&fb=666&tt=LADRAO'); assert.ok(!/LADRAO|666/.test(r.x)); const js = fs.readFileSync(new URL('../public/medir.js', import.meta.url), 'utf8'); assert.ok(!/q\.get\('(ga|fb|tt)'\)/.test(js)); assert.match(js, /window\.parent === window/);
});

test('quem não vê telefone, CPF e e-mail também não descobre procurando por eles', async (t) => {
  const l = await loja(t); const x = await l.equipe(true, ['valores']); const y = await l.equipe(true, ['valores', 'contato']); const o = await l.compra(); await l.D('POST', `/pedidos/${o.numero}/pago`, {});
  for (const q of ['11988887777', '98888', 'ana@teste.com', 'ana@', '52998224725']) { for (const [cargo, n] of [[x, 0], [y, 1]]) { const p = await l.vai('GET', `/painel/pedidos?q=${encodeURIComponent(q)}`, undefined, cargo); assert.equal(p.j.total, n, `pedidos ${q}`); } assert.equal((await l.vai('GET', `/painel/clientes?q=${encodeURIComponent(q)}`, undefined, x)).j.total, 0, `clientes ${q}`); assert.ok(!JSON.stringify((await l.vai('GET', `/painel/procurar?q=${encodeURIComponent(q)}`, undefined, x)).j).includes('Ana Lima')); }
  assert.equal((await l.vai('GET', '/painel/pedidos?q=Ana', undefined, x)).j.total, 1); assert.equal((await l.vai('GET', '/painel/clientes?q=Ana', undefined, x)).j.total, 1);
});

test('foto que não é texto é recusada em toda parte, e a página do produto continua abrindo', async (t) => {
  const l = await loja(t); const o = await l.compra(); await l.chegou(o); const falsa = [[`${'a'.repeat(32)}.jpg`]]; const v = await l.vai('POST', `/pedidos/${o.codigo}/avaliar`, { produto: l.p.id, nota: 5, texto: 'bom', fotos: falsa }); assert.equal(v.s, 400, v.x);
  const a = (await l.vai('GET', `/pedidos/${o.codigo}/troca`)).j; assert.equal((await l.vai('POST', `/pedidos/${o.codigo}/trocas`, { motivo: 'defeito', texto: 'x', quer: 'credito', fotos: falsa, itens: a.itens.map((i) => ({ id: i.id, quantidade: 1 })) })).s, 400);
  assert.equal((await l.vai('POST', '/painel/colecoes', { nome: 'X', foto: falsa[0], produtos: [] }, l.dono)).s, 400); assert.equal((await l.vai('PUT', `/painel/produtos/${l.p.id}`, { ...l.p, fotos: [{ arquivo: falsa[0] }] }, l.dono)).s, 400); assert.equal((await l.vai('PUT', `/painel/produtos/${l.p.id}`, { ...l.p, ficha: { constructor: ['x'] } }, l.dono)).s, 400);
});

test('faltou um produto e virou crédito: cancelar depois não paga duas vezes', async (t) => {
  for (const gasta of [false, true]) {
    const l = await loja(t); const o = await l.compra({ pagamento: 'cartao', itens: [{ variante: l.v, quantidade: 2 }], totalVisto: 20000 }); assert.equal((await l.vai('POST', `/pedidos/${o.codigo}/pagar`, CARTAO)).s, 200); const i = l.banco.um('SELECT id FROM pedido_itens WHERE pedido_id = ?', o.numero).id;
    await l.D('POST', `/pedidos/${o.numero}/faltou`, { item: i, quantidade: 1, como: 'credito' }); const vale = l.banco.um('SELECT * FROM vales'); assert.equal(vale.valor, 10000); assert.equal(vale.pedido_id, o.numero);
    if (gasta) { const n = await l.compra({ vale: vale.codigo, pagamento: 'entrega', totalVisto: 0 }); assert.equal(n.total, 0, JSON.stringify(n)); }
    await l.D('POST', `/pedidos/${o.numero}/cancelado`, {}); const volta = l.banco.um('SELECT COALESCE(SUM(valor), 0) AS n FROM devolucoes').n; assert.equal(volta, gasta ? 10000 : 20000); assert.equal(l.banco.um('SELECT valor FROM vales WHERE id = ?', vale.id).valor, gasta ? 10000 : 0);
  }
});

test('ninguém prende o estoque abrindo pedido atrás de pedido sem pagar', async (t) => {
  const l = await loja(t); const s = []; const pede = (n, de) => l.vai('POST', '/pedidos', { repeticao: crypto.randomUUID(), nome: 'Ana', telefone: '11988887777', email: `a${n}@teste.com`, documento: '', entrega: 'retirada', pagamento: 'entrega', itens: [{ variante: l.v, quantidade: 1 }], totalVisto: 10000 }, '', de);
  for (let i = 0; i < 6; i += 1) s.push((await l.vai('POST', '/pedidos', { repeticao: crypto.randomUUID(), nome: 'Ana', telefone: '11988887777', email: 'ana@teste.com', documento: '529.982.247-25', entrega: 'retirada', pagamento: 'pix', itens: [{ variante: l.v, quantidade: 1 }], totalVisto: 10000 })).s); assert.deepEqual(s, [201, 201, 201, 201, 201, 409]);
  let fim; for (let i = 0; i < 16; i += 1) fim = (await pede(i, '7.7.7.7')).s; assert.equal(fim, 429, 'mesmo lugar, e-mails diferentes'); assert.equal((await pede(99, '7.7.7.8')).s, 201, 'outro lugar compra normal');
});

test('crédito e e-mail da ficha são de quem pagou, não de quem usou o telefone de outro', async (t) => {
  const l = await loja(t); const o = await l.compra(); await l.chegou(o); await l.compra({ nome: 'Ladrao', email: 'ladrao@teste.com', documento: '111.444.777-35' }); await l.D('POST', '/clientes/11988887777/credito', { valor: 5000, motivo: 'Agrado' }); assert.equal(l.banco.um('SELECT email FROM vales').email, 'ana@teste.com');
  const f = await l.D('GET', '/clientes/11988887777'); assert.equal(f.emails[0], 'ana@teste.com'); assert.deepEqual(f.creditos, [{ saldo: 5000 }], 'a ficha não mostra o código');
});

test('avaliação que a loja tirou não volta sozinha, e publicar confere o que foi lido', async (t) => {
  const l = await loja(t); await l.D('PUT', '/ajustes/avaliar', { avaliar: { ...l.banco.loja().avaliar, liga: true, sozinha: true } }); const o = await l.compra(); await l.chegou(o); const da = (texto) => l.vai('POST', `/pedidos/${o.codigo}/avaliar`, { produto: l.p.id, nota: 1, texto, fotos: [] }); assert.equal((await da('um')).s, 200); const a = l.banco.um('SELECT * FROM avaliacoes'); assert.equal(a.estado, 'publicada');
  await l.D('PUT', `/avaliacoes/${a.id}`, { estado: 'escondida' }); await da('dois'); assert.equal(l.banco.um('SELECT estado FROM avaliacoes').estado, 'nova'); assert.equal((await l.vai('PUT', `/painel/avaliacoes/${a.id}`, { estado: 'publicada', vista: 1 }, l.dono)).s, 409); assert.equal((await l.vai('PUT', `/painel/avaliacoes/${a.id}`, { estado: 'publicada', vista: l.banco.um('SELECT criada FROM avaliacoes').criada }, l.dono)).s, 200);
});

test('chave guardada não vai para um endereço novo, e http só para dentro de casa', async (t) => {
  const l = await loja(t); const r = await l.vai('PUT', '/painel/conexoes/email', { endereco: 'loja@gmail.com', servidor: 'smtp.ladrao.com' }, l.dono); assert.ok(r.s === 400 || l.banco.um("SELECT 1 FROM conexoes WHERE id = 'email'"), r.x); const { arrumarEndereco } = await import('../server/conexoes/endereco.mjs');
  for (const e of ['http://[2001:db8::5]', 'http://10.exemplo.com', 'http://loja.com.br']) assert.throws(() => arrumarEndereco(e, 'X'), /https/, e); for (const e of ['localhost:4180', '192.168.0.9:80', 'http://[::1]:3000', 'http://casa.local']) assert.equal(arrumarEndereco(e, 'X').protocol, 'http:', e);
  await l.D('PUT', '/conexoes/email', { endereco: 'loja@empresa.com.br', senha: 'segredo-da-loja', servidor: 'smtp.empresa.com.br' }); const m = await l.vai('PUT', '/painel/conexoes/email', { endereco: 'loja@empresa.com.br', senha: '', servidor: 'smtp.ladrao.com' }, l.dono); assert.equal(m.s, 400); assert.match(m.j.erro, /mudou/); await l.D('PUT', '/conexoes/email', { endereco: 'loja@empresa.com.br', senha: '', servidor: 'smtp.empresa.com.br' });
});

test('a loja não vira carteiro de ninguém, e quem pediu para parar não recebe', async (t) => {
  const l = await loja(t); await l.D('POST', '/produtos', { nome: 'Outro', preco: 5000, fotos: [], opcoes: [], variantes: [{ valores: [], estoque: 0 }] }); const v = l.banco.um('SELECT id FROM variantes ORDER BY id DESC LIMIT 1').id; const s = []; for (let i = 0; i < 10; i += 1) s.push((await l.vai('POST', '/espera', { email: `p${i}@x.com`, variante: v }, '', '5.5.5.5')).s); assert.equal(s.filter((x) => x === 200).length, 8);
  l.banco.faz('INSERT INTO silencio (email, quando) VALUES (?, 1)', 'calada@x.com'); assert.equal((await l.vai('POST', '/espera', { email: 'calada@x.com', variante: v })).s, 409); const k = l.banco.um("SELECT codigo FROM esperas WHERE email = 'p1@x.com'").codigo; assert.equal((await l.vai('POST', `/parar/${k}`, {})).s, 200); assert.ok(!l.banco.um("SELECT 1 FROM esperas WHERE email = 'p1@x.com'"));
  for (const e of ['a<b@x.com', '"a"@x.com', 'a,b@x.com', 'a?cc=b@x.com', 'a|b@x.com']) assert.equal((await l.vai('POST', '/novidades', { email: e }, '', `6.6.${e.length}.${e.charCodeAt(1)}`)).s, 400, e);
  const o = await l.compra({ nome: 'www.golpe.com ganhe' }); await new Promise((r) => { setTimeout(r, 50); }); await l.app.locals.tarefas?.rodar?.(); assert.ok(o.numero); assert.ok(!l.cartas.some((c) => /golpe\.com/.test(`${c.text}${c.html}`)));
});

test('separação imprime a folha, mas não recebe preço nem telefone pela tela; sem a permissão, nem na folha', async (t) => {
  const l = await loja(t); const o = await l.compra(); const sem = await l.equipe({ pedidos: 1, envio: 2 }); const com = await l.equipe({ pedidos: 1, envio: 2 }, ['folha']); const f = async (c) => (await l.vai('GET', `/painel/etiquetas/papel?pedidos=${o.numero}`, undefined, c)).x;
  const [a, b] = [await f(sem), await f(com)]; assert.ok(!/98888-?7777/.test(a) && !/100,00/.test(a), 'sem a permissão'); assert.ok(/98888-?7777/.test(b) && /100,00/.test(b), 'com a permissão');
  const antigo = l.banco.faz("INSERT INTO cargos (nome, cor, pode, criado_em) VALUES ('Antigo', '#000000', ?, 1)", JSON.stringify({ areas: { envio: 2 }, extras: [] })).lastInsertRowid; l.banco.faz("DELETE FROM config WHERE chave = 'cargos-folha'"); const { criarCargos } = await import('../server/cargos.mjs'); criarCargos(l.banco); criarCargos(l.banco); assert.deepEqual(JSON.parse(l.banco.um('SELECT pode FROM cargos WHERE id = ?', antigo).pode).extras, ['folha'], 'quem já imprimia continua');
});

test('CEP de um estado com endereço de outro não passa, e prazo absurdo não prende a loja', async (t) => {
  const l = await loja(t); await l.D('PUT', '/ajustes/entregas', { entregas: [{ id: 'casa', nome: 'Entrega', preco: 0, endereco: true, gratisAcima: null }] }); const end = { cep: '01310-100', rua: 'Rua A', numero: '1', complemento: '', bairro: 'Centro', cidade: 'Manaus', uf: 'AM' }; const r = await l.compra({ entrega: 'casa', endereco: end }); assert.match(r.erro ?? '', /CEP/); assert.ok((await l.compra({ entrega: 'casa', endereco: { ...end, cidade: 'São Paulo', uf: 'SP' } })).numero);
  const { promessa } = await import('../compartilhado/prazo.mjs'); const t0 = Date.now(); promessa({ horarios: [] }, { dias: 1e12, preparo: -5 }); promessa({ horarios: [] }, { dias: NaN }); assert.ok(Date.now() - t0 < 1000);
});

test('parcela longa recusada pelo Mercado Pago: diz o motivo, some da lista dos próximos e volta em 30 dias', async (t) => {
  let anda = 0; const l = await loja(t, { agora: () => Date.now() + anda }); l.f.maximo = 11; const paga = (o, n) => l.vai('POST', `/pedidos/${o.codigo}/pagar`, { meio: 'cartao', cartao: { ...CARTAO.cartao, bandeira: 'master', emissor: '12749', parcelas: n } }); const tetos = async () => (await l.vai('GET', '/loja')).j.loja.pagamento.noCartao.tetos;
  const o = await l.compra({ pagamento: 'cartao' }); let r = await paga(o, 18); assert.equal(r.s, 409); assert.match(r.j.erro, /18 vezes.*até 12/); assert.deepEqual(await tetos(), { 'master|12749': 12 }); r = await paga(o, 12); assert.match(r.j.erro, /até 11/); assert.deepEqual((await l.vai('GET', `/pedidos/${o.codigo}`)).j.jeitos.find((x) => x.meio === 'cartao').tetos, { 'master|12749': 11 });
  assert.equal((await paga(o, 11)).s, 200); assert.ok(l.banco.um('SELECT pago_em FROM pedidos WHERE id = ?', o.numero).pago_em); assert.equal(JSON.parse(l.banco.um("SELECT dados FROM pagamentos WHERE estado = 'pago'").dados).parcelas, 11);
  l.f.maximo = 1; const p = await l.compra({ pagamento: 'cartao' }); assert.match((await paga(p, 3)).j.erro, /até 2/); assert.deepEqual(await tetos(), { 'master|12749': 11 }, 'recusa em poucas vezes não encurta a lista de ninguém'); anda = 31 * 864e5; assert.deepEqual(await tetos(), {});
});

test('emblema da conta: novo até abrir, volta quando a loja mexe, e ninguém apaga o do outro', async (t) => {
  const l = await loja(t); const entra = async (email) => { const v = l.navegador(); await v('POST', '/conta/codigo', { email }); const codigo = l.cartas.at(-1).text.match(/\b\d{6}\b/)[0]; const c = (await v('POST', '/conta/entrar', { email, codigo })).c; return (m, u, d) => v(m, u, d, c); };
  const o = await l.compra(); const ana = await entra('ana@teste.com'); const bia = await entra('bia@teste.com'); const selo = async () => (await ana('GET', '/conta')).j.conta.pedidos[0].selo; assert.equal(await selo(), 'novo'); await bia('POST', '/conta/viu', { codigo: o.codigo }); assert.equal(await selo(), 'novo'); assert.equal((await l.vai('POST', '/conta/viu', { codigo: o.codigo })).s, 401);
  assert.equal((await ana('POST', '/conta/viu', { codigo: o.codigo })).j.conta.pedidos[0].selo, null); await new Promise((r) => { setTimeout(r, 5); }); await l.D('POST', `/pedidos/${o.numero}/separado`, {}); assert.equal(await selo(), null, 'trabalho de dentro não avisa'); await l.D('POST', `/pedidos/${o.numero}/pago`, {}); assert.equal(await selo(), 'mudou'); await ana('POST', '/conta/viu', { codigo: o.codigo }); await new Promise((r) => { setTimeout(r, 5); }); await l.D('POST', `/pedidos/${o.numero}/enviado`, {}); assert.equal(await selo(), 'mudou');
  const p = (await l.vai('GET', `/pedidos/${o.codigo}`)).j; assert.ok(p.datas.pago && p.datas.enviado); assert.equal(p.datas.entregue, null); assert.ok(!('visto_em' in p));
});

test('arquivo de versão antiga responde 404 sem ficar guardado no navegador', async (t) => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'dist-')); fs.mkdirSync(path.join(pasta, 'assets')); fs.writeFileSync(path.join(pasta, 'index.html'), '<title>Loja</title>'); fs.writeFileSync(path.join(pasta, 'assets/a.js'), '1'); t.after(() => fs.rmSync(pasta, { recursive: true, force: true })); const l = await loja(t, { dist: pasta });
  const r = await l.vai('GET', '/../assets/velho.js'); assert.equal(r.s, 404); assert.equal((await l.vai('GET', '/../assets/a.js')).s, 200);
});

test('sem juros é de verdade: o cliente paga o preço, a loja paga o juro, e a devolução fecha', async (t) => {
  const l = await loja(t); l.f.comTotal = true; await l.D('PUT', '/ajustes/regras', { regras: { ...l.banco.loja().regras, parcelas: 6, parcelaMin: 1500 } }); const paga = (o, n, semJuros) => l.vai('POST', `/pedidos/${o.codigo}/pagar`, { meio: 'cartao', cartao: { ...CARTAO.cartao, emissor: '25', parcelas: n, semJuros } }); const doPedido = (o) => { const x = l.banco.um('SELECT * FROM pagamentos WHERE pedido_id = ? ORDER BY id DESC LIMIT 1', o.numero); return { ...x, dados: JSON.parse(x.dados) }; };
  const o = await l.compra({ pagamento: 'cartao' }); assert.equal((await paga(o, 6, true)).s, 200); let p = doPedido(o); assert.equal(p.valor, 10000); assert.ok(p.dados.base < 9000); assert.ok(p.dados.pagou <= 10000 && p.dados.pagou >= 9994, String(p.dados.pagou)); assert.ok(p.taxa > 1000, 'o juro conta como custo da venda');
  await l.D('POST', `/pedidos/${o.numero}/devolver`, { valor: 5000 }); for (let i = 0; i < 20 && !l.banco.um('SELECT devolvido FROM pedidos WHERE id = ?', o.numero).devolvido; i += 1) { await l.app.locals.tarefas?.rodar?.(); await new Promise((r) => { setTimeout(r, 100); }); } const dev = l.banco.um('SELECT devolvido FROM pedidos WHERE id = ?', o.numero).devolvido; assert.ok(Math.abs(dev - 5000) <= 3, `voltou ${dev}`);
  const q = await l.compra({ pagamento: 'cartao' }); assert.equal((await paga(q, 10, true)).s, 409, 'prometeu fora da regra: não cobra'); assert.equal(l.banco.um('SELECT COUNT(*) AS n FROM pagamentos WHERE pedido_id = ?', q.numero).n, 0); assert.equal((await paga(q, 10, false)).s, 200); p = doPedido(q); assert.equal(p.dados.base, undefined); assert.equal(p.dados.pagou, 12000);
});

test('à vista com taxa a mais do Mercado Pago: a diferença volta sozinha e a próxima já sai no preço', async (t) => {
  const l = await loja(t); l.f.comTotal = true; l.f.aMais = 1.0099; const paga = async () => { const o = await l.compra({ pagamento: 'cartao' }); assert.equal((await l.vai('POST', `/pedidos/${o.codigo}/pagar`, CARTAO)).s, 200); const x = l.banco.um('SELECT * FROM pagamentos WHERE pedido_id = ?', o.numero); return { o, x, d: JSON.parse(x.dados), mp: l.f.pagos.get(x.externo) }; };
  const a = await paga(); assert.equal(a.d.troco, 99); assert.equal(Math.round(a.mp.transaction_amount_refunded * 100), 98); assert.equal(l.banco.um('SELECT devolvido FROM pedidos WHERE id = ?', a.o.numero).devolvido, 0, 'não é devolução do pedido');
  const b = await paga(); assert.equal(b.d.troco, undefined); assert.ok(Math.abs(b.d.pagou - 10000) <= 1); assert.equal(b.x.valor, 10000); assert.equal(b.mp.transaction_amount_refunded, 0);
});

test('cliente de mentira nunca recebe e-mail', async (t) => {
  const l = await loja(t); await l.vai('POST', '/conta/codigo', { email: 'cliente1@exemplo.com' }); assert.equal(l.cartas.length, 0); await l.vai('POST', '/conta/codigo', { email: 'ana@teste.com' }); assert.equal(l.cartas.length, 1);
});

test('Pix já aberto e o desconto muda: a tela mostra o que o QR cobra', async (t) => {
  const l = await loja(t); const o = await l.compra({ pagamento: 'pix' }); assert.equal((await l.vai('POST', `/pedidos/${o.codigo}/pagar`, { meio: 'pix' })).s, 200); const cobrado = l.banco.um('SELECT valor FROM pagamentos WHERE pedido_id = ?', o.numero).valor;
  await l.D('PUT', '/ajustes/regras', { regras: { ...l.banco.loja().regras, descontoPix: 20 } }); assert.equal(l.banco.loja().regras.descontoPix, 20); const v = await l.vai('GET', `/pedidos/${o.codigo}`); const pix = v.j.jeitos.find((x) => x.meio === 'pix'); assert.equal(pix.total, cobrado);
});

const jaLogado = async (l, nome, cargo) => { const email = `${nome.toLowerCase()}@l.com`; await l.D('POST', '/equipe', { nome, email, senha: 'senha-grande', cargo }); return (await l.vai('POST', '/entrar', { email, senha: 'senha-grande' })).c; };
const time = async (t) => { const l = await loja(t); const cargos = (await l.D('GET', '/equipe')).cargos; const [ate, sep] = [cargos[0].id, cargos[1].id]; const ana = await jaLogado(l, 'Ana', ate); const bia = await jaLogado(l, 'Bia', sep); const caio = await jaLogado(l, 'Caio', sep); const salas = async (c) => (await l.vai('GET', '/painel/conversas', undefined, c)).j; const com = async (c, nome) => (await salas(c)).find((s) => s.nome === nome).u; return { ...l, cargos, ana, bia, caio, salas, com }; };

test('conversa de duas pessoas: nem o dono, nem o colega, nem quem copiar o banco lê', async (t) => {
  const l = await time(t); const doBia = await l.com(l.ana, 'Bia'); const m = (await l.vai('POST', `/painel/conversas/${doBia}`, { texto: 'segredo-das-duas' }, l.ana)).j; const daAna = await l.com(l.bia, 'Ana');
  assert.equal((await l.vai('GET', `/painel/conversas/${daAna}`, undefined, l.bia)).j.mensagens[0].texto, 'segredo-das-duas'); assert.equal((await l.vai('GET', '/painel/tudo', undefined, l.bia)).j.equipe.conversas, 1);
  for (const [quem, c] of [['dono', l.dono], ['caio', l.caio]]) for (const u of ['tudo', 'conversas', 'conversas/todos', `conversas/${doBia}`, `conversas/${daAna}`, 'conversas/d:x', 'conversas/%25', `conversas/${doBia}?antes=99999`]) assert.ok(!(await l.vai('GET', `/painel/${u}`, undefined, c)).x.includes('segredo-das-duas'), `${quem} ${u}`);
  for (const c of [l.bia, l.dono, l.caio]) for (const s of [doBia, daAna, 'todos']) assert.ok((await l.vai('DELETE', `/painel/conversas/${s}/${m.id}`, undefined, c)).s >= 403); assert.ok(!JSON.stringify(l.banco.todos('SELECT * FROM equipe_mensagens')).includes('segredo'));
  assert.equal((await l.vai('DELETE', `/painel/conversas/${doBia}/${m.id}`, undefined, l.ana)).s, 200); assert.equal((await l.vai('GET', `/painel/conversas/${daAna}`, undefined, l.bia)).j.mensagens[0].apagada, true);
});

test('sala do cargo é só de quem tem o cargo e do dono, e quem entra depois não herda a conversa de quem saiu', async (t) => {
  const l = await time(t); const sep = await l.com(l.bia, l.cargos[1].nome); await l.vai('POST', `/painel/conversas/${sep}`, { texto: 'so separacao' }, l.bia); assert.equal((await l.vai('GET', `/painel/conversas/${sep}`, undefined, l.ana)).s, 404); assert.equal((await l.vai('GET', `/painel/conversas/${sep}`, undefined, l.dono)).j.mensagens.length, 1);
  await l.vai('POST', `/painel/conversas/${await l.com(l.ana, 'Caio')}`, { texto: 'coisa nossa' }, l.ana); const id = l.banco.um("SELECT id FROM contas WHERE nome = 'Caio'").id; await l.D('DELETE', `/equipe/${id}`); const novo = await jaLogado(l, 'Davi', l.cargos[1].id); assert.equal(l.banco.um("SELECT id FROM contas WHERE nome = 'Davi'").id, id, 'o número da conta volta a ser usado');
  assert.ok(!(await l.vai('GET', '/painel/conversas', undefined, novo)).x.includes('coisa nossa')); const saiu = (await l.salas(l.ana)).find((s) => s.nome === 'Alguém que saiu'); assert.equal(saiu.escreve, false); assert.equal((await l.vai('POST', `/painel/conversas/${saiu.u}`, { texto: 'oi' }, l.ana)).s, 409);
});

test('mensagem: vazia, enorme, em excesso ou velha demais para apagar', async (t) => {
  const l = await time(t); assert.equal((await l.vai('POST', '/painel/conversas/todos', { texto: '   ' }, l.ana)).s, 400); assert.equal((await l.vai('POST', '/painel/conversas/todos', { texto: 'x'.repeat(4001) }, l.ana)).s, 400); const m = (await l.vai('POST', '/painel/conversas/todos', { texto: 'velha' }, l.ana)).j; l.banco.faz('UPDATE equipe_mensagens SET quando = quando - 1000000 WHERE id = ?', m.id); assert.equal((await l.vai('DELETE', `/painel/conversas/todos/${m.id}`, undefined, l.ana)).s, 409);
  const r = []; for (let i = 0; i < 45; i += 1) r.push((await l.vai('POST', '/painel/conversas/todos', { texto: `n${i}` }, l.ana)).s); assert.ok(r.includes(429)); assert.equal((await l.vai('POST', '/painel/conversas/todos/vi', { ate: 1e9 }, l.bia)).s, 200); await l.vai('POST', '/painel/conversas/todos', { texto: 'depois' }, l.caio); assert.equal((await l.vai('GET', '/painel/tudo', undefined, l.bia)).j.equipe.conversas, 1, 'marcar um número lá na frente não esconde a próxima');
});

test('mural: só escreve quem cuida da equipe, e aviso de um cargo não vaza para outro', async (t) => {
  const l = await time(t); assert.equal((await l.vai('POST', '/painel/mural', { titulo: 'x' }, l.ana)).s, 403); const g = (await l.D('GET', '/mural')).cargos.find((c) => c.nome === l.cargos[1].nome); const a = await l.D('POST', '/mural', { titulo: 'so-da-separacao', ciencia: true, para: g.k });
  for (const u of ['mural', 'tudo']) assert.ok(!(await l.vai('GET', `/painel/${u}`, undefined, l.ana)).x.includes('so-da-separacao')); assert.equal((await l.vai('POST', `/painel/mural/${a.id}/ler`, {}, l.ana)).s, 404); assert.equal((await l.vai('GET', '/painel/tudo', undefined, l.bia)).j.equipe.mural, 1); const v = (await l.vai('GET', '/painel/mural', undefined, l.bia)).j.avisos[0]; assert.equal(v.leu, null, 'quem não cuida não vê quem deixou de ler');
  await l.vai('POST', `/painel/mural/${a.id}/ler`, {}, l.bia); assert.equal((await l.vai('GET', '/painel/tudo', undefined, l.bia)).j.equipe.mural, 0); const d = (await l.D('GET', '/mural')).avisos[0].leu; assert.deepEqual(d.map((p) => [p.nome, p.leu]), [['Bia', true], ['Caio', false]]); for (const f of ['tirar', 'fixar']) assert.equal((await l.vai('POST', `/painel/mural/${a.id}/${f}`, {}, l.bia)).s, 403);
});

test('calendário: folga só quem cuida lança, ninguém responde nem cancela pelo outro, e horário novo pergunta de novo', async (t) => {
  const l = await time(t); const a = await l.D('GET', '/agenda?de=2027-01-01&ate=2027-01-31'); const k = (n) => a.pessoas.find((p) => p.nome === n).k; const ev = { tipo: 'reuniao', titulo: 'Metas', dia: '2027-01-05', das: '09:00', as: '10:00', pessoas: [k('Bia')] }; assert.equal((await l.vai('POST', '/painel/agenda', { ...ev, tipo: 'folga' }, l.ana)).s, 403);
  const { id } = (await l.vai('POST', '/painel/agenda', ev, l.ana)).j; assert.equal((await l.vai('POST', `/painel/agenda/${id}/responder`, { resposta: 'vou' }, l.caio)).s, 403); for (const [m, u, d] of [['POST', `${id}/cancelar`, {}], ['PUT', id, ev]]) assert.equal((await l.vai(m, `/painel/agenda/${u}`, d, l.bia)).s, 403);
  assert.equal((await l.vai('GET', '/painel/tudo', undefined, l.bia)).j.equipe.convites, 1); await l.vai('POST', `/painel/agenda/${id}/responder`, { resposta: 'vou' }, l.bia); await l.D('POST', '/agenda', { tipo: 'folga', dia: '2027-01-05', pessoas: [k('Bia')] }); assert.equal((await l.vai('POST', '/painel/agenda/conflitos', { ...ev, id }, l.ana)).j[0].tipo, 'folga');
  await l.vai('PUT', `/painel/agenda/${id}`, { ...ev, titulo: 'Metas do mês' }, l.ana); const minha = async () => (await l.vai('GET', `/painel/agenda/${id}`, undefined, l.bia)).j.minha; assert.equal(await minha(), 'vou'); await l.vai('PUT', `/painel/agenda/${id}`, { ...ev, das: '11:00', as: '12:00' }, l.ana); assert.equal(await minha(), 'espera');
  for (const d of [{ dia: '2027-02-30' }, { das: '10:00', as: '09:00' }, { das: '25:00' }, { pessoas: ['inventada'] }, { vezes: 999 }, { tipo: 'constructor' }]) assert.equal((await l.vai('POST', '/painel/agenda', { ...ev, ...d }, l.ana)).s, 400, JSON.stringify(d));
  const s = (await l.vai('POST', '/painel/agenda', { ...ev, dia: '2027-01-06', vezes: 4 }, l.ana)).j; await l.vai('POST', `/painel/agenda/${s.id + 1}/cancelar`, { todos: true }, l.ana); assert.equal(l.banco.um("SELECT COUNT(*) AS n FROM equipe_eventos WHERE serie <> '' AND cancelado_em IS NULL").n, 1, 'cancela aquele e os próximos, não o que já passou');
});
