import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Aviso } from './erro.mjs';
import { TAR } from './tar.mjs';

const VERSAO = /^v?(\d+)\.(\d+)\.(\d+)$/;
const partes = (v) => VERSAO.exec(String(v ?? ''))?.slice(1).map(Number) ?? null;
export const maisNova = (a, b) => { const [x, y] = [partes(a), partes(b)]; if (!x || !y) return false; const i = x.findIndex((n, k) => n !== y[k]); return i >= 0 && x[i] > y[i]; };
export const repositorio = (p) => { const r = typeof p.repository === 'string' ? p.repository : p.repository?.url ?? ''; return /^(?:github:|(?:git\+)?https:\/\/github\.com\/)?([\w-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(r)?.[1] ?? null; };
const TETO = 300 * 1024 * 1024;

/** Olha se saiu versão nova e deixa ela pronta numa pasta ao lado. Quem troca os arquivos é o ligar.mjs, com a loja parada. */
export function criarVersao(banco, { raiz, buscar = fetch, agora = Date.now, trocar = null, rodar = rodarNpm, api = process.env.LOJA_VERSOES || 'https://api.github.com' }) {
  const eu = JSON.parse(fs.readFileSync(path.join(raiz, 'package.json'), 'utf8')); const repo = repositorio(eu); const casa = path.join(raiz, '.atualizacao'); const nova = path.join(casa, 'nova');
  let estado = 'parado'; let erro = '';
  const pede = (url, espera) => buscar(url, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'loja' }, signal: AbortSignal.timeout(espera) });
  const guardada = () => { const v = banco.ler('versao'); return v && maisNova(v.versao, eu.version) ? v : null; };
  async function procurar() {
    if (!repo) return null; const r = await pede(`${api}/repos/${repo}/releases/latest`, 15e3).catch(() => null); if (r?.status === 404) { banco.guardar('versao', null); banco.guardar('versao-vista', agora()); return null; }
    if (!r?.ok) throw new Aviso(r?.status === 403 || r?.status === 429 ? 'O GitHub pediu para esperar um pouco. Tente de novo daqui a uma hora.' : 'Não consegui falar com o GitHub agora. Tente de novo daqui a pouco.', 502);
    const d = await r.json(); banco.guardar('versao-vista', agora()); banco.guardar('versao', partes(d.tag_name) ? { versao: String(d.tag_name).replace(/^v/, ''), notas: String(d.body ?? '').slice(0, 6000), quando: Date.parse(d.published_at) || null, pacote: `${api}/repos/${repo}/tarball/${d.tag_name}` } : null); return guardada();
  }
  async function preparar(v) {
    fs.rmSync(nova, { recursive: true, force: true }); fs.mkdirSync(nova, { recursive: true }); const pacote = path.join(casa, 'pacote.tar.gz');
    const r = await pede(v.pacote, 10 * 6e4); if (!r.ok || !r.body) throw new Error('O download da versão nova falhou.'); let n = 0;
    await pipeline(Readable.fromWeb(r.body), async function* (s) { for await (const b of s) { n += b.length; if (n > TETO) throw new Error('A versão nova veio grande demais.'); yield b; } }, fs.createWriteStream(pacote));
    await rodarNo(TAR, ['-xzf', pacote, '-C', nova, '--strip-components=1'], nova); fs.rmSync(pacote, { force: true });
    const p = JSON.parse(fs.readFileSync(path.join(nova, 'package.json'), 'utf8')); if (p.version !== v.versao || !fs.existsSync(path.join(nova, 'server', 'index.mjs'))) throw new Error('O pacote que chegou não é o da versão nova.');
    estado = 'montando'; await rodar(nova, ['ci', '--include=dev', '--no-audit', '--no-fund']); await rodar(nova, ['run', 'build']); if (!fs.existsSync(path.join(nova, 'dist', 'index.html'))) throw new Error('A versão nova não montou.');
    fs.writeFileSync(path.join(casa, 'plano.json'), JSON.stringify({ de: eu.version, para: v.versao }));
  }
  return {
    repo, procurar,
    /** Uma vez por dia, sem reclamar se a internet cair. */
    async vigiar() { if (repo && agora() - (banco.ler('versao-vista') ?? 0) > 864e5) await procurar().catch(() => undefined); },
    painel() {
      const v = guardada(); let ultima = null; try { ultima = JSON.parse(fs.readFileSync(path.join(casa, 'resultado.json'), 'utf8')); } catch { /* nunca atualizou */ }
      return { atual: eu.version, segue: Boolean(repo), pode: Boolean(trocar), nova: v && { versao: v.versao, notas: v.notas, quando: v.quando }, vista: banco.ler('versao-vista'), estado, erro, ultima };
    },
    /** Responde na hora e segue sozinho: montar leva uns minutos, com a loja vendendo. */
    atualizar(versao) {
      if (!trocar) throw new Aviso('Ligue a loja com "npm start" para atualizar por aqui.', 409); if (!['parado', 'erro'].includes(estado)) throw new Aviso('A atualização já está andando.', 409); const v = guardada(); if (!v || v.versao !== versao) throw new Aviso('Essa versão não está mais disponível. Procure de novo.', 409);
      estado = 'baixando'; erro = ''; preparar(v).then(() => { estado = 'trocando'; setTimeout(trocar, 1500); }, (e) => { console.error('Atualização:', e); erro = e.message; estado = 'erro'; fs.rmSync(nova, { recursive: true, force: true }); });
    },
  };
}

function rodarNo(cmd, args, pasta, opcoes = {}) {
  return new Promise((ok, ruim) => {
    let fim = ''; const p = spawn(cmd, args, { cwd: pasta, stdio: ['ignore', 'pipe', 'pipe'], ...opcoes }); const t = setTimeout(() => p.kill('SIGKILL'), 15 * 6e4); for (const s of [p.stdout, p.stderr]) s.on('data', (b) => { fim = (fim + b).slice(-3000); });
    p.on('error', (e) => { clearTimeout(t); ruim(e); }); p.on('close', (c) => { clearTimeout(t); if (c === 0) ok(); else { console.error(fim); ruim(new Error('A versão nova não montou neste computador. A sua loja continua na versão de antes.')); } });
  });
}
/** Pelo npm start, o npm diz onde ele mora. No servidor, ele está no caminho do sistema. */
function rodarNpm(pasta, args) {
  const env = { ...process.env, NODE_ENV: 'development', ...(process.platform === 'linux' ? { ONNXRUNTIME_NODE_INSTALL: 'skip' } : {}) }; for (const k of Object.keys(env)) if (/^npm_(config_local_prefix|package|lifecycle)/.test(k)) delete env[k];
  return process.env.npm_execpath ? rodarNo(process.execPath, [process.env.npm_execpath, ...args], pasta, { env }) : rodarNo('npm', args, pasta, { env, shell: process.platform === 'win32' });
}
