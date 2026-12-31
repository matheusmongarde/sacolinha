import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { criarApp } from '../server/app.mjs';
import { abrirBanco } from '../server/banco.mjs';
import { passosSql } from '../server/busca.mjs';
import { REGRAS_TESTE } from './rotas.mjs';
import { atrasado, passoDe } from '../compartilhado/preparo.mjs';
import { diaDaqui } from '../compartilhado/prazo.mjs';

let base; let servidor; let banco; let pasta; let dono = '';
const vai = async (metodo, url, corpo, { c = dono, cab = {} } = {}) => { const r = await fetch(`${base}/api${url}`, { method: metodo, headers: { 'x-loja': '1', cookie: c, ...(corpo !== undefined ? { 'content-type': 'application/json' } : {}), ...cab }, body: corpo === undefined ? undefined : JSON.stringify(corpo) }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j, r }; };
const p = (m, u, d, o) => vai(m, `/painel${u}`, d, o);
const produto = async (nome = 'Camisa', preco = 5000, estoque = 10) => (await p('POST', '/produtos', { nome, descricao: '', categoria: 'Blusas', preco, precoDe: null, custo: 2000, opcoes: [], fotos: [], variantes: [{ valores: [], estoque, preco: null }] })).j;
const E = { cep: '80010-000', rua: 'Rua A', numero: '10', complemento: '', bairro: 'Centro', cidade: 'Curitiba', uf: 'PR' };
const venda = (itens, x = {}) => p('POST', '/vendas', { nome: 'Júlia Conceição', telefone: '(41) 98888-7777', email: 'julia@teste.com', entrega: 'retirada', pagamento: 'recebido', itens, ...x });
const est = (v) => banco.um('SELECT estoque FROM variantes WHERE id = ?', v).estoque;
const entrar = async (email, senha) => { const r = await vai('POST', '/entrar', { email, senha }, { c: '' }); return { s: r.s, c: r.r.headers.get('set-cookie')?.split(';')[0] ?? '' }; };

before(async () => {
  pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'loja-')); banco = abrirBanco(pasta); const app = criarApp(banco);
  await new Promise((ok) => { servidor = app.listen(0, '127.0.0.1', ok); }); base = `http://127.0.0.1:${servidor.address().port}`;
  dono = (await vai('POST', '/comecar', { nome: 'Dona', email: 'dona@loja.com', senha: 'senha-grande', loja: 'Passo', tipo: 'calcados', codigo: app.locals.codigo }, { c: '' })).r.headers.get('set-cookie').split(';')[0];
  await p('PUT', '/ajustes/entregas', { entregas: [{ id: 'retirada', nome: 'Retirar', preco: 0, prazo: '', endereco: false, gratisAcima: null }, { id: 'moto', nome: 'Motoboy', preco: 1200, prazo: '', dias: 1, endereco: true, gratisAcima: null }] });
});
after(() => { servidor.close(); banco.fechar(); fs.rmSync(pasta, { recursive: true, force: true }); });

test('venda à mão entra no caminho, desconta do estoque e guarda quem fez', async () => {
  const a = await produto(); const v = a.variantes[0].id; const r = await venda([{ variante: v, quantidade: 2 }], { desconto: 1000, frete: 500, entrega: 'moto', endereco: E }); assert.equal(r.s, 201, JSON.stringify(r.j)); assert.equal(r.j.total, 9500); assert.equal(r.j.pago, true); assert.equal(est(v), 8); assert.equal(passoDe(r.j), 'separar'); assert.equal(r.j.passos[0].por, 'Dona');
  assert.equal((await venda([{ variante: v, quantidade: 99 }])).s, 409); assert.equal(est(v), 8);
  assert.equal((await venda([{ variante: v, quantidade: 1 }], { pagamento: 'link' })).s, 409);
  assert.equal((await venda([{ variante: v, quantidade: 1 }], { desconto: 99999 })).s, 400);
});

