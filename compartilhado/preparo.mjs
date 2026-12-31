// O caminho de um pedido dentro da loja. A tela e o servidor usam a mesma conta.
/** @typedef {'pagar' | 'separar' | 'embalar' | 'enviar' | 'caminho' | 'entregue' | 'cancelado'} Passo */
export const COMO_PREPARA = /** @type {const} */ ([['completo', 'Separar, embalar e enviar'], ['separar', 'Separar e enviar'], ['direto', 'Só enviar']]);
/** Em que passo o pedido está. `preparo`: como esta loja trabalha.
 * @param {{ etapa: string, pago: boolean, pagamento: string, separado?: number | null, embalado?: number | null }} p @param {string} preparo @returns {Passo} */
export function passoDe(p, preparo = 'completo') {
  if (p.etapa === 'cancelado') return 'cancelado'; if (p.etapa === 'entregue') return 'entregue'; if (p.etapa === 'enviado') return 'caminho';
  if (!p.pago && !['entrega', 'whatsapp'].includes(p.pagamento)) return 'pagar'; if (preparo === 'direto' || p.embalado) return 'enviar';
  if (!p.separado) return 'separar'; return preparo === 'completo' ? 'embalar' : 'enviar';
}
/** Passou do dia: não saiu quando devia, ou saiu e não chegou. Quem espera produto só atrasa depois do dia combinado.
 * @param {{ etapa: string, pago: boolean, pagamento: string, sai?: string | null, chega?: string | null, espera?: string | null }} p @param {string} hoje */
export function atrasado(p, hoje) {
  if (p.etapa === 'enviado') return Boolean(p.chega && p.chega < hoje); if (p.etapa !== 'novo' || (!p.pago && !['entrega', 'whatsapp'].includes(p.pagamento))) return false;
  return p.espera ? p.espera < hoje : Boolean(p.sai && p.sai < hoje);
}
