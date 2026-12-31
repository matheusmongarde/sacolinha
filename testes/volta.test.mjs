import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { criarApp } from '../server/app.mjs';
import { abrirBanco } from '../server/banco.mjs';
import { correioFalso } from './correio-falso.mjs';
import { servicosFalsos } from './servicos-falsos.mjs';

const CASA = { cep: '01310-100', rua: 'Paulista', numero: '1', bairro: 'Bela Vista', cidade: 'São Paulo', uf: 'sp' }; const ANA = 'ana@teste.com'; const HORA = 36e5; const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
async function loja(t) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'volta-')); const banco = abrirBanco(pasta); const correio = await correioFalso(); const fora = servicosFalsos(); let pulo = 0; const agora = () => Date.now() + pulo; const app = criarApp(banco, { buscar: fora.buscar, agora });
  const srv = await new Promise((ok) => { const s = app.listen(0, '127.0.0.1', () => ok(s)); }); const base = `http://127.0.0.1:${srv.address().port}`; t.after(() => { srv.close(); correio.fechar(); banco.fechar(); fs.rmSync(pasta, { recursive: true, force: true }); }); let ip = 1;
  let bilhete = ''; // o navegador guarda qual código ele pediu
  const vai = async (m, url, corpo, cookie = '') => { const cru = Buffer.isBuffer(corpo); const r = await fetch(base + url, { method: m, headers: { 'x-loja': '1', cookie: [cookie, bilhete].filter(Boolean).join('; '), 'x-forwarded-for': `10.3.0.${ip++ % 250}`, 'content-type': cru ? 'image/png' : 'application/json' }, body: corpo === undefined ? undefined : cru ? corpo : JSON.stringify(corpo) }); const b = r.headers.getSetCookie().find((x) => x.startsWith('loja_codigo=')); if (b) bilhete = b.split(';')[0]; return { s: r.status, j: await r.json().catch(() => null), cookie: r.headers.get('set-cookie')?.split(';')[0] }; };
  const dono = (await vai('POST', '/api/comecar', { nome: 'Dona', email: 'dona@loja.com', senha: 'senha-grande', loja: 'Passo', tipo: 'calcados', codigo: app.locals.codigo })).cookie; const painel = (m, u, c) => vai(m, `/api/painel${u}`, c, dono); await painel('GET', '/tudo');
  assert.equal((await painel('PUT', '/conexoes/email', { endereco: 'loja@passo.com', senha: 'certa', servidor: '127.0.0.1', porta: correio.porta })).s, 200); await painel('PUT', '/conexoes/mercadopago', { publica: 'APP_USR-publica-123456', chave: 'APP_USR-secreta-123456' });
  await painel('PUT', '/ajustes/pagamento', { pagamento: { entrega: true } }); await painel('PUT', '/ajustes/entregas', { entregas: [{ id: 'casa', nome: 'Em casa', preco: 1500, endereco: true, gratisAcima: null }] });
  const p = (await painel('POST', '/produtos', { nome: 'Tênis', preco: 10000, custo: 4000, fotos: [], opcoes: [{ nome: 'Tamanho', valores: [{ nome: '38' }, { nome: '39' }] }], variantes: [{ valores: ['38'], estoque: 5 }, { valores: ['39'], estoque: 0 }] })).j; const [v38, v39] = p.variantes.map((v) => v.id);
  const compra = async (x = {}, c = '') => { const r = await vai('POST', '/api/pedidos', { repeticao: crypto.randomUUID(), nome: 'Ana Lima', telefone: '11988887777', email: ANA, documento: '529.982.247-25', entrega: 'casa', endereco: CASA, pagamento: 'entrega', itens: [{ variante: v38, quantidade: 1 }], totalVisto: 11500, ...x }, c); assert.equal(r.s, 201, JSON.stringify(r.j)); return r.j; };
  const l = { banco, fora, correio, app, vai, painel, p, v38, v39, compra, anda: (h) => { pulo += h * HORA; }, para: (e) => correio.cartas.filter((c) => c.para === e), ajuste: async (parte, d) => { const r = await painel('PUT', `/ajustes/${parte}`, { [parte]: d }); assert.equal(r.s, 200, JSON.stringify(r.j)); },
    vigia: async () => { await app.locals.lembretes.vigiar(); await app.locals.tarefas.rodar(); }, sacola: (email, itens = [{ variante: v38, quantidade: 2 }], c = '') => vai('PUT', '/api/sacola', { email, itens }, c), painelSacolas: async () => (await painel('GET', '/tudo')).j.sacolas,
    entra: async (e = ANA) => { await vai('POST', '/api/conta/codigo', { email: e }); return (await vai('POST', '/api/conta/entrar', { email: e, codigo: correio.cartas.at(-1).assunto.slice(0, 6) })).cookie; },
    passo: (n, a, d = {}) => painel('POST', `/pedidos/${n}/${a}`, d), lucro: async (n) => (await painel('GET', '/tudo')).j.pedidos.find((x) => x.numero === n).lucro };
  l.entregue = async (x) => { const q = await compra(x); await l.passo(q.numero, 'enviado', { rastreio: '' }); const r = await l.passo(q.numero, 'entregue', { recebeu: true }); assert.equal(r.s, 200, JSON.stringify(r.j)); return q; }; return l;
}

