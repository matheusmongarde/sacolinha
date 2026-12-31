import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Aviso } from './erro.mjs';

export const EXEMPLO = /^exemplos\/[a-z0-9-]+\.webp$/;
// O "-r" marca foto sem fundo: a loja mostra solta, na cor dela.
/** O nome tem de ser texto: numa lista, o teste passaria e a tela quebraria depois. */
export const fotoVale = (x, exemplo = false) => typeof x === 'string' && (ENVIADA.test(x) || (exemplo && EXEMPLO.test(x)));
export const ENVIADA = /^[0-9a-f]{32}(-r)?\.(webp|png|jpg)$/;

/** O tipo sai do conteúdo, nunca do nome que o navegador mandou. */
function tipoDaFoto(b) {
  if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  if (b.length > 8 && b.readUInt32BE(0) === 0x89504e47) return 'png';
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  return null;
}

export function guardarFoto(banco, b, solta = false) {
  const ext = Buffer.isBuffer(b) ? tipoDaFoto(b) : null;
  if (!ext) throw new Aviso('Esse arquivo não é uma foto que eu consiga usar. Mande JPG, PNG ou WebP.');
  const nome = `${crypto.randomBytes(16).toString('hex')}${solta ? '-r' : ''}.${ext}`;
  fs.writeFileSync(path.join(banco.pasta, 'fotos', nome), b);
  return nome;
}

/** Toda foto que a página da loja usa: cartão, logo e a do link. */
export const fotosDaPagina = (p) => [...(p?.mosaico ?? []), ...(p?.categorias ?? []).map((c) => c.foto), p?.logo, p?.divulga?.foto].filter(Boolean);
/** Apaga do disco só o que ninguém usa mais. Foto que está num pedido fica, para o pedido antigo não perder a imagem. */
export function limparFoto(banco, arquivo) {
  if (!ENVIADA.test(arquivo)) return;
  if (banco.um('SELECT 1 FROM fotos WHERE arquivo = ? UNION SELECT 1 FROM pedido_itens WHERE foto = ? UNION SELECT 1 FROM colecoes WHERE foto = ? UNION SELECT 1 FROM trocas WHERE instr(fotos, ?) UNION SELECT 1 FROM avaliacoes WHERE instr(fotos, ?)', arquivo, arquivo, arquivo, arquivo, arquivo)) return;
  if (fotosDaPagina(banco.ler('loja')?.pagina).includes(arquivo)) return;
  fs.rmSync(path.join(banco.pasta, 'fotos', arquivo), { force: true });
}

/** Foto enviada e nunca salva num produto: some depois de um dia. */
export function varrerFotos(banco) {
  const pasta = path.join(banco.pasta, 'fotos');
  for (const f of fs.readdirSync(pasta)) if (Date.now() - fs.statSync(path.join(pasta, f)).mtimeMs > 864e5) limparFoto(banco, f);
}
