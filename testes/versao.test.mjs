import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { maisNova, repositorio } from '../server/versao.mjs';
import { TAR } from '../server/tar.mjs';

const RAIZ = path.join(import.meta.dirname, '..'); const dorme = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
const BOA = "import http from 'node:http';import {DatabaseSync} from 'node:sqlite';import path from 'node:path';const b=new DatabaseSync(path.join(process.env.DADOS,'loja.sqlite'));const n=b.prepare('SELECT COUNT(*) n FROM contas').get().n;const s=http.createServer((q,r)=>r.end('nova '+n));s.listen(process.env.PORTA,'127.0.0.1',()=>process.send('pronta'));process.on('SIGTERM',()=>process.exit(0));";
const RUIM = "import {DatabaseSync} from 'node:sqlite';import path from 'node:path';const b=new DatabaseSync(path.join(process.env.DADOS,'loja.sqlite'));b.exec('DROP TABLE contas');b.close();process.exit(3);";
const livre = () => new Promise((ok) => { const s = http.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });

/** Uma instalação de verdade numa pasta à parte, ligada pelo ligar.mjs, com um GitHub de mentira. */
async function instalada(t, { servidor, monta = "require('fs').mkdirSync('dist');require('fs').writeFileSync('dist/index.html','x')", versao = '9.0.0', noPacote = versao }) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'versao-')); const casa = path.join(base, 'loja'); const dados = path.join(casa, 'dados'); const pac = path.join(base, 'p', 'dono-loja-abc'); fs.mkdirSync(casa); for (const n of ['server', 'compartilhado']) fs.cpSync(path.join(RAIZ, n), path.join(casa, n), { recursive: true });
  fs.symlinkSync(path.join(RAIZ, 'node_modules'), path.join(casa, 'node_modules')); fs.mkdirSync(path.join(casa, 'dist')); fs.writeFileSync(path.join(casa, 'dist', 'index.html'), '<html><head></head><body>antiga</body></html>'); fs.writeFileSync(path.join(casa, 'package.json'), JSON.stringify({ ...JSON.parse(fs.readFileSync(path.join(RAIZ, 'package.json'), 'utf8')), version: '1.0.0', repository: 'github:dono/loja' })); fs.writeFileSync(path.join(casa, 'meu.txt'), 'do dono');
  fs.mkdirSync(path.join(pac, 'server'), { recursive: true }); fs.mkdirSync(path.join(pac, 'dados')); fs.writeFileSync(path.join(pac, 'dados', 'loja.sqlite'), 'não é daqui'); fs.writeFileSync(path.join(pac, 'server', 'index.mjs'), servidor); fs.writeFileSync(path.join(pac, 'monta.cjs'), monta); fs.writeFileSync(path.join(pac, 'package.json'), JSON.stringify({ name: 'loja', version: noPacote, scripts: { build: 'node monta.cjs' } })); fs.writeFileSync(path.join(pac, 'package-lock.json'), JSON.stringify({ name: 'loja', version: noPacote, lockfileVersion: 3, requires: true, packages: { '': { name: 'loja', version: noPacote } } })); execFileSync(TAR, ['-czf', path.join(base, 'p.tgz'), '-C', path.join(base, 'p'), 'dono-loja-abc']);
  const gh = await new Promise((ok) => { const s = http.createServer((q, r) => { if (q.url.endsWith('/releases/latest')) { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify({ tag_name: `v${versao}`, body: '- Coisa nova', published_at: '2026-12-30T12:00:00Z' })); } else r.end(fs.readFileSync(path.join(base, 'p.tgz'))); }).listen(0, '127.0.0.1', () => ok(s)); });
  const porta = await livre(); let fala = ''; const env = { ...process.env, PORTA: String(porta), DADOS: dados, ENDERECO: '127.0.0.1', RECORTE: 'nao', LOJA_VERSOES: `http://127.0.0.1:${gh.address().port}`, LOJA_PRAZO: '8000' }; const liga = () => { const p = spawn(process.execPath, ['server/ligar.mjs'], { cwd: casa, env }); for (const s of [p.stdout, p.stderr]) s.on('data', (b) => { fala += b; }); return p; }; let p = liga();
  const url = `http://127.0.0.1:${porta}`; const espera = async (f, oque) => { for (let i = 0; i < 200; i += 1) { const v = await f().catch(() => null); if (v) return v; await dorme(150); } throw new Error(`${oque} não aconteceu: ${fala}`); }; const mata = () => new Promise((ok) => { if (p.exitCode !== null || p.signalCode) ok(); else { p.once('exit', ok); p.kill('SIGTERM'); } }); t.after(async () => { await mata(); gh.close(); fs.rmSync(base, { recursive: true, force: true }); });
  await espera(() => fetch(url), 'Abrir'); const codigo = /codigo=(\S+)/.exec(fala)[1]; const r = await fetch(`${url}/api/comecar`, { method: 'POST', headers: { 'x-loja': '1', 'content-type': 'application/json' }, body: JSON.stringify({ nome: 'Dona', email: 'd@l.com', senha: 'senha-grande', loja: 'Passo', tipo: 'calcados', codigo }) }); const cookie = r.headers.get('set-cookie').split(';')[0];
  const painel = async (m, u, c) => { const x = await fetch(`${url}/api/painel${u}`, { method: m, headers: { 'x-loja': '1', cookie, 'content-type': 'application/json' }, body: c && JSON.stringify(c) }); return { s: x.status, j: await x.json() }; }; const resultado = () => JSON.parse(fs.readFileSync(path.join(casa, '.atualizacao', 'resultado.json'), 'utf8'));
  return { casa, dados, url, painel, espera, resultado, cookie, base, mata, liga: () => { p = liga(); }, fala: () => fala };
}