test('separar, embalar, enviar: em lote, sem repetir, e desfaz um passo por vez', async () => {
  const a = await produto(); const ns = []; for (let i = 0; i < 3; i += 1) ns.push((await venda([{ variante: a.variantes[0].id, quantidade: 1 }])).j.numero); const um = async () => (await p('GET', `/pedidos/${ns[0]}`)).j;
  assert.deepEqual((await p('POST', '/preparo', { acao: 'separado', pedidos: ns })).j, { foi: 3, nao: [] }); assert.equal(passoDe(await um()), 'embalar');
  const dobro = (await p('POST', '/preparo', { acao: 'separado', pedidos: ns })); assert.equal(dobro.s, 409); await p('POST', `/pedidos/${ns[0]}/embalado`, {}); assert.equal(passoDe(await um()), 'enviar');
  const parte = (await p('POST', '/preparo', { acao: 'embalado', pedidos: ns })).j; assert.equal(parte.foi, 2); assert.equal(parte.nao[0].pedido, ns[0]);
  await p('POST', `/pedidos/${ns[0]}/desfazer`, {}); assert.equal(passoDe(await um()), 'embalar'); await p('POST', `/pedidos/${ns[0]}/desfazer`, {}); assert.equal(passoDe(await um()), 'separar'); assert.equal((await p('POST', `/pedidos/${ns[0]}/desfazer`, {})).s, 409);
  await p('POST', `/pedidos/${ns[0]}/enviado`, {}); assert.equal(passoDe(await um()), 'caminho'); await p('POST', `/pedidos/${ns[0]}/voltar`, {}); assert.equal(passoDe(await um()), 'enviar');
});

test('a conta do passo é a mesma na tela e no banco, nos três jeitos de trabalhar', async () => {
  const hoje = diaDaqui(Date.now()); const todos = banco.todos('SELECT * FROM pedidos'); banco.faz("UPDATE pedidos SET sai = '2020-01-01', chega = '2020-01-02' WHERE id % 2 = 0"); banco.faz("UPDATE pedidos SET pago_em = NULL, pagamento = 'pix' WHERE id = 1");
  const NOME = { pagar: 'pagar', separar: 'separar', embalar: 'embalar', enviar: 'enviar', caminho: 'caminho', entregue: 'entregues', cancelado: 'cancelados' };
  for (const modo of ['completo', 'separar', 'direto']) for (const { id } of todos) {
    const c = banco.um('SELECT * FROM pedidos WHERE id = ?', id); const x = { ...c, pago: Boolean(c.pago_em), separado: c.separado_em, embalado: c.embalado_em }; const f = passosSql(modo, hoje); const esta = Object.keys(NOME).filter((k) => banco.um(`SELECT 1 FROM pedidos p WHERE p.id = ? AND ${f[NOME[k]]}`, id)); assert.deepEqual(esta, [passoDe(x, modo)], `${modo} ${id}`);
    assert.equal(Boolean(banco.um(`SELECT 1 FROM pedidos p WHERE p.id = ? AND ${f.atrasados}`, id)), atrasado(x, hoje));
  }
  banco.faz("UPDATE pedidos SET pago_em = 1, pagamento = 'whatsapp' WHERE id = 1");
});

test('faltou produto: devolve, dá crédito, troca por outro ou espera', async () => {
  const a = await produto('Bola', 4000, 5); const b = await produto('Peteca', 1000, 5); const c = await produto('Corda', 3000, 1); const va = a.variantes[0].id; const vb = b.variantes[0].id; const vc = c.variantes[0].id;
  const nova = async (x = {}) => (await venda([{ variante: va, quantidade: 2 }, { variante: vb, quantidade: 1 }], { desconto: 900, ...x })).j; let q = await nova(); const item = (y, n) => y.itens.find((i) => i.nome === n).id; const falta = (y, d) => p('POST', `/pedidos/${y.numero}/faltou`, { item: item(y, 'Bola'), quantidade: 1, ...d });
  assert.equal((await falta(q, { como: 'devolver' })).s, 409, 'pago por fora pede confirmação'); const r = await falta(q, { como: 'devolver', porFora: true, zerar: true }); assert.equal(r.s, 200, JSON.stringify(r.j)); assert.match(r.j.recado, /36,00/); q = (await p('GET', `/pedidos/${q.numero}`)).j; assert.equal(q.devolvido, 3600); assert.equal(q.itens[0].faltou, 1); assert.equal(est(va), 0);
  assert.equal(q.lucro.produtos, 4000, 'o que faltou não custou nada'); assert.equal((await p('POST', `/pedidos/${q.numero}/faltou`, { item: q.itens[0].id, quantidade: 2, como: 'credito' })).s, 400);
  banco.faz('UPDATE variantes SET estoque = 9 WHERE id = ?', va); await p('POST', `/pedidos/${q.numero}/cancelado`, {}); assert.equal(est(va), 10, 'cancelar só devolve o que existia');
  q = await nova(); const cr = await falta(q, { como: 'credito' }); assert.match(cr.j.recado, /VALE-/); assert.equal(banco.um('SELECT valor FROM vales ORDER BY id DESC').valor, 3600);
  q = await nova({ pagamento: 'entrega' }); await falta(q, { como: 'devolver' }); q = (await p('GET', `/pedidos/${q.numero}`)).j; assert.equal(q.total, 8100 - 3600); assert.equal(q.devolvido, 0);
  q = await nova(); await falta(q, { como: 'outro', variante: vc }); q = (await p('GET', `/pedidos/${q.numero}`)).j; assert.deepEqual(q.itens.map((i) => [i.nome, i.quantidade, i.preco]), [['Bola', 1, 4000], ['Peteca', 1, 1000], ['Corda', 1, 4000]]); assert.equal(q.total, 8100); assert.equal(est(vc), 0); assert.equal((await falta(q, { como: 'outro', variante: vc })).s, 409);
  const depois = diaDaqui(Date.now() + 5 * 864e5); await falta(q, { como: 'esperar', ate: depois }); q = (await p('GET', `/pedidos/${q.numero}`)).j; assert.equal(q.espera, depois); assert.equal(atrasado(q, diaDaqui(Date.now())), false); assert.equal((await falta(q, { como: 'esperar', ate: '2020-01-01' })).s, 400);
  const so = (await venda([{ variante: vb, quantidade: 1 }])).j; assert.equal((await p('POST', `/pedidos/${so.numero}/faltou`, { item: so.itens[0].id, quantidade: 1, como: 'credito' })).s, 409);
});

