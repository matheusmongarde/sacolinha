// Liga a loja e fica por perto. Quando uma versão nova está pronta, troca os arquivos com a loja parada,
// confere se ela abre e, se não abrir, põe tudo de volta. Só usa o que vem no Node: os pacotes também são trocados.
import { fork } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const raiz = path.join(import.meta.dirname, '..'); const casa = path.join(raiz, '.atualizacao'); const dados = path.resolve(process.env.DADOS || path.join(raiz, 'dados'));
const nova = path.join(casa, 'nova'); const antes = path.join(casa, 'anterior'); const plano = path.join(casa, 'plano.json'); const marca = path.join(casa, 'trocando.json'); const banco = path.join(casa, 'banco');
export const TROCA = 75; const PRAZO = Number(process.env.LOJA_PRAZO) || 9e4;
const FORA = new Set(['dados', '.atualizacao', '.git', '.env', path.relative(raiz, dados).split(path.sep)[0]]);
const ler = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } }; const some = (p) => fs.rmSync(p, { recursive: true, force: true });
const ARQUIVOS = ['loja.sqlite', 'loja.sqlite-wal', 'loja.sqlite-shm'];
const banca = (de, para) => { for (const a of ARQUIVOS) { some(path.join(para, a)); if (fs.existsSync(path.join(de, a))) fs.copyFileSync(path.join(de, a), path.join(para, a)); } };

function trocar(p) {
  some(antes); some(banco); fs.mkdirSync(antes, { recursive: true }); fs.mkdirSync(banco, { recursive: true, mode: 0o700 }); banca(dados, banco);
  const nomes = fs.readdirSync(nova).filter((n) => !FORA.has(n) && (n !== 'instalar.sh' || fs.existsSync(path.join(raiz, n)))); fs.writeFileSync(marca, JSON.stringify({ ...p, nomes })); some(plano);
  for (const n of nomes) { if (fs.existsSync(path.join(raiz, n))) fs.renameSync(path.join(raiz, n), path.join(antes, n)); fs.renameSync(path.join(nova, n), path.join(raiz, n)); }
}
/** Vale também para uma troca que parou no meio: só mexe no que já tinha saído do lugar. */
function voltar(p) {
  for (const n of p.nomes) { const guardado = fs.existsSync(path.join(antes, n)); const chegou = !fs.existsSync(path.join(nova, n)); if (chegou || guardado) some(path.join(raiz, n)); if (guardado) fs.renameSync(path.join(antes, n), path.join(raiz, n)); }
  banca(banco, dados); fechar(p, 'voltou');
}
function fechar(p, estado) { fs.writeFileSync(path.join(casa, 'resultado.json'), JSON.stringify({ estado, de: p.de, para: p.para, quando: Date.now() })); some(marca); some(nova); some(banco); if (estado === 'voltou') some(antes); }

let filho; let parando = false;
function ligar(prova) {
  let pronta = false; filho = fork(path.join(raiz, 'server', 'index.mjs'), { cwd: raiz, env: { ...process.env, LOJA_PAI: '1' } }); const prazo = prova && setTimeout(() => filho.kill('SIGKILL'), PRAZO);
  filho.on('message', (m) => { if (m !== 'pronta') return; pronta = true; clearTimeout(prazo); if (prova) { fechar(prova, 'atualizou'); console.log(`\n  Loja atualizada para a versão ${prova.para}.\n`); } });
  filho.on('exit', (codigo, sinal) => {
    clearTimeout(prazo); if (parando) process.exit(0);
    if (prova && !pronta) { console.error(`\n  A versão ${prova.para} não abriu. Voltando para a ${prova.de}.\n`); voltar(prova); ligar(); return; }
    const p = codigo === TROCA && ler(plano); if (!p) process.exit(codigo === TROCA ? 1 : codigo ?? (sinal ? 1 : 0));
    try { trocar(p); } catch (e) { console.error(e); const m = ler(marca); if (m) voltar(m); else { some(plano); some(nova); } ligar(); return; }
    ligar(ler(marca));
  });
}
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { parando = true; filho?.kill(s); setTimeout(() => process.exit(0), 5000).unref(); });
const parada = ler(marca); if (parada) { console.log('\n  A última atualização parou no meio. Voltando para a versão de antes.\n'); voltar(parada); } some(plano);
ligar();