test('versões: compara por número e entende o endereço do repositório', () => {
  assert.ok(maisNova('1.10.0', '1.9.9')); assert.ok(maisNova('v2.0.0', '1.9.9')); assert.ok(!maisNova('1.0.0', '1.0.0')); assert.ok(!maisNova('1.0.0', '1.0.1')); assert.ok(!maisNova('2.0.0-beta', '1.0.0')); assert.ok(!maisNova(null, '1.0.0'));
  for (const r of ['github:dono/loja', 'dono/loja', 'https://github.com/dono/loja', { url: 'git+https://github.com/dono/loja.git' }]) assert.equal(repositorio({ repository: r }), 'dono/loja'); for (const r of [undefined, 'https://outro.com/dono/loja', 'dono/loja/../x']) assert.equal(repositorio({ repository: r }), null);
});
test('atualiza num botão: troca o código e mantém os dados e o que é do dono', async (t) => {
  const l = await instalada(t, { servidor: BOA }); assert.equal((await l.painel('POST', '/versao/atualizar', { versao: '9.0.0' })).s, 409); const p = await l.painel('POST', '/versao/procurar'); assert.equal(p.j.nova.versao, '9.0.0'); assert.equal(p.j.pode, true); assert.equal((await l.painel('GET', '/tudo')).j.novaVersao, '9.0.0');
  assert.equal((await l.painel('POST', '/versao/atualizar', { versao: '8.0.0' })).s, 409); assert.equal((await l.painel('POST', '/versao/atualizar', { versao: '9.0.0' })).s, 202); assert.equal((await l.painel('POST', '/versao/atualizar', { versao: '9.0.0' })).s, 409);
  await l.espera(async () => (await (await fetch(l.url)).text()) === 'nova 1', 'A troca'); assert.equal(l.resultado().estado, 'atualizou'); assert.equal(fs.readFileSync(path.join(l.casa, 'meu.txt'), 'utf8'), 'do dono'); assert.ok(fs.existsSync(path.join(l.casa, '.atualizacao', 'anterior', 'server', 'app.mjs'))); assert.ok(!fs.existsSync(path.join(l.casa, '.atualizacao', 'trocando.json')));
});
test('versão que não abre: volta sozinha, com o banco de antes', async (t) => {
  const l = await instalada(t, { servidor: RUIM }); await l.painel('POST', '/versao/procurar'); await l.painel('POST', '/versao/atualizar', { versao: '9.0.0' }); await l.espera(async () => l.resultado().estado === 'voltou', 'A volta'); const d = await l.espera(async () => { const x = await l.painel('GET', '/versao'); return x.s === 200 && x.j; }, 'Reabrir');
  assert.equal(d.atual, '1.0.0'); assert.equal(d.ultima.estado, 'voltou'); assert.equal(d.estado, 'parado'); assert.ok(fs.lstatSync(path.join(l.casa, 'node_modules')).isSymbolicLink());
});
test('versão que não monta, ou pacote trocado: a loja nem para', async (t) => {
  await Promise.all([{ servidor: BOA, monta: 'process.exit(1)' }, { servidor: BOA, noPacote: '8.0.0' }].map(async (x) => { const l = await instalada(t, x); await l.painel('POST', '/versao/procurar'); await l.painel('POST', '/versao/atualizar', { versao: '9.0.0' }); const d = await l.espera(async () => { const y = (await l.painel('GET', '/versao')).j; return y.estado === 'erro' && y; }, 'O erro'); assert.ok(d.erro); assert.equal(d.atual, '1.0.0'); assert.ok(!fs.existsSync(path.join(l.casa, '.atualizacao', 'nova'))); assert.equal(l.fala().match(/Loja:/g).length, 1); }));
});
test('luz que cai no meio da troca: ao ligar de novo, volta para a versão de antes', async (t) => {
  const l = await instalada(t, { servidor: BOA }); await l.mata(); const c = path.join(l.casa, '.atualizacao'); fs.mkdirSync(path.join(c, 'anterior'), { recursive: true }); fs.mkdirSync(path.join(c, 'nova', 'compartilhado'), { recursive: true }); fs.cpSync(l.dados, path.join(c, 'banco'), { recursive: true });
  fs.renameSync(path.join(l.casa, 'dist'), path.join(c, 'anterior', 'dist')); fs.mkdirSync(path.join(l.casa, 'dist')); fs.renameSync(path.join(l.casa, 'compartilhado'), path.join(c, 'anterior', 'compartilhado')); fs.writeFileSync(path.join(c, 'trocando.json'), JSON.stringify({ de: '1.0.0', para: '9.0.0', nomes: ['dist', 'compartilhado'] })); l.liga();
  const d = await l.espera(async () => { const x = await l.painel('GET', '/versao'); return x.s === 200 && x.j; }, 'Reabrir'); assert.equal(d.atual, '1.0.0'); assert.equal(d.ultima.estado, 'voltou'); assert.match(await (await fetch(l.url)).text(), /antiga/);
});
test('cópias: uma por dia, só as últimas, e o arquivo para baixar abre inteiro sem a chave das conexões', async (t) => {
  const l = await instalada(t, { servidor: BOA }); fs.writeFileSync(path.join(l.dados, 'fotos', 'a.webp'), 'foto'); fs.writeFileSync(path.join(l.dados, 'chave-mestra'), 'segredo'); assert.equal((await fetch(`${l.url}/api/painel/copia`)).status, 401);
  const r = await fetch(`${l.url}/api/painel/copia`, { headers: { cookie: l.cookie, 'x-loja': '1' } }); assert.equal(r.status, 200); const a = path.join(l.base, 'c.tgz'); fs.writeFileSync(a, Buffer.from(await r.arrayBuffer())); const nomes = execFileSync(TAR, ['-tzf', a]).toString(); assert.match(nomes, /loja\.sqlite/); assert.match(nomes, /fotos\/a\.webp/); assert.doesNotMatch(nomes, /chave/);
  const f = path.join(l.base, 'c'); fs.mkdirSync(f); execFileSync(TAR, ['-xzf', a, '-C', f]); const b = new DatabaseSync(path.join(f, 'loja.sqlite')); assert.equal(b.prepare('SELECT email FROM contas').get().email, 'd@l.com'); b.close();
  const { criarCopias } = await import('../server/copias.mjs'); const { abrirBanco } = await import('../server/banco.mjs'); const banco = abrirBanco(path.join(l.base, 'outro')); let dia = 0; const c = criarCopias(banco, { agora: () => Date.now() + dia * 864e5, guardar: 3 }); for (dia = 0; dia < 5; dia += 1) { assert.equal(c.hoje(), true); assert.equal(c.hoje(), false); } assert.equal(c.listar().length, 3); banco.fechar();
});