test('endereço se corrige antes de sair, e só antes', async () => {
  const a = await produto(); const q = (await venda([{ variante: a.variantes[0].id, quantidade: 1 }], { entrega: 'moto', endereco: E })).j; assert.equal((await p('PUT', `/pedidos/${q.numero}/endereco`, { ...E, numero: '99' })).s, 200); assert.equal((await p('GET', `/pedidos/${q.numero}`)).j.endereco.numero, '99'); assert.equal((await p('PUT', `/pedidos/${q.numero}/endereco`, { ...E, cep: '1' })).s, 400);
  await p('POST', `/pedidos/${q.numero}/enviado`, {}); assert.equal((await p('PUT', `/pedidos/${q.numero}/endereco`, E)).s, 409);
});

test('a busca acha sem acento, por e-mail, telefone, rastreio, número e produto, e pagina', async () => {
  const a = await produto('Tênis Azul'); const q = (await venda([{ variante: a.variantes[0].id, quantidade: 1 }], { nome: 'Íris Araújo', telefone: '21977776666', email: 'iris@mar.com' })).j; banco.faz("UPDATE pedidos SET rastreio = 'AB123456789BR' WHERE id = ?", q.numero); const acha = async (x) => (await p('GET', `/pedidos?q=${encodeURIComponent(x)}`)).j.pedidos.map((y) => y.numero);
  for (const t of ['iris', 'ÍRIS ARAUJO', 'iris@mar.com', '(21) 97777-6666', 'ab123456789', String(q.numero), 'tenis azul']) assert.ok((await acha(t)).includes(q.numero), t); assert.deepEqual(await acha('%'), []); assert.deepEqual(await acha('ninguem mesmo'), []);
  const um = (await p('GET', '/pedidos?por=2')).j; const dois = (await p('GET', '/pedidos?por=2&pagina=1')).j; assert.equal(um.pedidos.length, 2); assert.ok(um.pedidos[1].numero > dois.pedidos[0].numero); assert.equal(um.total, banco.um('SELECT COUNT(*) AS n FROM pedidos').n);
  assert.equal((await p('GET', '/clientes?q=iris@mar.com')).j.clientes[0].telefone, '21977776666'); assert.equal((await p('GET', '/procurar?q=araujo')).j.clientes.length, 1); assert.equal((await p('GET', '/pedidos/999999')).s, 404);
});

test('a ficha soma só o que foi pago e junta tudo numa história', async () => {
  const f = (await p('GET', '/clientes/41988887777')).j; const pagos = f.pedidos.filter((x) => x.pago && x.etapa !== 'cancelado'); assert.equal(f.pagas, pagos.length); assert.equal(f.gastou, pagos.reduce((s, x) => s + x.total - x.devolvido, 0)); assert.equal(f.media, Math.round(f.gastou / f.pagas)); assert.ok(f.leva.length && f.creditos.length);
  const r = await p('POST', '/clientes/41988887777/credito', { valor: 1500, motivo: 'Atraso' }); assert.equal(r.s, 201); assert.match(r.j.codigo, /^VALE-/); assert.equal((await p('POST', '/clientes/41988887777/credito', { valor: 0 })).s, 400); assert.equal((await p('GET', '/clientes/11')).s, 404);
});

