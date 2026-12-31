import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { criarApp } from '../server/app.mjs';
import { abrirBanco } from '../server/banco.mjs';
import { cnpjValido, cpfValido } from '../server/documento.mjs';
import { contraste, paleta } from '../compartilhado/cores.mjs';
import { FONTES, TIPOS } from '../compartilhado/tipos.mjs';

let base; let servidor; let banco; let pasta; let cookie = ''; let codigo; let ip = 1;
const vai = async (metodo, url, corpo, { c = cookie, cab = {} } = {}) => {
  const r = await fetch(base + url, { method: metodo, headers: { 'x-loja': '1', cookie: c, ...(corpo !== undefined ? { 'content-type': 'application/json' } : {}), ...cab }, body: corpo === undefined ? undefined : Buffer.isBuffer(corpo) ? corpo : JSON.stringify(corpo) });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  return { s: r.status, j, r };
};
const rep = () => crypto.randomUUID();
const tudo = async () => (await vai('GET', '/api/painel/tudo')).j;
const produto = async (extra = {}) => (await vai('POST', '/api/painel/produtos', { nome: 'Camisa', descricao: '', categoria: 'Blusas', preco: 5000, precoDe: null, opcoes: [], fotos: [], variantes: [{ valores: [], estoque: 5, preco: null }], ...extra })).j;
const compra = (v, extra = {}) => vai('POST', '/api/pedidos', { repeticao: rep(), nome: 'Ana', telefone: '(11) 98888-7777', email: 'ana@teste.com', entrega: 'retirada', pagamento: 'entrega', itens: [{ variante: v, quantidade: 1 }], totalVisto: 5000, ...extra }, { c: '', cab: { 'x-forwarded-for': `200.1.${ip >> 8}.${ip++ & 255}` } });
const estoque = (id) => banco.um('SELECT estoque FROM variantes WHERE id = ?', id).estoque;

before(async () => {
  pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'loja-')); banco = abrirBanco(pasta);
  const app = criarApp(banco); codigo = app.locals.codigo;
  await new Promise((ok) => { servidor = app.listen(0, '127.0.0.1', ok); }); base = `http://127.0.0.1:${servidor.address().port}`;
});
after(() => { servidor.close(); banco.fechar(); fs.rmSync(pasta, { recursive: true, force: true }); });

test('só vira dono quem tem o código do terminal, e uma vez só', async () => {
  const d = { nome: 'Dona', email: 'Dona@Loja.com', senha: 'senha-grande', loja: 'Passo', tipo: 'calcados', exemplos: true };
  assert.equal((await vai('POST', '/api/comecar', { ...d, codigo: 'errado' })).s, 403);
  assert.equal((await vai('POST', '/api/comecar', { ...d, codigo, senha: '123' })).s, 400);
  assert.equal(banco.ler('loja'), null);
  const r = await vai('POST', '/api/comecar', { ...d, codigo }); assert.equal(r.s, 201);
  const c = r.r.headers.get('set-cookie'); assert.match(c, /HttpOnly/); assert.match(c, /SameSite=Lax/); cookie = c.split(';')[0];
  assert.equal((await vai('POST', '/api/comecar', { ...d, codigo })).s, 409);
  assert.equal((await tudo()).produtos.length, 6);
});

test('painel fechado para quem não entrou e para outro site', async () => {
  for (const [m, u] of [['GET', '/api/painel/tudo'], ['POST', '/api/painel/produtos'], ['DELETE', '/api/painel/exemplos'], ['PUT', '/api/painel/ajustes/geral'], ['POST', '/api/painel/fotos'], ['POST', '/api/painel/pedidos/1/pago'], ['DELETE', '/api/painel/clientes/11']]) assert.equal((await vai(m, u, m === 'GET' ? undefined : {}, { c: '' })).s, 401, u);
  assert.equal((await vai('DELETE', '/api/painel/exemplos', undefined, { cab: { 'sec-fetch-site': 'cross-site' } })).s, 403);
  assert.equal((await vai('DELETE', '/api/painel/exemplos', undefined, { cab: { 'x-loja': '' } })).s, 403);
});

