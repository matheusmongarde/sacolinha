import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { categoriasDe, enderecoDe, filtrar, filtrosDe, lerFiltros } from '../compartilhado/catalogo.mjs';
import { escolhaDoGuia, guiaPara, modeloDe } from '../compartilhado/medidas.mjs';
import { TIPOS } from '../compartilhado/tipos.mjs';
import { criarApp } from '../server/app.mjs';
import { abrirBanco } from '../server/banco.mjs';

const as = (d, h) => Date.parse(`${d}T${h}:00-03:00`); const CASA = { cep: '01310-100', rua: 'Paulista', numero: '1', bairro: 'Bela Vista', cidade: 'São Paulo', uf: 'sp' };
async function loja(t, comeco = as('2027-01-05', '10:00')) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'quatro-')); const banco = abrirBanco(pasta); let pulo = comeco - Date.now(); const agora = () => Date.now() + pulo; const app = criarApp(banco, { agora }); const srv = await new Promise((ok) => { const s = app.listen(0, '127.0.0.1', () => ok(s)); }); t.after(() => { srv.close(); banco.fechar(); fs.rmSync(pasta, { recursive: true, force: true }); }); let ip = 1;
  const vai = async (m, url, corpo, cookie = '') => { const r = await fetch(`http://127.0.0.1:${srv.address().port}${url}`, { method: m, headers: { 'x-loja': '1', cookie, 'x-forwarded-for': `10.3.0.${ip++ % 250}`, 'content-type': 'application/json' }, body: corpo === undefined ? undefined : JSON.stringify(corpo) }); return { s: r.status, j: await r.json().catch(() => null), cookie: r.headers.get('set-cookie')?.split(';')[0] }; };
  const dono = (await vai('POST', '/api/comecar', { nome: 'Dona', email: 'dona@loja.com', senha: 'senha-grande', loja: 'Passo', tipo: 'calcados', codigo: app.locals.codigo })).cookie; const painel = (m, u, c) => vai(m, `/api/painel${u}`, c, dono); const certo = async (...x) => { const r = await painel(...x); assert.ok(r.s < 300, JSON.stringify(r.j)); return r.j; }; await painel('GET', '/tudo');
  await certo('PUT', '/ajustes/pagamento', { pagamento: { entrega: true } }); await certo('PUT', '/ajustes/entregas', { entregas: [{ id: 'casa', nome: 'Em casa', preco: 1500, endereco: true, gratisAcima: null, dias: 1 }] });
  const produto = (x = {}) => certo('POST', '/produtos', { nome: 'Tênis', preco: 10000, fotos: [], opcoes: [], variantes: [{ valores: [], estoque: 20 }], ...x }); const p = await produto(); const m = await produto({ nome: 'Meia', preco: 2000 });
  const compra = (itens, extra = {}) => vai('POST', '/api/pedidos', { repeticao: crypto.randomUUID(), nome: 'Ana Lima', telefone: '11988887777', email: 'ana@teste.com', documento: '529.982.247-25', entrega: 'casa', endereco: CASA, pagamento: 'entrega', itens: itens.map(([x, quantidade = 1]) => ({ variante: x.variantes[0].id, quantidade })), ...extra });
  return { banco, vai, painel, certo, dono, p, m, produto, compra, agora, anda: (ms) => { pulo += ms; }, vitrine: async (c = '') => (await vai('GET', '/api/loja', undefined, c)).j };
}

const q = (nome, x = {}) => ({ nome, categoria: 'Tênis', sub: '', ficha: {}, marca: '', preco: 10000, precoDe: null, opcoes: [], variantes: [{ preco: null }], ...x });

test('categorias nascem dos produtos, na ordem do dono e depois da maior para a menor', () => {
  const l = [q('a', { sub: 'Corrida' }), q('b', { sub: 'Casual' }), q('c', { categoria: 'Botas' }), q('d', { categoria: 'Tenis', sub: 'corrida' }), q('e', { categoria: '' })];
  const c = categoriasDe(l); assert.deepEqual(c.map((x) => [x.slug, x.produtos.length]), [['tenis', 3], ['botas', 1]]); assert.deepEqual(c[0].subs.map((x) => [x.slug, x.quantos]), [['casual', 1], ['corrida', 2]]);
  const d = categoriasDe(l, [{ nome: 'Botas', foto: 'exemplos/urso.webp' }, { nome: 'Sumiu', foto: null }]); assert.deepEqual(d.map((x) => x.slug), ['botas', 'tenis']); assert.equal(d[0].foto, 'exemplos/urso.webp'); assert.equal(enderecoDe('Calções & Cia'), 'calcoes-cia');
});

