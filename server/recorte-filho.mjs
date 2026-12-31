// Roda separado da loja: o modelo ocupa muita memória, e fechar este processo é o jeito certo de devolver tudo.
import os from 'node:os';
import ort from 'onnxruntime-node';

const [, , arquivo, tipo] = process.argv; const LADO = 1024; const N = LADO * LADO;
const [media, desvio] = tipo === 'forte' ? [[0.485, 0.456, 0.406], [0.229, 0.224, 0.225]] : [[0, 0, 0], [1, 1, 1]];
try { os.setPriority(10); } catch { /* sem permissão: segue na prioridade normal */ }
const sessao = ort.InferenceSession.create(arquivo, { enableCpuMemArena: false, enableMemPattern: false, intraOpNumThreads: Math.max(1, Math.min(8, Math.floor(os.availableParallelism() / 2))) });

process.on('message', async ({ rgb }) => {
  try {
    const s = await sessao; const x = new Float32Array(3 * N);
    for (let k = 0; k < 3; k += 1) for (let i = 0; i < N; i += 1) x[k * N + i] = (rgb[i * 3 + k] / 255 - media[k]) / desvio[k];
    const r = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, LADO, LADO]) }); const o = r[s.outputNames[0]].data;
    const alfa = new Uint8Array(N); for (let i = 0; i < N; i += 1) alfa[i] = Math.round(255 * Math.min(1, Math.max(0, tipo === 'forte' ? 1 / (1 + Math.exp(-o[i])) : o[i])));
    process.send({ alfa });
  } catch (e) { process.send({ erro: String(e?.message || e) }); }
});
process.on('disconnect', () => process.exit(0));
