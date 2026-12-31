import { isIP } from 'node:net';
import { Fora } from './chamar.mjs';

/** Este computador ou a rede de dentro: lá a chave pode ir sem https. */
const deDentro = (cru) => { const h = cru.replace(/^\[|\]$/g, '').toLowerCase(); const v = isIP(h); if (v === 4) return /^(127|10)\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(h); if (v === 6) return h === '::1' || /^f[cd]|^fe[89ab]/.test(h); return h === 'localhost' || h.endsWith('.local') || (!h.includes('.') && !h.includes(':')); };
/** O endereço de um sistema que a própria pessoa instalou. Aceita colado de qualquer jeito, até com a página aberta junto. */
export function arrumarEndereco(v, nome) {
  let u; try { u = new URL(/^https?:\/\//i.test(v) ? v : `http${deDentro(v.startsWith('[') ? v.split(']')[0] : v.split(/[:/]/)[0]) ? '' : 's'}://${v}`); } catch { throw new Fora(`Confira o endereço do ${nome}. É o que aparece no navegador quando ele está aberto.`, { definitivo: true }); }
  if (u.username || u.password) throw new Fora('O endereço não leva usuário nem senha.', { definitivo: true });
  if (u.protocol === 'http:' && !deDentro(u.hostname)) throw new Fora(`Use o endereço com https: sem ele, a chave do ${nome} viajaria aberta.`, { definitivo: true });
  return u;
}
