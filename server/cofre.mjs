import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/** Guarda as chaves das conexões embaralhadas. A chave mestra fica num arquivo à parte: quem copiar só o banco não lê nada. */
export function criarCofre(pasta) {
  let mestra;
  const chave = () => {
    if (mestra) return mestra;
    if (process.env.CHAVE_MESTRA) { mestra = crypto.createHash('sha256').update(process.env.CHAVE_MESTRA).digest(); return mestra; }
    const arquivo = path.join(pasta, 'chave-mestra');
    try { fs.writeFileSync(arquivo, crypto.randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' }); } catch (e) { if (e.code !== 'EEXIST') throw e; }
    mestra = Buffer.from(fs.readFileSync(arquivo, 'utf8').trim(), 'hex');
    if (mestra.length !== 32) { mestra = undefined; throw new Error('O arquivo chave-mestra está estragado.'); }
    return mestra;
  };
  return {
    fechar(valor, dono) {
      const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', chave(), iv); c.setAAD(Buffer.from(dono));
      const corpo = Buffer.concat([c.update(JSON.stringify(valor), 'utf8'), c.final()]);
      return [iv, c.getAuthTag(), corpo].map((x) => x.toString('base64url')).join('.');
    },
    abrir(guardado, dono) {
      const [iv, selo, corpo] = guardado.split('.').map((x) => Buffer.from(x, 'base64url'));
      const d = crypto.createDecipheriv('aes-256-gcm', chave(), iv); d.setAAD(Buffer.from(dono)); d.setAuthTag(selo);
      return JSON.parse(Buffer.concat([d.update(corpo), d.final()]).toString('utf8'));
    },
  };
}
