import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { criarApp } from '../server/app.mjs';
import { abrirBanco } from '../server/banco.mjs';

/** Um ZapFlow e um PomboFlow em miniatura, com as respostas dos de verdade. */
const Z = { pedidos: new Map(), avisos: [], mexidos: [], sacolas: new Map(), produtos: null, vezes: 0, zap: true, fora: false, escopo: true, novo: true }; const P = { contatos: new Map(), cartas: [], fora: false, escopo: true, treino: false };
const json = (c, s = 200) => new Response(JSON.stringify(c), { status: s });
const buscar = async (url, o = {}) => {
  const u = new URL(url); const m = o.method || 'GET'; const c = o.body ? JSON.parse(o.body) : null; const chave = o.headers.authorization;
  if (u.port === '4180') {
    if (Z.fora) throw new Error('sem rede'); if (!Z.novo) return new Response('<html>', { status: 404 }); if (chave !== `Bearer zf_${'a'.repeat(40)}`) return json({ error: 'Chave inválida.' }, 401); if (!Z.escopo) return json({ error: 'Só lê.', code: 'KEY_SCOPE' }, 403); const r = u.pathname.replace('/api/v1/store', '');
    if (r === '') return json({ ok: true, store: true, version: 1, whatsapp: Z.zap }); if (r === '/commands') return json({ commands: (Z.ordens ?? []).splice(0) }); if (r.startsWith('/commands/')) { Z.respostas.push({ id: r.split('/')[2], ...c }); return json({ ok: true }); }
    if (r === '/orders') return json({ orders: Z.mexidos });
    if (r === '/messages') { if (!Z.zap) return json({ sent: false, reason: 'WhatsApp desligado.' }); Z.avisos.push(c); return json({ sent: true, contact_id: 'c1' }); }
    if (r === '/catalog') { Z.produtos = c; Z.vezes += 1; return json({ products: c.products.length }); } if (r === '/conversations') return json({ contact_id: `c-${c.customer.phone}` }); if (r.startsWith('/carts/')) { Z.vezes += 1; if (c.open === false) Z.sacolas.delete(r.slice(7)); else Z.sacolas.set(r.slice(7), c); return json({ open: c.open }); }
    const id = r.split('/')[2]; const ja = Z.pedidos.get(id); if (!ja && c.stage === 'cancelado') return json({ created: false, ignored: true }); Z.pedidos.set(id, { ...c, vezes: (ja?.vezes ?? 0) + 1 }); return json({ created: !ja, ref: id, order_id: `o${id}`, contact_id: 'c1', stage: c.stage, store_stage: c.stage });
  }
  if (P.fora) throw new Error('sem rede'); if (!P.escopo && (m !== 'GET' || u.pathname.includes('contacts'))) return json({ statusCode: 403, name: 'restricted_api_key', message: 'Sem permissão.' }, 403); const r = u.pathname.replace('/api/v1', '');
  if (r === '/senders') return json({ data: [{ id: 'r1', name: 'Loja', email: 'oi@loja.com', default: true, type: P.treino ? 'practice' : 'smtp' }] });
  if (r === '/emails') { if (!c.subject) return json({ statusCode: 422, name: 'validation_error', message: 'Falta o assunto.' }, 422); const k = o.headers['idempotency-key']; if (P.cartas.some((x) => x.k === k)) return json({ statusCode: 409, name: 'invalid_idempotent_request', message: 'Outro conteúdo.' }, 409); P.cartas.push({ k, ...c }); return json({ id: 'e1' }); }
  if (r === '/contacts' && m === 'GET') return json({ data: [...P.contatos.values()].filter((x) => x.email.includes(u.searchParams.get('search'))) });
  if (r === '/contacts') { const x = { id: `k${P.contatos.size + 1}`, unsubscribed: false, ...c }; P.contatos.set(x.id, x); return json(x); }
  const x = P.contatos.get(r.split('/')[2]); Object.assign(x, c); return json(x);
};