test('a loja pública não mostra o que é do dono nem estoque inteiro', async () => {
  assert.equal((await vai('PUT', '/api/painel/ajustes/pagamento', { pagamento: { quem: { pix: 'mercadopago' }, entrega: true } })).s, 200);
  assert.equal((await vai('PUT', '/api/painel/ajustes/pagamento', { pagamento: { quem: { pix: 'inventado' }, entrega: true } })).s, 400);
  const p = await produto({ variantes: [{ valores: [], estoque: 999, preco: null }] });
  const t = JSON.stringify((await vai('GET', '/api/loja', undefined, { c: '' })).j);
  assert.ok(!t.includes('mercadopago')); assert.ok(!t.includes('999')); assert.ok(!t.includes('dona@'));
  await vai('DELETE', `/api/painel/produtos/${p.id}`);
});

test('preço e frete saem do servidor; total diferente do visto é recusado', async () => {
  const p = await produto(); const v = p.variantes[0].id;
  const r = await compra(v, { totalVisto: 1, itens: [{ variante: v, quantidade: 1, preco: 1 }] }); assert.equal(r.s, 409); assert.equal(estoque(v), 5);
  await vai('PUT', '/api/painel/ajustes/entregas', { entregas: [{ id: 'retirada', nome: 'Retirar', preco: 0, prazo: '', endereco: false, gratisAcima: null }, { id: 'moto', nome: 'Motoboy', preco: 1200, prazo: 'hoje', endereco: true, gratisAcima: 10000 }] });
  const endereco = { cep: '01310-100', rua: 'Paulista', numero: '1', bairro: 'Bela Vista', cidade: 'São Paulo', uf: 'sp' };
  assert.equal((await compra(v, { entrega: 'moto', totalVisto: 6200 })).s, 400); // sem endereço
  const a = await compra(v, { entrega: 'moto', totalVisto: 6200, endereco }); assert.equal(a.s, 201); assert.equal(a.j.frete, 1200);
  const b = await compra(v, { entrega: 'moto', totalVisto: 10000, endereco, itens: [{ variante: v, quantidade: 2 }] }); assert.equal(b.s, 201); assert.equal(b.j.frete, 0);
  assert.equal(estoque(v), 2);
});

test('clicar duas vezes dá um pedido só; não vende o que não tem', async () => {
  const p = await produto({ variantes: [{ valores: [], estoque: 1, preco: null }] }); const v = p.variantes[0].id; const repeticao = rep();
  const [a, b] = await Promise.all([compra(v, { repeticao }), compra(v, { repeticao })]);
  assert.equal(a.j.numero, b.j.numero); assert.equal(estoque(v), 0);
  const c = await compra(v); assert.equal(c.s, 409); assert.deepEqual(c.j.faltas, [{ variante: v, restam: 0 }]);
  for (const quantidade of [0, -1, 1.5, '2']) assert.equal((await compra(v, { itens: [{ variante: v, quantidade }] })).s, 400);
  // o mesmo item em duas linhas soma antes de conferir
  const q = await produto({ variantes: [{ valores: [], estoque: 1, preco: null }] });
  assert.equal((await compra(q.variantes[0].id, { totalVisto: 10000, itens: [1, 2].map(() => ({ variante: q.variantes[0].id, quantidade: 1 })) })).s, 409);
});

test('caminho do pedido, com cancelar e reabrir devolvendo e tirando estoque', async () => {
  const p = await produto(); const v = p.variantes[0].id; const { j } = await compra(v); const anda = (a, d = {}) => vai('POST', `/api/painel/pedidos/${j.numero}/${a}`, d);
  assert.equal((await anda('pago')).s, 200); assert.equal((await anda('pago')).s, 409);
  const pub = (await vai('GET', `/api/pedidos/${j.codigo}`, undefined, { c: '' })).j; assert.equal(pub.qr, null); assert.deepEqual(pub.jeitos, []); for (const k of ['passos', 'email', 'documento', 'nota', 'devolucoes']) assert.ok(!(k in pub));
  assert.equal((await anda('entregue')).s, 409); assert.equal((await anda('enviado', { rastreio: 'BR123' })).j.rastreio, 'BR123');
  assert.equal((await anda('voltar')).j.etapa, 'novo'); await anda('enviado'); assert.equal((await anda('entregue')).j.etapa, 'entregue');
  assert.equal(estoque(v), 4); await anda('cancelado'); assert.equal(estoque(v), 5); assert.equal((await anda('cancelado')).s, 409); assert.equal(estoque(v), 5);
  await vai('PUT', `/api/painel/produtos/${p.id}`, { ...p, variantes: [{ valores: [], estoque: 0, preco: null }] });
  assert.equal((await anda('reaberto')).s, 409); assert.equal(estoque(v), 0);
  assert.equal((await vai('GET', '/api/pedidos/codigo-inventado', undefined, { c: '' })).s, 404);
});