test('cada cargo faz só o que é dele, e o servidor corta o que ele não vê', async () => {
  const eq = (await p('GET', '/equipe')).j; assert.deepEqual(eq.cargos.map((c) => c.nome), ['Atendimento', 'Separação', 'Financeiro', 'Catálogo']); const id = (n) => eq.cargos.find((c) => c.nome === n).id; const gente = {};
  for (const n of ['Atendimento', 'Separação', 'Financeiro', 'Catálogo']) { const email = `${id(n)}@loja.com`; assert.equal((await p('POST', '/equipe', { nome: `Pessoa ${n}`, email, senha: 'senha-dela', cargo: id(n) })).s, 201); gente[n] = (await entrar(email, 'senha-dela')).c; }
  const a = await produto('Meia', 1000, 9); const q = (await venda([{ variante: a.variantes[0].id, quantidade: 1 }])).j; const S = { c: gente['Separação'] }; const F = { c: gente.Financeiro }; const A = { c: gente.Atendimento }; const C = { c: gente['Catálogo'] };
  const t = (await p('GET', '/tudo', undefined, S)).j; const visto = t.pedidos.find((x) => x.numero === q.numero); assert.equal(visto.total, 0); assert.equal(visto.lucro, null); assert.equal(visto.telefone, ''); assert.equal(visto.codigo, ''); assert.equal(visto.itens[0].preco, 0); assert.ok(t.produtos.every((x) => x.custo === null)); assert.deepEqual([t.cupons, t.trocas, t.clientes, t.inscritos], [[], [], 0, []]); assert.equal(t.conta.cargo.nome, 'Separação');
  assert.equal((await p('POST', `/pedidos/${q.numero}/separado`, {}, S)).s, 200); assert.equal((await p('GET', `/pedidos/${q.numero}`)).j.passos.at(-1).por, 'Pessoa Separação');
  for (const [m, u, d, o] of [['GET', '/analises', undefined, S], ['GET', '/clientes', undefined, S], ['POST', `/pedidos/${q.numero}/cancelado`, {}, S], ['POST', `/pedidos/${q.numero}/embalado`, {}, F], ['PUT', '/ajustes/geral', { nome: 'X', aberta: true }, A], ['GET', '/equipe', undefined, F], ['POST', '/cargos', {}, C], ['GET', '/pedidos', undefined, C], ['DELETE', `/produtos/${a.id}`, undefined, C], ['GET', '/copia', undefined, A], ['GET', '/planilha/pedidos', undefined, A], ['POST', `/pedidos/${q.numero}/faltou`, { item: q.itens[0].id, quantidade: 1, como: 'credito' }, A]]) assert.equal((await p(m, u, d, o)).s, 403, `${m} ${u}`);
  assert.equal((await p('GET', '/analises', undefined, F)).s, 200); assert.equal((await p('GET', '/planilha/pedidos', undefined, F)).s, 200); assert.equal((await p('PUT', `/produtos/${a.id}`, { ...a, nome: 'Meia longa' }, C)).s, 200);
  assert.equal((await p('GET', `/clientes/41988887777`, undefined, A)).j.pedidos[0].lucro, null);
});

test('ninguém de fora do dono mexe em rota que não foi pensada para cargo', async () => {
  const todas = REGRAS_TESTE(); assert.ok(todas.length > 90); const cargo = (await p('POST', '/cargos', { nome: 'Só avaliações', cor: '#112233', areas: { avaliacoes: 1 }, extras: [] })).j; await p('POST', '/equipe', { nome: 'Bia', email: 'bia@loja.com', senha: 'senha-dela', cargo: cargo.id }); const { c } = await entrar('bia@loja.com', 'senha-dela');
  // Calendário, mural, conversas, ranking e estrelas são de todos os cargos; quem mexe em quê ali dentro está no teste do invasor.
  for (const [m, u] of todas) { if (['GET /tudo', 'GET /procurar', 'POST /senha'].includes(`${m} ${u}`) || /^\/(agenda|mural|conversas|ranking|estrelas)(\/|$)/.test(u)) continue; assert.equal((await p(m, u.replace(/:\w+/g, '1'), m === 'GET' ? undefined : {}, { c })).s, 403, `${m} ${u}`); }
});

