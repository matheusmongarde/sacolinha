import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { contaDo } from '../compartilhado/conta.mjs';
import { abrirTeste, encherLoja } from '../server/teste.mjs';

const nova = () => fs.mkdtempSync(path.join(os.tmpdir(), 'loja-teste-'));

test('a loja de teste nasce cheia, com a conta certa e só gente inventada', async (t) => {
  const pasta = nova(); const b = abrirTeste(pasta); t.after(() => { b.fechar(); fs.rmSync(pasta, { recursive: true, force: true }); }); await encherLoja(b);
  const n = (s) => b.um(`SELECT COUNT(*) AS n FROM ${s}`).n;
  for (const x of ['pedidos', 'trocas', 'devolucoes', 'notas_fiscais', 'assinaturas', 'sacolas', 'esperas', 'avaliacoes', 'campanhas', 'cupons', 'juntos', 'colecoes', 'vales', 'equipe_eventos', 'equipe_mural', 'equipe_mensagens']) assert.ok(n(x) > 0, `${x} ficou vazio`);
  assert.ok(n('pedidos') > 600); assert.equal(n('pedidos WHERE total < 0 OR total <> subtotal - desconto + frete - credito'), 0); assert.equal(n('pedidos WHERE teste = 1'), 0);
  for (const e of ['novo', 'enviado', 'entregue', 'cancelado']) assert.ok(n(`pedidos WHERE etapa = '${e}'`) > 0, e);
  for (const e of ['pedida', 'chegou', 'feita', 'recusada']) assert.ok(n(`trocas WHERE estado = '${e}'`) > 0, e);
  assert.equal(n("pedidos WHERE email NOT LIKE '%.exemplo' OR telefone NOT LIKE '__90000%'"), 0); assert.equal(n("contas WHERE email NOT LIKE '%.exemplo'"), 0); assert.equal(n('sessoes'), 0);
  const agora = Date.now(); assert.equal(n(`pedido_passos WHERE quando > ${agora}`), 0); assert.equal(n(`rastros WHERE quando > ${agora}`), 0); assert.equal(n(`trocas WHERE criada_em > ${agora}`), 0);
  assert.deepEqual(b.todos('PRAGMA foreign_key_check'), []);
});

test('testar, comprar como visita, reiniciar e começar a sua do zero', async (t) => {
  const pasta = nova(); const porta = await new Promise((k) => { const s = net.createServer().listen(0, () => { const { port } = s.address(); s.close(() => k(port)); }); });
  let proc; const liga = () => new Promise((k, x) => { let tudo = ''; proc = spawn(process.execPath, ['server/index.mjs'], { cwd: path.join(import.meta.dirname, '..'), env: { ...process.env, DADOS: pasta, PORTA: String(porta), LOJA_PAI: '' } }); const le = (d) => { tudo += d; const m = tudo.match(/codigo=(\w+)/); if (m) k(m[1]); }; proc.stdout.on('data', le); proc.stderr.on('data', le); proc.on('exit', () => x(new Error(tudo))); });
  const desliga = () => new Promise((k) => { proc.on('exit', k); proc.kill(); }); t.after(async () => { await desliga(); fs.rmSync(pasta, { recursive: true, force: true }); });
  const vai = async (metodo, rota, corpo, cookie = '') => { const r = await fetch(`http://localhost:${porta}/api${rota}`, { method: metodo, headers: { 'x-loja': '1', 'content-type': 'application/json', cookie }, body: corpo && JSON.stringify(corpo) }); return { status: r.status, d: await r.json(), cookie: r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') }; };
  let codigo = await liga(); const eu = async (c) => (await vai('GET', '/eu', null, c)).d;
  assert.equal((await vai('POST', '/testar', { codigo: 'errado' })).status, 403); assert.ok(!fs.existsSync(path.join(pasta, 'teste')));
  // Dois cliques ao mesmo tempo abrem uma loja só.
  const [a, a2] = await Promise.all([vai('POST', '/testar', { codigo }), vai('POST', '/testar', { codigo })]); assert.equal(a.status, 200); assert.equal(a2.status, 200); const dono = a.cookie;
  assert.deepEqual([(await eu(dono)).teste, (await eu(dono)).nova, (await eu('')).nova], [true, false, true]); const antes = (await vai('GET', '/painel/tudo', null, dono)).d; assert.equal(antes.teste, true); assert.ok(antes.recebe.pix); assert.equal((await vai('GET', '/painel/tudo')).status, 401);

  const loja = (await vai('GET', '/loja')).d; const p = loja.produtos.find((x) => x.nome === 'Caixa de Som'); const v = p.variantes.find((x) => x.estoque > 3); const preco = v.preco ?? p.preco; const itens = [{ variante: v.id, quantidade: 1 }]; const frete = await vai('POST', '/frete', { cep: '30130000', itens }); assert.equal(frete.status, 200); const entrega = frete.d.opcoes.find((o) => /Demonstração/.test(o.nome)); assert.ok(entrega);
  const compra = await vai('POST', '/pedidos', { repeticao: crypto.randomUUID(), itens, nome: 'Visita Curiosa', telefone: '31900000001', email: 'visita@cliente.exemplo', documento: '00000000191', entrega: entrega.id, pagamento: 'pix', totalVisto: contaDo({ subtotal: preco, entrega, cupom: null, pagamento: 'pix', descontoPix: 5 }).total, endereco: { cep: '30130000', rua: 'Rua A', numero: '1', complemento: '', bairro: 'Centro', cidade: 'Belo Horizonte', uf: 'MG' } });
  assert.equal(compra.status, 201, JSON.stringify(compra.d)); const pedido = compra.d.codigo; await vai('POST', `/pedidos/${pedido}/pagar`, { meio: 'pix' }); const paga = await vai('POST', `/painel/demonstracao/${pedido}`, { resultado: 'pago' }); assert.equal(paga.status, 200, JSON.stringify(paga.d));
  const feito = (await vai('GET', '/painel/tudo', null, dono)).d.pedidos[0]; assert.equal(feito.nome, 'Visita Curiosa'); assert.equal(feito.pago, true); assert.ok(!feito.teste);

  // Desligou o computador: a loja de teste continua lá, com o que foi mexido.
  await desliga(); codigo = await liga(); assert.equal((await eu(dono)).conta?.nome, 'Duda Moraes'); assert.equal((await vai('GET', '/painel/tudo', null, dono)).d.pedidos[0].nome, 'Visita Curiosa');
  assert.equal((await vai('POST', '/teste/sair', { codigo: 'errado' })).status, 403); const sai = await vai('POST', '/teste/sair', {}, dono); assert.equal(sai.status, 200); assert.ok(!fs.existsSync(path.join(pasta, 'teste')));
  const minha = await vai('POST', '/comecar', { codigo: sai.d.codigo, nome: 'Dona', email: 'dona@loja.com', senha: 'senha-grande', loja: 'Passo', tipo: 'calcados', exemplos: true }); assert.equal(minha.status < 300, true, JSON.stringify(minha.d));
  const tudo = (await vai('GET', '/painel/tudo', null, minha.cookie)).d; assert.equal(tudo.teste, false); assert.equal(tudo.pedidos.length, 0); assert.equal(tudo.loja.nome, 'Passo'); assert.equal((await vai('POST', '/testar', { codigo })).status, 409);
});