test('pagar na entrega: entregue só fecha com o pagamento confirmado', async () => {
  const p = await produto(); const { j } = await compra(p.variantes[0].id, { pagamento: 'entrega' }); const anda = (a, d = {}) => vai('POST', `/api/painel/pedidos/${j.numero}/${a}`, d);
  assert.equal(j.pix, null); assert.equal((await anda('enviado')).s, 200); assert.equal((await anda('entregue')).s, 409);
  const f = await anda('entregue', { recebeu: true }); assert.ok(f.j.pago); assert.deepEqual(f.j.passos.map((x) => x.passo), ['novo', 'enviado', 'pago', 'entregue']);
});

test('salvar o produto com a tela velha não devolve o que já foi vendido', async () => {
  const p = await produto(); const v = p.variantes[0].id; await compra(v); assert.equal(estoque(v), 4);
  await vai('PUT', `/api/painel/produtos/${p.id}`, { ...p, nome: 'Camisa nova', variantes: [{ valores: [], estoque: 5, estoqueVisto: 5, preco: null }] }); assert.equal(estoque(v), 4);
  await vai('PUT', `/api/painel/produtos/${p.id}`, { ...p, variantes: [{ valores: [], estoque: 15, estoqueVisto: 5, preco: null }] }); assert.equal(estoque(v), 14);
});

test('opções viram combinações com preço e estoque próprios', async () => {
  const p = await produto({ opcoes: [{ nome: 'Cor', valores: [{ nome: 'Azul', cor: '#0000ff' }, { nome: 'Rosa' }] }, { nome: 'Tamanho', valores: [{ nome: 'P' }, { nome: 'M' }] }], variantes: [{ valores: ['Azul', 'M'], estoque: 3, preco: 7000 }] });
  assert.equal(p.variantes.length, 4); const v = p.variantes.find((x) => x.valores.join() === 'Azul,M'); assert.equal(v.preco, 7000);
  const r = await compra(v.id, { totalVisto: 7000 }); assert.equal(r.j.itens[0].opcao, 'Azul, M');
  assert.equal((await vai('POST', '/api/painel/produtos', { nome: 'X', preco: 100, fotos: [], opcoes: [{ nome: 'Cor', valores: [{ nome: 'Azul' }, { nome: 'azul' }] }] })).s, 400);
  assert.equal((await vai('POST', '/api/painel/produtos', { nome: 'X', preco: 100, precoDe: 100, fotos: [], opcoes: [] })).s, 400);
});

test('foto: confere o conteúdo e fica no pedido mesmo se o produto sair', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'); const cab = { 'content-type': 'image/png' };
  assert.equal((await vai('POST', '/api/painel/fotos', Buffer.from('<svg onload=alert(1)>'), { cab })).s, 400);
  const { arquivo } = (await vai('POST', '/api/painel/fotos', png, { cab })).j; const existe = () => fs.existsSync(path.join(pasta, 'fotos', arquivo));
  assert.equal((await vai('POST', '/api/painel/produtos', { nome: 'X', preco: 100, opcoes: [], fotos: [{ arquivo: '../loja.sqlite' }] })).s, 400);
  const p = await produto({ fotos: [{ arquivo }] }); await compra(p.variantes[0].id); await vai('DELETE', `/api/painel/produtos/${p.id}`); assert.ok(existe());
  assert.equal((await vai('GET', '/fotos/..%2floja.sqlite')).s, 404); assert.equal((await fetch(`${base}/fotos/${arquivo}`)).status, 200);
  const b = (await vai('POST', '/api/painel/fotos', png, { cab })).j.arquivo; const q = await produto({ fotos: [{ arquivo: b }] }); await vai('DELETE', `/api/painel/produtos/${q.id}`); assert.ok(!fs.existsSync(path.join(pasta, 'fotos', b)));
});

