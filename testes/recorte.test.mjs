import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { criarApp } from '../server/app.mjs';
import { abrirBanco } from '../server/banco.mjs';
import { ENVIADA, guardarFoto, limparFoto } from '../server/fotos.mjs';
import { criarRecorte, nivelPara, TAMANHO } from '../server/recorte.mjs';

const ARQ = Buffer.from('modelo de mentira'); const soma = crypto.createHash('sha256').update(ARQ).digest('hex'); const filho = path.join(import.meta.dirname, 'filho-falso.mjs');
let site; let url; const pastas = []; const abertos = [];
const pasta = () => { const p = fs.mkdtempSync(path.join(os.tmpdir(), 'recorte-')); pastas.push(p); return p; };
const novo = (x = {}) => { const r = criarRecorte(pasta(), { nivel: 'forte', modelos: { forte: { url, soma, bytes: ARQ.length }, leve: { url, soma, bytes: ARQ.length } }, filho, ...x }); abertos.push(r); return r; };
const descer = async (r) => { r.baixar(); for (let i = 0; i < 100 && r.estado().baixando; i += 1) await new Promise((ok) => setTimeout(ok, 10)); return r.estado(); };
before(async () => { site = http.createServer((q, r) => r.end(ARQ)); await new Promise((ok) => site.listen(0, '127.0.0.1', ok)); url = `http://127.0.0.1:${site.address().port}/m.onnx`; });
after(() => { abertos.forEach((r) => r.fechar()); site.close(); pastas.forEach((p) => fs.rmSync(p, { recursive: true, force: true })); });

test('o modelo combina com a memória da máquina', () => {
  assert.equal(nivelPara(16e9, ''), 'forte'); assert.equal(nivelPara(4e9, ''), 'leve'); assert.equal(nivelPara(1e9, ''), null);
  assert.equal(nivelPara(1e9, 'leve'), 'leve'); assert.equal(nivelPara(64e9, 'nao'), null);
});

test('baixa uma vez, confere e recorta', async () => {
  const r = novo(); await assert.rejects(r.mascara(Buffer.alloc(TAMANHO)), /ainda não foi baixado/);
  assert.equal((await descer(r)).pronto, true);
  const [a, b] = await Promise.all([r.mascara(Buffer.alloc(TAMANHO)), r.mascara(Buffer.alloc(TAMANHO))]);
  assert.equal(a.length, 1024 * 1024); assert.equal(a[0], 255); assert.equal(a.at(-1), 0); assert.deepEqual(a, b);
  assert.equal(r.mascara(Buffer.alloc(TAMANHO, 7)), r.mascara(Buffer.alloc(TAMANHO, 7)), 'a mesma foto pedida de novo pega o trabalho que já estava andando');
  await assert.rejects(r.mascara(Buffer.alloc(10)), /Não entendi/);
});

test('arquivo trocado no caminho não é usado', async () => {
  const r = novo({ modelos: { forte: { url, soma: 'f'.repeat(64), bytes: ARQ.length } } }); const e = await descer(r);
  assert.equal(e.pronto, false); assert.match(e.erro, /Não consegui baixar/);
});

test('se o modelo forte cair por memória, passa para o leve e a loja continua de pé', async () => {
  const r = novo(); await descer(r); await assert.rejects(r.mascara(Buffer.alloc(TAMANHO, 255)), /modo leve/);
  assert.equal(r.estado().nivel, 'leve'); await descer(r); assert.equal((await r.mascara(Buffer.alloc(TAMANHO)))[0], 255);
});

test('foto sem fundo fica marcada no nome, e o nome não aceita outra coisa', () => {
  const p = pasta(); const banco = abrirBanco(p); const png = Buffer.from('89504e470d0a1a0a00', 'hex');
  const a = guardarFoto(banco, png, true); const b = guardarFoto(banco, png); assert.match(a, /^[0-9a-f]{32}-r\.png$/); assert.match(b, /^[0-9a-f]{32}\.png$/);
  assert.ok(ENVIADA.test(a) && ENVIADA.test(b)); assert.ok(!ENVIADA.test(`../${a}`) && !ENVIADA.test(a.replace('-r', '-x')));
  limparFoto(banco, a); assert.ok(!fs.existsSync(path.join(p, 'fotos', a))); banco.fechar();
});

test('só quem está logado usa o tira-fundo', async () => {
  const p = pasta(); const banco = abrirBanco(p); const app = criarApp(banco, { recorte: novo() }); const s = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)); });
  const b = `http://127.0.0.1:${s.address().port}/api/painel/recorte`; const h = { 'x-loja': '1' };
  assert.equal((await fetch(b, { headers: h })).status, 401); assert.equal((await fetch(`${b}/baixar`, { method: 'POST', headers: h })).status, 401); assert.equal((await fetch(b, { method: 'POST', headers: { ...h, 'content-type': 'application/octet-stream' }, body: Buffer.alloc(TAMANHO) })).status, 401);
  s.close(); banco.fechar();
});
