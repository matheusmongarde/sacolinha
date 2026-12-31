import { fork } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { Aviso } from './erro.mjs';

// Acha o produto na foto com um modelo que roda aqui mesmo. A foto não vai para site nenhum.
// Os endereços apontam para uma versão fixa, e o arquivo só é usado se a impressão digital bater.
export const TAMANHO = 1024 * 1024 * 3;
export const MODELOS = {
  forte: { url: 'https://huggingface.co/onnx-community/BiRefNet_lite-ONNX/resolve/de15b22ba131738a16dff04aab8bdf8dc32e3ac1/onnx/model.onnx', soma: '5600024376f572a557870a5eb0afb1e5961636bef4e1e22132025467d0f03333', bytes: 224005088 },
  leve: { url: 'https://huggingface.co/onnx-community/ormbg-ONNX/resolve/034e2d884afbab897e10e78fc5bb566b29533fd6/onnx/model.onnx', soma: '2830b6f461809cdc7e2f15d19fc1a898b14ad53504640d4147b525d53ebb09c9', bytes: 176116019 },
};

/** O forte chega a 6 GB de memória enquanto trabalha; o leve, a 1 GB. Num servidor, vale o limite do contêiner. */
export function nivelPara(memoria, pedido = process.env.RECORTE) {
  if (pedido === 'nao') return null;
  if (pedido === 'forte' || pedido === 'leve') return pedido;
  return memoria >= 12e9 ? 'forte' : memoria >= 1.8e9 ? 'leve' : null;
}
const memoria = () => { const c = process.constrainedMemory?.() || 0; return c > 0 && c < os.totalmem() ? c : os.totalmem(); };
const temMotor = () => { try { createRequire(import.meta.url).resolve('onnxruntime-node'); return true; } catch { return false; } };

export function criarRecorte(pasta, { nivel = temMotor() ? nivelPara(memoria()) : null, modelos = MODELOS, filho = path.join(import.meta.dirname, 'recorte-filho.mjs'), descanso = 9e4, prazo = 18e4 } = {}) {
  let baixando = null; let baixado = 0; let erro = ''; let p = null; let dorme; let fila = Promise.resolve(); let esperando = 0;
  const onde = () => path.join(pasta, 'modelos', `${nivel}-${modelos[nivel].soma.slice(0, 12)}.onnx`);
  const pronto = () => Boolean(nivel) && fs.existsSync(onde());
  const estado = () => ({ nivel, pronto: pronto(), baixando: Boolean(baixando), quanto: nivel ? Math.min(1, baixado / modelos[nivel].bytes) : 0, megas: nivel ? Math.round(modelos[nivel].bytes / 1e6) : 0, erro });

  async function descer() {
    const m = modelos[nivel]; const fim = onde(); const meio = `${fim}.parcial`; fs.mkdirSync(path.dirname(fim), { recursive: true });
    const saida = await fs.promises.open(meio, 'w'); const h = crypto.createHash('sha256');
    try {
      const r = await fetch(m.url, { signal: AbortSignal.timeout(18e5) }); if (!r.ok || !r.body) throw new Error(`resposta ${r.status}`);
      for await (const b of r.body) { baixado += b.length; if (baixado > m.bytes) throw new Error('veio maior que o esperado'); h.update(b); await saida.writeFile(b); }
      if (h.digest('hex') !== m.soma) throw new Error('o arquivo não é o esperado');
      await saida.close(); fs.renameSync(meio, fim);
    } catch (e) { await saida.close().catch(() => {}); fs.rmSync(meio, { force: true }); throw e; }
  }
  function baixar() {
    if (nivel && !pronto() && !baixando) { erro = ''; baixado = 0; baixando = descer().catch((e) => { console.error('Tira-fundo:', e.message); erro = 'Não consegui baixar o tira-fundo. Confira a internet e tente de novo.'; }).finally(() => { baixando = null; }); }
    return estado();
  }

  const fechar = () => { clearTimeout(dorme); if (p) { p.removeAllListeners(); p.on('error', () => {}); p.kill(); p = null; } };
  const rodar = (rgb) => new Promise((ok, no) => {
    clearTimeout(dorme); p ??= fork(filho, [onde(), nivel], { serialization: 'advanced', stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
    const parar = (e) => { clearTimeout(t); fechar(); no(e); };
    const t = setTimeout(() => parar(new Aviso('A foto demorou demais. Tente de novo.', 503)), prazo);
    p.removeAllListeners();
    p.once('exit', () => { p = null; parar(Object.assign(new Error('o processo caiu'), { caiu: true })); }); p.once('error', parar);
    p.once('message', (m) => { if (m.erro) { parar(new Error(m.erro)); return; } clearTimeout(t); dorme = setTimeout(fechar, descanso); dorme.unref(); ok(Buffer.from(m.alfa)); });
    p.send({ rgb }, (e) => { if (e) parar(e); });
  });

  /** Recebe a foto em 1024 x 1024 (RGB) e devolve quanto cada ponto é produto, de 0 a 255. Uma foto por vez. */
  // Recarregou a página no meio? A foto continua sendo feita, e quem pede a mesma de novo pega o trabalho que já estava andando.
  const feitas = new Map();
  function mascara(rgb) {
    if (!Buffer.isBuffer(rgb) || rgb.length !== TAMANHO) return Promise.reject(new Aviso('Não entendi essa foto.'));
    const k = crypto.createHash('sha256').update(rgb).digest('base64'); const ja = feitas.get(k); if (ja) return ja;
    const p = fazer(rgb); feitas.set(k, p); p.catch(() => feitas.delete(k)); while (feitas.size > 13) feitas.delete(feitas.keys().next().value); return p;
  }
  async function fazer(rgb) {
    if (!pronto()) throw new Aviso('O tira-fundo ainda não foi baixado.', 409);
    if (esperando >= 12) throw new Aviso('Tem muita foto na fila. Espere um pouco.', 429);
    esperando += 1; const vez = fila.then(() => rodar(rgb)); fila = vez.catch(() => {});
    try { return await vez; } catch (e) {
      if (e instanceof Aviso) throw e;
      console.error('Tira-fundo:', e.message);
      // Faltou memória para o forte: daqui em diante usa o leve.
      if (e.caiu && nivel === 'forte') { nivel = 'leve'; throw new Aviso('Faltou memória para essa foto. Tente de novo: agora vai no modo leve.', 503); }
      throw new Aviso('Não consegui tirar o fundo dessa foto.', 503);
    } finally { esperando -= 1; }
  }
  return { estado, baixar, mascara, fechar };
}