test('filtros: um soma dentro do grupo e corta entre grupos, e a conta diz quantos sobram', () => {
  const l = [q('a', { ficha: { 'Gênero': ['Feminino'] }, preco: 5000 }), q('b', { ficha: { 'Gênero': ['Masculino'] }, preco: 9000, precoDe: 12000 }), q('c', { ficha: { 'Gênero': ['Feminino', 'Masculino'] }, preco: 20000, opcoes: [{ nome: 'Cor', valores: [{ nome: 'Preto', cor: '#000000' }, { nome: 'Azul', cor: '#0000ff' }] }] })];
  const acha = (u) => filtrar(l, lerFiltros(new URLSearchParams(u))).map((p) => p.nome).join('');
  assert.equal(acha('genero=feminino'), 'ac'); assert.equal(acha('genero=feminino,masculino'), 'abc'); assert.equal(acha('genero=masculino&cor=azul'), 'c'); assert.equal(acha('preco=50-100'), 'ab'); assert.equal(acha('preco=100-'), 'c'); assert.equal(acha('oferta=1'), 'b'); assert.equal(acha('genero=%3Cscript%3E'), 'abc');
  const f = filtrosDe(l, lerFiltros(new URLSearchParams('genero=masculino'))); const g = f.grupos.find((x) => x.chave === 'genero'); assert.deepEqual(g.valores.map((x) => x.quantos), [2, 2], 'o próprio grupo não se corta'); assert.deepEqual(f.grupos.find((x) => x.chave === 'cor').valores.map((x) => [x.slug, x.quantos, x.cor]), [['azul', 1, '#0000ff'], ['preto', 1, '#000000']]); assert.equal(f.ofertas, 1); assert.deepEqual([f.menor, f.maior], [5000, 20000]);
  assert.equal(filtrosDe([l[0]], lerFiltros(new URLSearchParams())).grupos.length, 0, 'uma opção só não vira filtro');
});

test('todo tipo de loja traz filtros, e os exemplos já vêm com eles', () => {
  for (const t of TIPOS) { assert.ok(t.filtros.length, t.id); for (const e of t.exemplos ?? []) assert.ok(e.sub, `${t.id}: ${e.nome}`); }
});

test('cadastro guarda subcategoria e filtros, limpa repetido e barra exagero', async (t) => {
  const l = await loja(t); const p = await l.produto({ nome: 'Bota', categoria: 'Botas', sub: 'Trilha', ficha: { 'Gênero': ['Feminino', 'feminino', ' '], Vazio: [] } }); const v = (await l.vitrine()).produtos.find((x) => x.id === p.id);
  assert.equal(v.sub, 'Trilha'); assert.equal(Object.keys(v.ficha).length, 1); assert.equal(v.ficha['Gênero'].length, 1); assert.equal((await l.produto({ nome: 'Solta', sub: 'Trilha' })).sub, '', 'subcategoria sem categoria não existe');
  const muitos = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`F${i}`, ['x']])); assert.equal((await l.painel('POST', '/produtos', { nome: 'X', preco: 100, fotos: [], opcoes: [], variantes: [{ valores: [], estoque: 1 }], ficha: muitos })).s, 400);
});

test('a ordem das categorias e a foto delas ficam guardadas', async (t) => {
  const l = await loja(t); const g = (await l.vitrine()).loja.pagina; const poe = (categorias) => l.painel('PUT', '/ajustes/pagina', { pagina: { ...g, categorias } }); const c = [{ nome: 'Botas', foto: 'exemplos/urso.webp' }, { nome: 'Meias', foto: null }];
  assert.equal((await poe([...c, { nome: ' ', foto: null }])).s, 200); assert.deepEqual((await l.vitrine()).loja.pagina.categorias, c); assert.equal((await poe([{ nome: 'Botas', foto: '../../loja.sqlite' }])).s, 400);
});

