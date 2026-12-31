/** Os avisos que também podem ir pelo WhatsApp, e se já nascem ligados quando o ZapFlow é conectado. @type {Record<string, boolean>} */
export const PELO_ZAP = { recebido: false, falta: false, pago: true, enviado: true, chegando: true, entregue: false, cancelado: true, devolvido: true, nota: false, trocaPedida: false, trocaAprovada: true, trocaRecusada: false, trocaFeita: true, avaliar: false };
/** @param {{ zap?: boolean } | undefined} a @param {string} tipo */
export const vaiPeloZap = (a, tipo) => Object.hasOwn(PELO_ZAP, tipo) && (a?.zap ?? PELO_ZAP[tipo]);