test('trocar o tipo muda a cara e guarda produtos e pedidos; tirar exemplos não toca no que é da pessoa', async () => {
  const antes = await tudo(); const t = TIPOS.find((x) => x.id === 'doces');
  const r = await vai('PUT', '/api/painel/ajustes/aparencia', { tipo: 'doces', recado: '', visual: t.visual }); assert.equal(r.s, 200);
  const d = await tudo(); assert.equal(d.loja.tipo, 'doces'); assert.equal(d.loja.nome, 'Passo'); assert.equal(d.produtos.length, antes.produtos.length); assert.equal(d.pedidos.length, antes.pedidos.length);
  await vai('POST', '/api/painel/exemplos', {}); assert.ok((await tudo()).produtos.some((p) => p.nome === 'Bolinho de chocolate'));
  await vai('DELETE', '/api/painel/exemplos'); const f = await tudo(); assert.equal(f.produtos.length, antes.produtos.filter((p) => !p.exemplo).length);
});

test('clientes saem dos pedidos e podem ser apagados', async () => {
  const p = await produto(); const { j } = await compra(p.variantes[0].id, { telefone: '+55 21 97777-6666', nome: 'Bia' });
  const c = (await vai('GET', '/api/painel/clientes')).j.clientes.find((x) => x.telefone === '21977776666'); assert.equal(c.nome, 'Bia'); assert.equal(c.gastou, 0);
  assert.equal((await vai('DELETE', '/api/painel/clientes/21977776666')).s, 409); await vai('POST', `/api/painel/pedidos/${j.numero}/cancelado`, {});
  assert.equal((await vai('DELETE', '/api/painel/clientes/21977776666')).s, 200); assert.ok(!JSON.stringify(await tudo()).includes('21977776666'));
});

test('loja fechada não recebe pedido', async () => {
  const p = await produto(); await vai('PUT', '/api/painel/ajustes/geral', { nome: 'Passo', aberta: false }); assert.equal((await compra(p.variantes[0].id)).s, 409); assert.equal(estoque(p.variantes[0].id), 5);
  await vai('PUT', '/api/painel/ajustes/geral', { nome: 'Passo', aberta: true });
});

test('enxurrada de pedidos do mesmo lugar é segurada', async () => {
  let ult; for (let i = 0; i < 21; i += 1) ult = await vai('POST', '/api/pedidos', {}, { c: '', cab: { 'x-forwarded-for': '201.9.9.9' } }); assert.equal(ult.s, 429);
});

test('CPF e CNPJ, inclusive o CNPJ com letras', () => {
  assert.ok(cpfValido('52998224725')); assert.ok(!cpfValido('52998224724')); assert.ok(!cpfValido('11111111111')); assert.ok(cnpjValido('11222333000181')); assert.ok(cnpjValido('12ABC34501DE35')); assert.ok(!cnpjValido('11222333000182'));
});

test('todo tipo de loja tem letra, fotos e cores que dão para ler', () => {
  for (const t of TIPOS) {
    for (const f of [...t.exemplos.flatMap((e) => e.fotos.map((x) => `exemplos/${x.arquivo}.webp`)), ...t.fotosColecoes.filter(Boolean), ...t.pagina.mosaico]) assert.ok(fs.existsSync(`public/${f}`), `${t.id} ${f}`);
    assert.ok(FONTES.some((f) => f.id === t.visual.fonte), t.id);
    for (const [fundo, tinta, botao] of t.cores) { const p = paleta({ fundo, tinta, botao }); assert.ok(contraste(p.tinta, p.fundo) >= 3, `${t.id} ${fundo}`); assert.ok(contraste(p.textoBotao, p.botao) >= 4.5, `${t.id} ${botao}`); }
    for (const e of t.exemplos) for (const f of e.fotos) if (f.fundo) { const p = paleta(t.visual, f.fundo); assert.ok(contraste(p.tinta, p.fundo) >= 3); }
  }
});