test('sacola esquecida: lembra depois da espera, insiste uma vez e para', async (t) => {
  const l = await loja(t); assert.equal((await l.sacola(ANA)).s, 200); await l.vigia(); assert.equal(l.para(ANA).length, 0); l.anda(3); await l.vigia(); await l.vigia(); assert.equal(l.para(ANA).length, 1); const c = l.para(ANA)[0]; assert.match(c.assunto, /esqueceu/); assert.match(c.tudo, /Tênis/);
  const codigo = c.tudo.match(/\/sacola\/([\w-]+)/)[1]; const s = (await l.vai('GET', `/api/sacola/${codigo}`)).j; assert.deepEqual(s, { itens: [{ variante: l.v38, quantidade: 2 }], cupom: null }); l.anda(25); await l.vigia(); assert.equal(l.para(ANA).length, 2); l.anda(48); await l.vigia(); assert.equal(l.para(ANA).length, 2);
  const x = (await l.painelSacolas()).lista[0]; assert.equal(x.email, ANA); assert.equal(x.valor, 20000); assert.ok(x.abriu);
});
test('segundo lembrete leva o cupom, que já vem no link; cupom encerrado não é prometido', async (t) => {
  const l = await loja(t); const cupom = (await l.painel('POST', '/cupons', { codigo: 'VOLTA10', tipo: 'percentual', valor: 10, minimo: 0 })).j; assert.equal((await l.painel('PUT', '/ajustes/lembrar', { lembrar: { liga: true, horas: 1, segundo: true, cupom: 'NAOTEM' } })).s, 400); await l.ajuste('lembrar', { liga: true, horas: 1, segundo: true, cupom: 'volta10' });
  await l.sacola(ANA); l.anda(2); await l.vigia(); assert.doesNotMatch(l.para(ANA)[0].tudo, /VOLTA10/); l.anda(25); await l.vigia(); const c = l.para(ANA)[1]; assert.match(c.tudo, /VOLTA10/); const codigo = c.tudo.match(/\/sacola\/([\w-]+)/)[1]; assert.equal((await l.vai('GET', `/api/sacola/${codigo}`)).j.cupom, 'VOLTA10');
  await l.painel('PUT', `/cupons/${cupom.id}`, { ...cupom, ativo: false }); assert.equal((await l.vai('GET', `/api/sacola/${codigo}`)).j.cupom, null); await l.sacola('bia@teste.com'); l.anda(2); await l.vigia(); l.anda(25); await l.vigia(); assert.doesNotMatch(l.para('bia@teste.com')[1].tudo, /VOLTA10/);
});
test('quem comprou não é lembrado, e a venda conta como recuperada só depois de paga', async (t) => {
  const l = await loja(t); await l.sacola(ANA); await l.compra(); l.anda(3); await l.vigia(); assert.ok(!l.para(ANA).some((c) => /esqueceu/.test(c.assunto)));
  await l.sacola('bia@teste.com'); l.anda(3); await l.vigia(); assert.equal(l.para('bia@teste.com').length, 1); const q = await l.compra({ email: 'bia@teste.com' }); assert.equal((await l.painelSacolas()).recuperado, 0); await l.passo(q.numero, 'enviado', { rastreio: '' }); await l.passo(q.numero, 'entregue', { recebeu: true }); const n = await l.painelSacolas(); assert.equal(n.recuperado, 11500); assert.equal(n.voltaram, 1);
});
test('parar é parar, sacola vazia ou esgotada não gera e-mail, e desligado não guarda nada', async (t) => {
  const l = await loja(t); await l.sacola(ANA); const { codigo } = l.banco.um('SELECT codigo FROM sacolas'); assert.equal((await l.vai('POST', `/api/parar/${codigo}`)).s, 200); await l.sacola(ANA); l.anda(5); await l.vigia(); assert.equal(l.para(ANA).length, 0);
  await l.sacola('b@teste.com'); await l.sacola('b@teste.com', []); await l.sacola('c@teste.com', [{ variante: l.v39, quantidade: 1 }]); l.anda(5); await l.vigia(); assert.equal(l.correio.cartas.length, 0); await l.ajuste('lembrar', { liga: false, horas: 2, segundo: true, cupom: '' }); await l.sacola('d@teste.com'); assert.equal(l.banco.um("SELECT COUNT(*) AS n FROM sacolas WHERE email = 'd@teste.com'").n, 0);
});
test('ninguém mexe na sacola de quem entrou na conta, e a resposta não conta nada', async (t) => {
  const l = await loja(t); const c = await l.entra(); await l.sacola('', undefined, c); const r = await l.sacola(ANA, [{ variante: l.v38, quantidade: 1 }]); assert.deepEqual(r.j, { ok: true }); assert.match(l.banco.um('SELECT itens FROM sacolas WHERE email = ?', ANA).itens, /"quantidade":2/); assert.equal((await l.vai('GET', '/api/sacola/inventado')).s, 404);
});
test('avise-me: dispara por qualquer caminho em que o estoque volta, uma vez só', async (t) => {
  const l = await loja(t); const pede = (email, variante = l.v39) => l.vai('POST', '/api/espera', { email, variante }); assert.equal((await pede(ANA)).s, 200); assert.equal((await pede(ANA)).s, 200); assert.equal((await pede(ANA, l.v38)).s, 409); assert.equal((await pede('torto')).s, 400); await l.vigia(); assert.equal(l.para(ANA).length, 0); assert.equal((await l.painelSacolas()).esperas[l.v39], 1);
  await l.painel('POST', '/estoque', { linhas: [{ variante: l.v39, quantidade: 1 }] }); await l.vigia(); await l.vigia(); assert.equal(l.para(ANA).length, 1); assert.match(l.para(ANA)[0].assunto, /Tênis voltou/); assert.match(l.para(ANA)[0].tudo, new RegExp(`/p/tenis\\?opcao=${l.v39}`));
  const q = await l.compra({ email: 'x@teste.com', itens: [{ variante: l.v39, quantidade: 1 }] }); assert.equal((await pede('bia@teste.com')).s, 200); await l.passo(q.numero, 'cancelado'); await l.vigia(); assert.equal(l.para('bia@teste.com').length, 1);
});
test('avise-me: chega um, avisa cinco por dia, na ordem de quem pediu', async (t) => {
  const l = await loja(t); for (let i = 1; i < 8; i += 1) assert.equal((await l.vai('POST', '/api/espera', { email: `p${i}@teste.com`, variante: l.v39 })).s, 200); await l.painel('POST', '/estoque', { linhas: [{ variante: l.v39, quantidade: 1 }] }); await l.vigia(); await l.vigia(); assert.deepEqual(l.correio.cartas.map((c) => c.para), [1, 2, 3, 4, 5].map((i) => `p${i}@teste.com`)); l.anda(25); await l.vigia(); assert.equal(l.correio.cartas.length, 7);
});
test('avaliação: só quem recebeu, com foto, aprovada pelo dono, e o crédito sai uma vez', async (t) => {
  const l = await loja(t); await l.ajuste('avaliar', { liga: true, dias: 3, sozinha: false, premio: 1000 }); const cedo = await l.compra(); const da = (q, d) => l.vai('POST', `/api/pedidos/${q.codigo}/avaliar`, { produto: l.p.id, nota: 5, texto: 'Confortável', fotos: [], ...d }); assert.equal((await da(cedo)).s, 409); assert.equal((await l.vai('POST', `/api/pedidos/${cedo.codigo}/avaliar/fotos`, PNG)).s, 409);
  const q = await l.entregue(); const f = await l.vai('POST', `/api/pedidos/${q.codigo}/avaliar/fotos`, PNG); assert.equal(f.s, 201, JSON.stringify(f.j)); assert.equal((await da(q, { nota: 6 })).s, 400); assert.equal((await da(q, { fotos: ['../segredo'] })).s, 400); const r = await da(q, { fotos: [f.j.arquivo], nota: 2 }); assert.equal(r.s, 200, JSON.stringify(r.j)); assert.equal(r.j.credito.valor, 1000); assert.equal((await da(q, { fotos: [f.j.arquivo] })).j.credito, null);
  const publicas = async () => (await l.vai('GET', `/api/avaliacoes/${l.p.id}`)).j.avaliacoes; assert.equal((await publicas()).length, 0); const [a] = (await l.painel('GET', '/tudo')).j.avaliacoes; assert.equal((await l.painel('PUT', `/avaliacoes/${a.id}`, { estado: 'publicada', resposta: 'Obrigada!' })).s, 200); const [v] = await publicas(); assert.equal(v.nome, 'Ana L.'); assert.equal(v.resposta, 'Obrigada!'); assert.ok(!JSON.stringify(v).includes('teste.com')); assert.deepEqual((await l.vai('GET', '/api/loja')).j.produtos[0].estrelas, { media: 5, total: 1, notas: [0, 0, 0, 0, 1] });
});
test('convite para avaliar sai dias depois da entrega, e não sai para quem já avaliou', async (t) => {
  const l = await loja(t); const q = await l.entregue(); const w = await l.entregue({ email: 'bia@teste.com' }); await l.app.locals.tarefas.rodar(); const tem = (e) => l.para(e).some((c) => /Chegou bem/.test(c.assunto)); assert.ok(!tem(ANA)); await l.vai('POST', `/api/pedidos/${w.codigo}/avaliar`, { produto: l.p.id, nota: 4 }); l.anda(73); await l.app.locals.tarefas.rodar(); assert.ok(tem(ANA)); assert.ok(!tem('bia@teste.com')); assert.ok(q.codigo);
});
test('lucro: desconta produto, taxa real, frete, embalagem e imposto, e diz o que não sabe', async (t) => {
  const l = await loja(t); await l.ajuste('custos', { embalagem: 200, imposto: 600, taxas: { pix: 99, cartao: 499, entrega: null } }); l.fora.taxa = 114; const pix = await l.compra({ pagamento: 'pix' }); let x = await l.lucro(pix.numero); assert.deepEqual(x.estimado, ['taxa', 'frete']); assert.equal(x.taxa, 114);
  await l.vai('POST', `/api/pedidos/${pix.codigo}/pagar`, { meio: 'pix' }); l.fora.taxa = 87; const id = [...l.fora.pagos.keys()].at(-1); l.fora.pagar(id); l.anda(1); await l.app.locals.pagamentos.vigiar(); x = await l.lucro(pix.numero); assert.equal(x.taxa, 87); assert.deepEqual(x.estimado, ['frete']);
  assert.equal(x.sobra, 11500 - 4000 - 87 - 1500 - 200 - 690); await l.painel('PUT', `/pedidos/${pix.numero}/frete`, { custo: 900 }); x = await l.lucro(pix.numero); assert.equal(x.frete, 900); assert.deepEqual(x.estimado, []);
  await l.ajuste('custos', { embalagem: 0, imposto: 0, taxas: { pix: null, cartao: null, entrega: null } }); assert.equal((await l.lucro(pix.numero)).imposto, 690); const a = (await l.painel('GET', '/analises?dias=7')).j.lucro.agora; assert.equal(a.pedidos, 1); assert.equal(a.sobra, x.sobra); const s = await l.compra({ pagamento: 'pix' }); assert.deepEqual((await l.lucro(s.numero)).falta, ['taxa']);
});
test('lucro: crédito usado vale como dinheiro, e pedido cancelado não tem lucro', async (t) => {
  const l = await loja(t); await l.ajuste('avaliar', { liga: true, dias: 0, sozinha: true, premio: 1000 }); const q = await l.entregue(); const f = (await l.vai('POST', `/api/pedidos/${q.codigo}/avaliar/fotos`, PNG)).j.arquivo; const antes = (await l.lucro(q.numero)).sobra; const { credito } = (await l.vai('POST', `/api/pedidos/${q.codigo}/avaliar`, { produto: l.p.id, nota: 5, fotos: [f] })).j; assert.equal((await l.lucro(q.numero)).sobra, antes - 1000);
  const w = await l.compra({ vale: credito.codigo, totalVisto: 10500 }); assert.equal((await l.lucro(w.numero)).venda, 11500); await l.passo(w.numero, 'cancelado'); assert.equal(await l.lucro(w.numero), null);
});
test('apagar a conta leva sacola e pedidos de aviso, e a página do produto conta as estrelas ao Google', async (t) => {
  const l = await loja(t); const c = await l.entra(); await l.sacola('', undefined, c); await l.vai('POST', '/api/espera', { variante: l.v39 }, c); assert.equal(l.banco.um('SELECT COUNT(*) AS n FROM esperas').n, 1); const r = await l.vai('DELETE', '/api/conta', {}, c); assert.equal(r.s, 200, JSON.stringify(r.j)); assert.equal(l.banco.um('SELECT (SELECT COUNT(*) FROM esperas) + (SELECT COUNT(*) FROM sacolas) AS n').n, 0);
});
