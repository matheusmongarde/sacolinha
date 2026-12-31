// As regras da troca, uma só vez: a página mostra com elas e o servidor decide com elas.
// 7 dias para desistir (art. 49) e 30 ou 90 para defeito (art. 26) são o piso do Código de Defesa do Consumidor: a loja pode dar mais, nunca menos.
export const PISO = { dias: 7, defeito: 30 };
export const MOTIVOS = [
  { id: 'desistiu', nome: 'Mudei de ideia', foto: false }, { id: 'tamanho', nome: 'Não serviu', foto: false },
  { id: 'defeito', nome: 'Veio com defeito', foto: true }, { id: 'errado', nome: 'Veio errado', foto: true },
];
export const daLoja = (motivo) => ['defeito', 'errado'].includes(motivo);
export const diasDe = (motivo, regras) => (daLoja(motivo) ? regras.defeito : regras.dias);

/** Quanto vale o que volta. O desconto da compra é dividido por igual, e a soma de várias trocas nunca passa do que foi pago.
 * @param {{ subtotal: number, desconto: number, frete: number, antes: number, agora: number, comFrete: boolean }} x `antes`: o que já voltou, em preço cheio. */
export function valorDaTroca({ subtotal, desconto, frete, antes, agora, comFrete }) {
  const parte = (v) => (subtotal ? Math.round((v * (subtotal - desconto)) / subtotal) : 0);
  const itens = parte(antes + agora) - parte(antes); const f = comFrete ? frete : 0;
  return { itens, frete: f, total: itens + f };
}
export const comBonus = (valor, bonus) => valor + Math.round((valor * bonus) / 100);