let base; let srv; let banco; let pasta; let app; let cookie = ''; let ip = 1; let camisa;
const vai = async (m, u, c, { ck = cookie, cab = {} } = {}) => { const r = await fetch(base + u, { method: m, headers: { 'x-loja': '1', cookie: ck, ...(c === undefined ? {} : { 'content-type': 'application/json' }), ...cab }, body: c === undefined ? undefined : JSON.stringify(c) }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j, r }; };
const painel = async (m, u, c) => { const r = await vai(m, `/api/painel${u}`, c); assert.ok(r.s < 300, JSON.stringify(r.j)); return r.j; };
const compra = async (x = {}) => { const r = await vai('POST', '/api/pedidos', { repeticao: crypto.randomUUID(), nome: 'Ana Lima', telefone: '(11) 98888-7777', email: 'ana@teste.com', entrega: 'retirada', pagamento: 'entrega', itens: [{ variante: camisa, quantidade: 1 }], totalVisto: 5000, ...x }, { ck: '', cab: { 'x-forwarded-for': `200.1.1.${ip += 1}` } }); assert.equal(r.s, 201, JSON.stringify(r.j)); return r.j; };
const roda = async () => { for (let i = 0; i < 4; i += 1) await app.locals.tarefas.rodar(); }; const ligar = (id, d) => vai('PUT', `/api/painel/conexoes/${id}`, d);
const ZAP = { endereco: 'http://localhost:4180/?tab=mesa', chave: `zf_${'a'.repeat(40)}` }; const POMBO = { endereco: 'http://localhost:4290', chave: 'ct_abcdefghijklmnop', emails: 'sim', remetente: '' };

before(async () => {
  pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'parceiros-')); banco = abrirBanco(pasta); app = criarApp(banco, { buscar }); await new Promise((ok) => { srv = app.listen(0, '127.0.0.1', ok); }); base = `http://127.0.0.1:${srv.address().port}`;
  const r = await vai('POST', '/api/comecar', { nome: 'Dona', email: 'dona@loja.com', senha: 'senha-grande', loja: 'Passo', tipo: 'calcados', exemplos: true, codigo: app.locals.codigo }); [cookie] = r.r.headers.get('set-cookie').split(';');
  await painel('PUT', '/ajustes/pagamento', { pagamento: { entrega: true } }); camisa = (await painel('POST', '/produtos', { nome: 'Camisa', descricao: '', categoria: 'Blusas', preco: 5000, precoDe: null, opcoes: [], fotos: [], variantes: [{ valores: [], estoque: 50, preco: null }] })).variantes[0].id;
});
after(() => { srv.close(); banco.fechar(); fs.rmSync(pasta, { recursive: true, force: true }); });