test('categoria tem endereço: mapa do site, título e 404 quando não existe', async (t) => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'cat-')); const dist = path.join(pasta, 'dist'); fs.mkdirSync(path.join(dist, 'assets'), { recursive: true }); fs.writeFileSync(path.join(dist, 'index.html'), '<title>Loja</title>');
  const banco = abrirBanco(pasta); const app = criarApp(banco, { dist }); const srv = await new Promise((ok) => { const s = app.listen(0, '127.0.0.1', () => ok(s)); }); t.after(() => { srv.close(); banco.fechar(); fs.rmSync(pasta, { recursive: true, force: true }); });
  const u = `http://127.0.0.1:${srv.address().port}`; const cab = { 'x-loja': '1', 'content-type': 'application/json' }; const r = await fetch(`${u}/api/comecar`, { method: 'POST', headers: cab, body: JSON.stringify({ nome: 'Dona', email: 'dona@loja.com', senha: 'senha-grande', loja: 'Passo', tipo: 'calcados', codigo: app.locals.codigo }) });
  const p = await fetch(`${u}/api/painel/produtos`, { method: 'POST', headers: { ...cab, cookie: r.headers.get('set-cookie').split(';')[0] }, body: JSON.stringify({ nome: 'Bota', preco: 100, categoria: 'Botinas', sub: 'De trilha', fotos: [], opcoes: [], variantes: [{ valores: [], estoque: 1 }] }) }); assert.ok(p.status < 300);
  const mapa = await (await fetch(`${u}/sitemap.xml`)).text(); assert.match(mapa, /\/categoria\/botinas<.*\/categoria\/botinas\/de-trilha</); const pega = async (x) => { const y = await fetch(u + x); return [y.status, (await y.text()).match(/<title>(.*?)<\/title>/)[1]]; };
  assert.deepEqual(await pega('/categoria/botinas'), [200, 'Botinas | Passo']); assert.deepEqual(await pega('/categoria/botinas/de-trilha'), [200, 'De trilha, Botinas | Passo']); assert.equal((await pega('/categoria/nada'))[0], 404); assert.equal((await pega('/categoria/botinas/nada'))[0], 404);
});

test('guia de medidas: guarda limpo, volta na loja e o exemplo já vem com ele', async (t) => {
  const l = await loja(t); const op = [{ nome: 'Tamanho', valores: [{ nome: 'P' }, { nome: 'M' }] }]; const variantes = [{ valores: ['P'], estoque: 3 }, { valores: ['M'], estoque: 3 }];
  const p = await l.produto({ nome: 'Camisa', opcoes: op, variantes, cuidados: ' Lave na mão. ', guia: { colunas: ['Tamanho', 'Busto', '', 'Vazia'], linhas: [['P', '88', '9', ''], ['', '1', '2', ''], ['M', '94', '', ''], ['G', '', '', '']], dica: 'Passe a fita.' } });
  assert.deepEqual(p.guia, { colunas: ['Tamanho', 'Busto'], linhas: [['P', '88'], ['M', '94']], dica: 'Passe a fita.' }); assert.equal(p.cuidados, 'Lave na mão.');
  const v = (await l.vitrine()).produtos; assert.deepEqual(v.find((x) => x.id === p.id).guia, p.guia); assert.equal(v.find((x) => x.id === l.p.id).guia, null);
  const vazio = await l.certo('PUT', `/produtos/${p.id}`, { ...p, guia: { colunas: ['Tamanho', 'Busto'], linhas: [['P', '']], dica: '' } }); assert.equal(vazio.guia, null);
  assert.equal((await l.painel('POST', '/produtos', { ...p, guia: { colunas: Array(8).fill('a'), linhas: [], dica: '' } })).s, 400); assert.equal((await l.painel('POST', '/produtos', { ...p, guia: { colunas: 'a', linhas: 3 } })).s, 400);
  assert.equal(escolhaDoGuia(p.guia, [{ nome: 'Cor', valores: [{ nome: 'Azul' }] }, ...op]), 1); assert.equal(escolhaDoGuia(null, op), -1); assert.deepEqual(guiaPara(op).linhas, [['P', '', '', ''], ['M', '', '', '']]); assert.equal(modeloDe([{ nome: 'Voltagem', valores: [] }]), null);
  for (const tipo of TIPOS) for (const e of tipo.exemplos) { assert.ok(e.cuidados, `${tipo.id} ${e.nome}`); if (e.opcoes.some((o) => /numera|tamanho|porte/i.test(o.nome))) assert.ok(escolhaDoGuia(e.guia, e.opcoes) >= 0 && e.guia.linhas.every((x) => x.length === e.guia.colunas.length && x.every(Boolean)), `${tipo.id} ${e.nome}`); }
});

test('avaliações: a conta de cada nota fecha com o total', async (t) => {
  const l = await loja(t); for (const nota of [5, 5, 3, 1]) { const r = await l.compra([[l.p]], { totalVisto: 11500 }); assert.equal(r.s, 201, JSON.stringify(r.j)); const n = l.banco.um('SELECT id FROM pedidos WHERE codigo = ?', r.j.codigo).id; await l.certo('POST', `/pedidos/${n}/enviado`, {}); await l.certo('POST', `/pedidos/${n}/entregue`, { recebeu: true }); l.banco.faz("INSERT INTO avaliacoes (pedido_id, produto_id, nota, nome, estado, criada) VALUES (?,?,?,'Ana L.','publicada',1)", n, l.p.id, nota); }
  assert.deepEqual((await l.vitrine()).produtos.find((x) => x.id === l.p.id).estrelas, { media: 3.5, total: 4, notas: [1, 0, 1, 0, 2] });
});
