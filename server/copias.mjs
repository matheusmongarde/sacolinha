import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TAR } from './tar.mjs';

const NOME = /^loja-\d{4}-\d{2}-\d{2}\.sqlite$/;
/** Uma cópia do banco por dia, com a loja ligada, e a pasta toda para baixar. */
export function criarCopias(banco, { agora = Date.now, guardar = 7 } = {}) {
  const pasta = path.join(banco.pasta, 'copias');
  const listar = () => (fs.existsSync(pasta) ? fs.readdirSync(pasta).filter((n) => NOME.test(n)).sort().reverse() : []).map((nome) => { const s = fs.statSync(path.join(pasta, nome)); return { nome, quando: s.mtimeMs, tamanho: s.size }; });
  const copiar = (destino) => { const meio = `${destino}.meio`; fs.rmSync(meio, { force: true }); banco.faz('VACUUM INTO ?', meio); fs.chmodSync(meio, 0o600); fs.renameSync(meio, destino); };
  return {
    listar,
    hoje() {
      const d = new Date(agora()); const nome = `loja-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.sqlite`; const destino = path.join(pasta, nome); if (fs.existsSync(destino)) return false;
      fs.mkdirSync(pasta, { recursive: true, mode: 0o700 }); copiar(destino); for (const x of listar().slice(guardar)) fs.rmSync(path.join(pasta, x.nome), { force: true }); return true;
    },
    /** Banco e fotos num arquivo só. A chave das conexões fica de fora: sem ela, quem achar o arquivo não usa as suas contas. */
    baixar(r) {
      const meio = fs.mkdtempSync(path.join(os.tmpdir(), 'copia-')); const limpa = () => fs.rmSync(meio, { recursive: true, force: true });
      try { copiar(path.join(meio, 'loja.sqlite')); } catch (e) { limpa(); throw e; }
      const t = spawn(TAR, ['-czf', '-', '-C', meio, 'loja.sqlite', '-C', path.resolve(banco.pasta), 'fotos'], { stdio: ['ignore', 'pipe', 'ignore'] });
      r.set({ 'Content-Type': 'application/gzip', 'Content-Disposition': `attachment; filename="loja-${new Date(agora()).toISOString().slice(0, 10)}.tar.gz"`, 'Cache-Control': 'no-store' });
      // Arquivo pela metade não pode parecer inteiro: se der erro, a conexão cai e o navegador avisa.
      t.on('error', () => { limpa(); r.destroy(); }); t.on('close', (c) => { limpa(); if (c) r.destroy(); else r.end(); }); r.on('close', () => t.kill()); t.stdout.pipe(r, { end: false });
    },
  };
}
