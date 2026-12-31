// A conta do pedido, uma só: a tela mostra com ela e o servidor cobra com ela.
export const freteDe = (entrega, subtotal) => (entrega.gratisAcima !== null && subtotal >= entrega.gratisAcima ? 0 : entrega.preco);

/** junto: o desconto de levar o conjunto, que sai antes de tudo: cupom e Pix contam sobre o que sobrou.
 * descontoPix: porcentagem para quem paga no Pix. credito: quanto a pessoa tem na loja. O desconto do Pix vale só sobre o que ela paga no Pix.
 * @param {{ subtotal: number, junto?: number, entrega?: any, cupom?: { tipo: 'percentual' | 'valor' | 'frete', valor: number } | null, pagamento?: string, descontoPix?: number, credito?: number }} pedido */
export function contaDo({ subtotal: cheio, junto = 0, entrega, cupom = null, pagamento, descontoPix = 0, credito: saldo = 0 }) {
  const subtotal = cheio - junto; let frete = entrega ? freteDe(entrega, subtotal) : 0; let desconto = 0;
  if (cupom?.tipo === 'percentual') desconto = Math.round((subtotal * cupom.valor) / 100);
  if (cupom?.tipo === 'valor') desconto = Math.min(cupom.valor, subtotal);
  if (cupom?.tipo === 'frete' && entrega?.cupomVale !== false) frete = 0;
  const tudo = subtotal - desconto + frete; const credito = Math.min(saldo, tudo);
  const pix = pagamento === 'pix' && descontoPix > 0 ? Math.round((Math.min(subtotal - desconto, tudo - credito) * descontoPix) / 100) : 0;
  return { frete, desconto, pix, credito, total: tudo - credito - pix };
}

/** Em quantas vezes sem juros este valor pode ser pago. A tela promete com ela e o servidor cobra com ela.
 * @param {number} total @param {{ parcelas?: number, parcelaMin?: number }} regras */
export function semJurosAte(total, regras) { const n = Math.min(regras?.parcelas || 0, Math.floor(total / Math.max(regras?.parcelaMin || 0, 500))); return n > 1 ? n : 1; }