test('ZapFlow: a recusa diz o que fazer, e a chave não viaja aberta pela internet', async () => {
  assert.match((await ligar('zapflow', { ...ZAP, endereco: 'http://zap.minhaloja.com.br' })).j.erro, /https/); assert.match((await ligar('zapflow', { ...ZAP, chave: 'errada' })).j.erro, /zf_/); assert.match((await ligar('zapflow', { ...ZAP, chave: `zf_${'b'.repeat(40)}` })).j.erro, /não aceitou/);
  Z.escopo = false; assert.match((await ligar('zapflow', ZAP)).j.erro, /Loja online/); Z.escopo = true; Z.novo = false; assert.match((await ligar('zapflow', ZAP)).j.erro, /Atualize/); Z.novo = true;
  const r = await ligar('zapflow', ZAP); assert.equal(r.j.estado, 'ok'); assert.equal(r.j.campos[0].valor, 'http://localhost:4180'); assert.equal((await painel('GET', '/tudo')).comZap, true);
});
test('ZapFlow: o pedido vai com o retrato de agora e acompanha cada passo', async () => {
  const p = await compra(); await roda(); const z = () => Z.pedidos.get(String(p.numero)); assert.deepEqual([z().stage, z().paid, z().total_cents, z().customer.phone, z().items[0].name], ['recebido', false, 5000, '11988887777', 'Camisa']); assert.match(z().store, /^loja-[0-9a-f]{12}$/);
  await painel('POST', `/pedidos/${p.numero}/pago`, {}); await painel('POST', `/pedidos/${p.numero}/separado`, {}); await roda(); assert.deepEqual([z().stage, z().paid], ['preparo', true]);
  await painel('POST', `/pedidos/${p.numero}/embalado`, {}); await roda(); assert.equal(z().stage, 'entrega'); await painel('POST', `/pedidos/${p.numero}/enviado`, {}); await painel('POST', `/pedidos/${p.numero}/entregue`, {}); await roda(); assert.equal(z().stage, 'concluido');
  await painel('POST', `/pedidos/${p.numero}/voltar`, {}); await roda(); assert.equal(z().stage, 'entrega');
});
test('ZapFlow: avisos saem uma vez, só os ligados, e esperam o WhatsApp voltar', async () => {
  Z.avisos.length = 0; const p = await compra({ telefone: '(21) 97777-6666', email: 'bia@teste.com', nome: 'Bia' }); await roda(); assert.equal(Z.avisos.length, 0, 'recebido nasce desligado'); Z.zap = false; await painel('POST', `/pedidos/${p.numero}/enviado`, {}); await roda(); assert.equal(Z.avisos.length, 0);
  Z.zap = true; banco.faz("UPDATE tarefas SET quando = 0 WHERE tipo = 'zap-aviso' AND estado = 'espera'"); await roda(); await roda(); assert.equal(Z.avisos.length, 1); assert.equal(Z.avisos[0].customer.phone, '21977776666'); assert.match(Z.avisos[0].text, /^\*.+\*\n\nBia, /);
  const a = (await painel('GET', '/tudo')).loja.avisos; await painel('PUT', '/ajustes/avisos', { avisos: { ...a, cliente: { ...a.cliente, cancelado: { ...a.cliente.cancelado, zap: false } } } }); await painel('POST', `/pedidos/${p.numero}/cancelado`, {}); await roda(); assert.equal(Z.avisos.length, 1); assert.equal(Z.pedidos.get(String(p.numero)).stage, 'cancelado'); assert.ok((await painel('POST', '/avisos/pago/previa', {})).zap); assert.equal((await painel('POST', '/avisos/sacola/previa', {})).zap, undefined);
});
test('ZapFlow: o que a equipe mexe lá volta, menos o que é dinheiro', async () => {
  const p = await compra({ telefone: '(31) 96666-5555', email: 'caco@teste.com' }); await roda(); const ouvir = async (stage) => { Z.mexidos = stage ? [{ ref: String(p.numero), stage, store_stage: 'recebido' }] : []; await app.locals.parceiros.ouvir(); return painel('GET', `/pedidos/${p.numero}`); };
  let d = await ouvir('entrega'); assert.ok(d.embalado); assert.equal(d.etapa, 'novo'); assert.equal(d.passos.at(-1).por, 'ZapFlow'); d = await ouvir('concluido'); assert.equal(d.etapa, 'novo', 'sem pagamento confirmado não fecha');
  // Nada foi pago pela loja: cancelar lá cancela aqui e o estoque volta. Reabrir lá só vale quando a notícia se repete.
  const estoque = () => banco.um('SELECT estoque FROM variantes WHERE id = ?', camisa).estoque; const antes = estoque(); d = await ouvir('cancelado'); assert.equal(d.etapa, 'cancelado'); assert.equal(estoque(), antes === null ? null : antes + 1);
  d = await ouvir('entrega'); assert.equal(d.etapa, 'cancelado'); d = await ouvir('entrega'); assert.equal(d.etapa, 'novo'); assert.equal(estoque(), antes);
  // Pago pela loja: o dinheiro não volta sozinho, só avisa no pedido.
  banco.faz("INSERT INTO pagamentos (pedido_id, conexao, meio, valor, estado, referencia, chave, criado_em) VALUES (?, 'x', 'pix', 5000, 'pago', 'r1', 'k1', 1)", p.numero);
  d = await ouvir('cancelado'); assert.equal(d.etapa, 'novo'); assert.equal((await painel('GET', `/pedidos/${p.numero}/zap`)).cancelou, true); await ouvir(null); assert.equal((await painel('GET', `/pedidos/${p.numero}/zap`)).cancelou, false); banco.faz('DELETE FROM pagamentos WHERE pedido_id = ?', p.numero);
  await painel('POST', `/pedidos/${p.numero}/pago`, {}); d = await ouvir('concluido'); assert.equal(d.etapa, 'entregue'); Z.mexidos = [{ ref: '99999', stage: 'entrega' }]; await app.locals.parceiros.ouvir(); Z.mexidos = [];
});
test('ZapFlow: o botão de falar com o cliente abre a conversa dele lá, e sem ZapFlow abre o WhatsApp', async () => {
  const ir = (u, o = {}) => fetch(`${base}/api/painel/conversar?${new URLSearchParams(u)}`, { redirect: 'manual', headers: { cookie, ...o } }); const u = { telefone: '11988887777', texto: 'Oi, Ana & cia!' };
  const l = new URL((await ir(u)).headers.get('location')); assert.deepEqual([l.origin, l.searchParams.get('conversa'), new URLSearchParams(l.hash.slice(1)).get('texto')], ['http://localhost:4180', 'c-11988887777', u.texto]);
  Z.fora = true; assert.match((await ir(u)).headers.get('location'), /^https:\/\/wa\.me\/5511988887777\?text=Oi/); Z.fora = false;
  assert.equal((await ir(u, { 'sec-fetch-site': 'cross-site' })).status, 403); assert.equal((await ir({ telefone: '123' })).status, 400); assert.equal((await ir(u, { cookie: '' })).status, 401);
});
test('ZapFlow: devolução e troca mandadas de lá valem uma vez, com as regras da loja, e o pedido conta por onde o pacote anda', async () => {
  const mandar = async (id, type, data) => { Z.ordens = [{ id, type, data }]; Z.respostas = []; await app.locals.parceiros.atenderUmaVez(0); assert.equal(Z.respostas.length, 1); return Z.respostas[0]; };
  const p = await compra({ telefone: '(61) 94444-3333', email: 'edu@teste.com', nome: 'Edu', itens: [{ variante: camisa, quantidade: 3 }], totalVisto: 15000 }); const n = p.numero; const z = () => Z.pedidos.get(String(n)); const estoque = () => banco.um('SELECT estoque FROM variantes WHERE id = ?', camisa).estoque; await painel('POST', `/pedidos/${n}/pago`, {}); await roda();
  assert.equal(z().delivery.how, 'retirada'); assert.deepEqual(z().exchanges, []); let r = await mandar('v1', 'troca-ver', { pedido: n }); assert.equal(r.done, false); assert.match(r.error, /não saiu/);
  await painel('POST', `/pedidos/${n}/enviado`, {}); await painel('POST', `/pedidos/${n}/entregue`, {}); await roda(); assert.ok(z().delivery.delivered_at);
  r = await mandar('v2', 'troca-ver', { pedido: n }); assert.deepEqual([r.done, r.result.itens[0].restam, r.result.subtotal], [true, 3, 15000]); assert.equal(banco.um("SELECT COUNT(*) AS n FROM zap_ordens WHERE id = 'v2'").n, 0); const item = r.result.itens[0].id; const antes = estoque(); const d = { pedido: n, motivo: 'desistiu', quer: 'dinheiro', como: 'agora', itens: [{ id: item, quantidade: 1, volta: 1 }] };
  r = await mandar('t0', 'troca', d); assert.equal(r.done, false, 'pago fora: precisa confirmar que devolveu'); assert.equal(estoque(), antes); r = await mandar('t1', 'troca', { ...d, visto: 1, porFora: true }); assert.match(r.error, /mudou/);
  r = await mandar('t2', 'troca', { ...d, visto: 5000, porFora: true }); assert.equal(r.done, true, r.error); assert.equal(estoque(), antes + 1); assert.deepEqual([r.result.retrato.exchanges.at(-1).state, r.result.retrato.exchanges.at(-1).refunded_cents, r.result.retrato.exchanges.at(-1).items[0].line], ['feita', 5000, 0]);
  const de = await mandar('t2', 'troca', { ...d, visto: 5000, porFora: true }); assert.equal(de.result.troca, r.result.troca); assert.equal(estoque(), antes + 1, 'a mesma ordem não devolve de novo'); await roda(); assert.equal(z().refunded_cents, 5000);
  r = await mandar('t3', 'troca', { ...d, quer: 'credito', como: 'esperar', recado: 'Traga na loja' }); assert.equal(r.result.retrato.exchanges.at(-1).state, 'aprovada'); const t = r.result.troca; assert.equal(estoque(), antes + 1); r = await mandar('t4', 'troca-chegou', { troca: t, estoque: {} }); assert.ok(r.result.retrato.exchanges.at(-1).credit.code); assert.equal(estoque(), antes + 1, 'não presta, não volta');
  r = await mandar('t5', 'troca', { ...d, itens: [{ id: item, quantidade: 2, volta: 2 }], porFora: true }); assert.equal(r.done, false, 'só resta uma'); r = await mandar('t6', 'troca', { ...d, pedido: 999999 }); assert.match(r.error, /não existe/);
});
test('ZapFlow: sacola parada e produtos vão sozinhos, só quando mudam', async () => {
  const ouvir = () => app.locals.parceiros.ouvir(); await ouvir(); assert.ok(Z.produtos.products.some((x) => x.name === 'Camisa' && x.price_cents === 5000 && x.variants.length > 0 && /\/p\//.test(x.url))); let n = Z.vezes; await ouvir(); assert.equal(Z.vezes, n, 'nada mudou, nada vai');
  const e = 'ana@teste.com'; await vai('PUT', '/api/sacola', { email: e, itens: [{ variante: camisa, quantidade: 2 }] }, { ck: '' }); await ouvir(); assert.equal(Z.sacolas.size, 0, 'acabou de mexer: ainda não parou');
  banco.faz('UPDATE sacolas SET mexida = mexida - ? WHERE email = ?', 5 * 36e5, e); await ouvir(); const [s] = [...Z.sacolas.values()]; assert.deepEqual([s.customer.phone, s.total_cents, s.items[0].quantity], ['11988887777', 10000, 2]); n = Z.vezes; await ouvir(); assert.equal(Z.vezes, n);
  await compra(); await ouvir(); assert.equal(Z.sacolas.size, 0, 'comprou, saiu de lá');
});
test('ZapFlow desligado não segura venda, e a fila leva quando ele volta', async () => {
  Z.fora = true; const p = await compra({ telefone: '(41) 95555-4444', email: 'dani@teste.com' }); await roda(); await app.locals.parceiros.ouvir(); assert.ok(!Z.pedidos.has(String(p.numero))); Z.fora = false; banco.faz("UPDATE tarefas SET quando = 0 WHERE estado = 'espera'"); await roda(); assert.ok(Z.pedidos.has(String(p.numero)));
});
test('PomboFlow: manda os e-mails uma vez só e guarda quem comprou', async () => {
  P.escopo = false; assert.match((await ligar('pomboflow', POMBO)).j.erro, /permissão total/); P.escopo = true; assert.match((await ligar('pomboflow', { ...POMBO, remetente: 'x@y.com' })).j.erro, /x@y\.com/); P.treino = true; assert.equal((await ligar('pomboflow', POMBO)).j.estado, 'teste'); P.treino = false;
  assert.equal((await ligar('pomboflow', POMBO)).j.estado, 'ok'); assert.equal(P.cartas.length, 0, 'testar não manda nada'); assert.equal((await painel('GET', '/tudo')).carteiro, true);
  const p = await compra({ email: 'caio@teste.com', nome: 'Caio' }); await painel('POST', `/pedidos/${p.numero}/pago`, {}); await roda(); assert.ok(P.cartas.some((c) => c.to[0] === 'caio@teste.com' && c.from === 'Passo <oi@loja.com>')); const c = () => [...P.contatos.values()].find((x) => x.email === 'caio@teste.com'); assert.deepEqual([c().tags, c().value_cents, c().phone], [['loja', 'cliente'], 5000, '11988887777']);
  const m = { para: 'z@t.com', id: 'aviso-1', assunto: 'Oi', html: 'a', texto: 'a', loja: 'Passo' }; const { default: pombo } = await import('../server/conexoes/pomboflow.mjs'); const s = { ...POMBO, remetente: 'oi@loja.com' }; await pombo.mandar(s, m, { buscar }); await pombo.mandar(s, { ...m, html: 'b' }, { buscar }); assert.equal(P.cartas.filter((x) => x.to[0] === 'z@t.com').length, 1);
});
test('PomboFlow: quem pediu para sair lá não recebe novidade daqui, e o formulário público não desfaz isso', async () => {
  await vai('POST', '/api/novidades', { email: 'caio@teste.com' }); await roda(); const c = [...P.contatos.values()].find((x) => x.email === 'caio@teste.com'); assert.ok(c.tags.includes('novidades')); c.unsubscribed = true; c.tags.push('vip');
  await vai('POST', '/api/novidades', { email: 'caio@teste.com' }); await roda(); assert.equal(c.unsubscribed, true); assert.deepEqual([c.tags.includes('vip'), c.tags.includes('novidades')], [true, false]); assert.equal(banco.um("SELECT 1 FROM inscritos WHERE email = 'caio@teste.com'"), undefined);
});
test('levar quem já comprou: em lotes, sem repetir, e só com a conexão ligada', async () => {
  await painel('DELETE', '/conexoes/zapflow'); assert.equal((await vai('POST', '/api/painel/conexoes/zapflow/levar', {})).s, 409); assert.equal((await vai('GET', '/api/painel/conexoes/stripe/levar')).s, 404);
  const n = banco.um("SELECT COUNT(*) AS n FROM pedidos WHERE etapa <> 'cancelado'").n; for (let i = 0; i < 30; i += 1) banco.faz("INSERT INTO pedidos (repeticao, codigo, nome, telefone, email, entrega, subtotal, frete, total, pagamento, pago_em, criado_em) SELECT 'rep-' || ?, 'antigo-' || ?, nome, telefone, 'a' || ? || '@t.com', entrega, subtotal, frete, total, pagamento, 1, criado_em FROM pedidos WHERE id = 1", i, i, i);
  Z.pedidos.clear(); await ligar('zapflow', ZAP); assert.equal((await painel('GET', '/conexoes/zapflow/levar')).faltam, n + 30); await painel('POST', '/conexoes/zapflow/levar', {}); await painel('POST', '/conexoes/zapflow/levar', {}); await roda(); assert.equal(Z.pedidos.size, 25); banco.faz("UPDATE tarefas SET quando = 0 WHERE tipo = 'levar' AND estado = 'espera'"); await roda(); assert.equal(Z.pedidos.size, n + 30); assert.ok([...Z.pedidos.values()].every((x) => x.vezes === 1)); assert.deepEqual(await painel('GET', '/conexoes/zapflow/levar'), { la: n + 30, faltam: 0, indo: false });
});
test('catálogo: só produto da loja, um item por opção, com campanha no preço', async () => {
  const foto = banco.um('SELECT arquivo FROM fotos LIMIT 1').arquivo; const p = await painel('POST', '/produtos', { nome: 'Tênis <A&B>', descricao: 'Leve', categoria: 'Tênis', preco: 9000, precoDe: 12000, opcoes: [{ nome: 'Tamanho', valores: [{ nome: '38' }, { nome: '39' }] }], fotos: [{ arquivo: foto, recortada: false, fundo: null, valor: null }], variantes: [{ valores: ['38'], estoque: 0, preco: null }, { valores: ['39'], estoque: 3, preco: 9500 }] });
  const r = await vai('GET', '/catalogo.xml', undefined, { ck: '' }); assert.match(r.r.headers.get('content-type'), /xml/); const itens = r.j.split('<item>').slice(1); assert.equal(itens.length, 2, 'exemplo e produto sem foto ficam fora'); const [a, b] = itens;
  assert.ok(a.includes(`<g:id>v${p.variantes[0].id}</g:id>`)); assert.match(a, /out_of_stock/); assert.match(a, /<g:price>120\.00 BRL/); assert.match(a, /<g:sale_price>90\.00 BRL/); assert.match(b, /in_stock/); assert.match(b, /<g:size>39</); assert.ok(b.includes(`<g:item_group_id>p${p.id}`)); assert.ok(!r.j.includes('<A&B>')); assert.match(b, /\/p\/[\w-]+\?opcao=\d+</);
});
test('medir: só com a loja ligando, na moldura separada, sem abrir a segurança do resto', async () => {
  assert.equal((await vai('GET', '/api/loja')).j.loja.medir, null); assert.match((await ligar('analytics', { codigo: 'UA-1' })).j.erro, /G-/); await ligar('analytics', { codigo: 'G-ABC1234567' }); await ligar('meta', { codigo: '1234567890123' }); const l = (await vai('GET', '/api/loja')).j.loja; assert.deepEqual(l.medir, { analytics: 'G-ABC1234567', meta: '1234567890123' }); assert.ok(l.privacidade.some((x) => /cookies/i.test(x.texto) && /Google/.test(x.texto) && /Meta/.test(x.texto)));
  const fora = (await vai('GET', '/api/loja')).r.headers.get('content-security-policy') ?? ''; assert.ok(!/facebook|googletagmanager/.test(fora)); await painel('POST', '/conexoes/meta/ligar', { ligada: false }); assert.deepEqual((await vai('GET', '/api/loja')).j.loja.medir, { analytics: 'G-ABC1234567' });
});
test('a etiqueta de confirmação do site aceita colada inteira e nunca vira código na página', async () => {
  const { soCodigo } = await import('../server/conexoes/medir.mjs'); assert.equal(soCodigo('<meta name="google-site-verification" content="abc_DEF-123456" />'), 'abc_DEF-123456'); assert.equal(soCodigo('"><script>'), '');
  assert.ok((await ligar('google', { verificacao: '<meta name="google-site-verification" content="abc_DEF-123456" />' })).j.ligada); assert.ok((await ligar('instagram', {})).j.ligada, 'sem código também vale'); assert.equal((await ligar('google', { verificacao: '"><script>alert(1)</script>' })).s, 400);
});