test('coleção guarda produtos, ganha página e some sem levar os produtos', async () => {
  const p = await produto(); const c = (await vai('POST', '/api/painel/colecoes', { nome: 'Verão', descricao: '', foto: null, produtos: [p.id, 99999] })).j;
  assert.deepEqual(c.produtos, [p.id]); assert.ok((await vai('GET', '/api/loja', undefined, { c: '' })).j.colecoes.some((x) => x.slug === c.slug));
  assert.equal((await vai('POST', '/api/painel/colecoes', { nome: '', produtos: [] })).s, 400);
  assert.equal((await vai('POST', '/api/painel/colecoes', { nome: 'X', foto: '../../etc/passwd', produtos: [] })).s, 400);
  assert.equal((await vai('DELETE', `/api/painel/colecoes/${c.id}`)).s, 200); assert.ok((await tudo()).produtos.some((x) => x.id === p.id));
});

test('cupom desconta no servidor, respeita mínimo, validade e limite', async () => {
  const p = await produto({ nome: 'Com cupom' }); const v = p.variantes[0].id; const cup = (d) => vai('POST', '/api/painel/cupons', { tipo: 'percentual', valor: 10, minimo: 0, limite: null, comeca: null, acaba: null, ativo: true, ...d });
  assert.equal((await cup({ codigo: 'DEZ', limite: 1 })).s, 201); assert.equal((await cup({ codigo: 'dez' })).s, 400); assert.equal((await cup({ codigo: 'DEMAIS', valor: 101 })).s, 400);
  assert.equal((await compra(v, { cupom: 'DEZ', totalVisto: 5000 })).s, 409, 'total sem o desconto não passa');
  const r = await compra(v, { cupom: 'dez', totalVisto: 4500 }); assert.equal(r.s, 201); assert.equal(r.j.desconto, 500);
  assert.notEqual((await compra(v, { cupom: 'DEZ', totalVisto: 4500 })).s, 201, 'limite de um uso');
  await cup({ codigo: 'CARO', minimo: 9000 }); assert.notEqual((await compra(v, { cupom: 'CARO', totalVisto: 4500 })).s, 201);
  await cup({ codigo: 'VELHO', acaba: Date.now() - 1000 }); assert.notEqual((await compra(v, { cupom: 'VELHO', totalVisto: 4500 })).s, 201);
});

test('regras do pedido valem no servidor', async () => {
  const p = await produto({ nome: 'Com regra', variantes: [{ valores: [], estoque: 50, preco: null }] }); const v = p.variantes[0].id; const antes = (await tudo()).loja; const regra = (r) => vai('PUT', '/api/painel/ajustes/regras', { regras: { ...antes.regras, ...r } });
  assert.equal((await regra({ minimo: 9000 })).s, 200); assert.notEqual((await compra(v)).s, 201);
  await regra({ itens: 2 }); assert.notEqual((await compra(v, { itens: [{ variante: v, quantidade: 3 }], totalVisto: 15000 })).s, 201);
  await regra({ descontoPix: 10 }); assert.equal((await compra(v, { totalVisto: 4500 })).s, 409); assert.equal((await compra(v)).s, 201); // o desconto é só do Pix
  await regra({ foraDoHorario: false }); await vai('PUT', '/api/painel/ajustes/horarios', { horarios: antes.horarios.map((h) => ({ ...h, aberto: false })) }); assert.notEqual((await compra(v)).s, 201);
  await vai('PUT', '/api/painel/ajustes/horarios', { horarios: antes.horarios }); await regra({}); assert.equal((await compra(v)).s, 201);
});

test('entrada de estoque soma, tira e nunca fica negativa', async () => {
  const p = await produto({ nome: 'Contado' }); const v = p.variantes[0].id; const mexe = (quantidade) => vai('POST', '/api/painel/estoque', { linhas: [{ variante: v, quantidade }] });
  assert.equal((await mexe(7)).s, 200); assert.equal(estoque(v), 12); await mexe(-2); assert.equal(estoque(v), 10); await mexe(-50); assert.ok(estoque(v) >= 0);
  assert.notEqual((await mexe(1.5)).s, 200);
});