test('"ver como" corta igual ao cargo, não grava nada e só o dono usa', async () => {
  const { cargos } = (await p('GET', '/equipe')).j; const s = cargos.find((c) => c.nome === 'Separação').id; const como = { cab: { 'x-ver-como': String(s) } }; assert.ok((await p('GET', '/tudo', undefined, como)).j.pedidos.every((x) => x.total === 0)); assert.equal((await p('GET', '/analises', undefined, como)).s, 403); assert.equal((await p('POST', '/colecoes', { nome: 'X' }, como)).s, 409);
  const { c } = await entrar(`${s}@loja.com`, 'senha-dela'); const f = cargos.find((x) => x.nome === 'Financeiro').id; assert.equal((await p('GET', '/analises', undefined, { c, cab: { 'x-ver-como': String(f) } })).s, 403);
});

test('sair da equipe derruba o acesso na hora, e a conta do dono não muda por ali', async () => {
  const { pessoas, cargos } = (await p('GET', '/equipe')).j; const bia = pessoas.find((x) => x.nome === 'Bia'); const { c } = await entrar('bia@loja.com', 'senha-dela'); await p('PUT', `/equipe/${bia.id}`, { ativa: false }); assert.equal((await p('GET', '/tudo', undefined, { c })).s, 401); assert.equal((await entrar('bia@loja.com', 'senha-dela')).s, 401);
  assert.equal((await p('DELETE', `/cargos/${bia.cargo}`)).s, 409); assert.equal((await p('DELETE', `/equipe/${bia.id}`)).s, 200); assert.equal((await p('DELETE', `/cargos/${bia.cargo}`)).s, 200); const eu = pessoas.find((x) => x.cargo === null); assert.equal((await p('DELETE', `/equipe/${eu.id}`)).s, 409); assert.equal((await p('PUT', `/equipe/${eu.id}`, { cargo: cargos[0].id })).s, 409);
  assert.equal((await p('POST', '/equipe', { nome: 'Z', email: 'dona@loja.com', senha: 'senha-dela', cargo: cargos[0].id })).s, 409);
});

test('pedidos: quem já foi avisado, outro dia combinado e o ritmo da loja', async () => {
  const a = await produto('Ritmo'); const n = (await venda([{ variante: a.variantes[0].id, quantidade: 1 }], { entrega: 'moto', endereco: E })).j.numero; const um = async () => (await p('GET', `/pedidos/${n}`)).j; const hoje = diaDaqui(Date.now()); const mais = (d) => new Date(Date.parse(hoje) + d * 864e5).toISOString().slice(0, 10);
  assert.equal((await um()).avisado, null); assert.equal((await p('POST', `/pedidos/${n}/avisado`, {})).s, 200); const x = await um(); assert.equal(x.avisado.por, 'Dona'); assert.equal(x.etapa, 'novo'); assert.equal(passoDe(x), 'separar');
  for (const dia of [mais(-1), '2026-02-31', 'amanhã', undefined]) assert.equal((await p('PUT', `/pedidos/${n}/prazo`, { dia })).s, 400, String(dia));
  assert.equal((await p('PUT', `/pedidos/${n}/prazo`, { dia: mais(9) })).s, 200); const y = await um(); assert.equal(y.chega, mais(9)); assert.ok(y.sai >= hoje && y.sai <= y.chega);
  const r0 = (await p('GET', '/pedidos/ritmo')).j; assert.equal(r0.dias.length, 14); assert.equal(r0.dias.at(-1).dia, hoje); assert.ok(r0.dias.at(-1).entrou >= 1 && r0.fila >= 1);
  await p('POST', `/pedidos/${n}/enviado`, {}); const r1 = (await p('GET', '/pedidos/ritmo')).j; assert.equal(r1.dias.at(-1).saiu, r0.dias.at(-1).saiu + 1); assert.equal(r1.fila, r0.fila - 1);
  // Passou do dia e não chegou: derruba a nota na hora. Chegou no dia: conta a favor.
  banco.faz('UPDATE pedidos SET chega = ? WHERE id = ?', mais(-2), n); const r2 = (await p('GET', '/pedidos/ritmo')).j; assert.equal(r2.chegaram, r1.chegaram + 1); assert.equal(r2.noDia, r1.noDia);
  await p('PUT', `/pedidos/${n}/prazo`, { dia: hoje }); await p('POST', `/pedidos/${n}/entregue`, { recebeu: true }); const r3 = (await p('GET', '/pedidos/ritmo')).j; assert.equal(r3.noDia, r1.noDia + 1); assert.equal((await p('PUT', `/pedidos/${n}/prazo`, { dia: mais(3) })).s, 409);
});