test('análise conta só o que foi pago e não foi cancelado', async () => {
  const antes = (await vai('GET', '/api/painel/analises?dias=30')).j.agora; const p = await produto({ nome: 'Analisado', custo: 2000 }); const v = p.variantes[0].id;
  const a = (await compra(v)).j; await compra(v); assert.equal((await vai('POST', `/api/painel/pedidos/${a.numero}/pago`, {})).s, 200);
  let d = (await vai('GET', '/api/painel/analises?dias=30')).j; assert.equal(d.agora.total - antes.total, 5000); assert.equal(d.agora.pedidos - antes.pedidos, 1); assert.equal(d.produtos.find((x) => x.id === p.id).lucro, 3000); assert.equal(d.serie.length, 30);
  await vai('POST', `/api/painel/pedidos/${a.numero}/cancelado`, {}); d = (await vai('GET', '/api/painel/analises?dias=30')).j; assert.equal(d.agora.total, antes.total);
});

test('rascunho e arquivado não aparecem nem vendem; e-mail repetido entra uma vez', async () => {
  for (const situacao of ['rascunho', 'arquivado']) { const p = await produto({ nome: `Oculto ${situacao}`, situacao }); assert.ok(!(await vai('GET', '/api/loja', undefined, { c: '' })).j.produtos.some((x) => x.id === p.id)); assert.notEqual((await compra(p.variantes[0].id)).s, 201); }
  for (const email of ['a@b.com', 'A@b.com']) assert.ok((await vai('POST', '/api/novidades', { email }, { c: '' })).s < 300); assert.equal((await tudo()).inscritos.length, 1); assert.equal((await vai('POST', '/api/novidades', { email: 'nada' }, { c: '' })).s, 400);
  assert.ok(!JSON.stringify((await vai('GET', '/api/loja', undefined, { c: '' })).j).includes('"custo"'), 'o custo nunca sai do painel');
});

test('loja da primeira versão se atualiza sem perder produto do dono', async () => {
  const { atualizarLoja } = await import('../server/produtos.mjs'); const { lojaPadrao } = await import('../server/banco.mjs'); const d = fs.mkdtempSync(path.join(os.tmpdir(), 'velha-')); const b = abrirBanco(d);
  try {
    const l = lojaPadrao('suplementos', 'Velha'); delete l.pagina; b.guardar('loja', l); const agora = Date.now();
    const cols = b.todos('PRAGMA table_info(produtos)').filter((c) => c.notnull && c.dflt_value === null && !c.pk).map((c) => c.name); const val = { nome: 'Meu', slug: 'meu', descricao: '', categoria: '', preco: 100, opcoes: '[]', criado_em: agora, exemplo: 0 }; const usa = [...new Set([...cols, 'exemplo'])];
    b.faz(`INSERT INTO produtos (${usa.join()}) VALUES (${usa.map(() => '?').join()})`, ...usa.map((c) => val[c] ?? 0));
    atualizarLoja(b); assert.ok(b.ler('loja').pagina.frase); assert.deepEqual(b.todos('SELECT nome FROM produtos').map((x) => x.nome), ['Meu']);
  } finally { b.fechar(); fs.rmSync(d, { recursive: true, force: true }); }
});

test('sair e trocar a senha derrubam as sessões certas', async () => {
  const outra = (await vai('POST', '/api/entrar', { email: 'dona@loja.com', senha: 'senha-grande' })).r.headers.get('set-cookie').split(';')[0];
  assert.equal((await vai('POST', '/api/painel/senha', { atual: 'errada', nova: 'outra-senha' })).s, 400);
  assert.equal((await vai('POST', '/api/painel/senha', { atual: 'senha-grande', nova: 'outra-senha' })).s, 200);
  assert.equal((await vai('GET', '/api/painel/tudo', undefined, { c: outra })).s, 401); assert.equal((await vai('GET', '/api/painel/tudo')).s, 200);
  await vai('POST', '/api/sair', {}); assert.equal((await vai('GET', '/api/painel/tudo')).s, 401);
  let ult; for (let i = 0; i < 12; i += 1) ult = await vai('POST', '/api/entrar', { email: 'x@x.com', senha: 'y' }); assert.equal(ult.s, 429);
});
