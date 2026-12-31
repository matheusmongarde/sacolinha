const DESCONTO = (c) => (c.tipo === 'frete' ? 'frete grátis' : c.tipo === 'percentual' ? `${c.valor}% de desconto` : `${(c.valor / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} de desconto`);
/** A frase do cupom, com o mínimo quando tem: ninguém descobre a regra só no fim da compra. */
export const fraseDoCupom = (c) => `Use o cupom ${c.codigo} e ganhe ${DESCONTO(c)}${c.minimo ? ` em compras a partir de ${(c.minimo / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}` : ''}.`;
/** Troca {nome} e {produto} pelos da pessoa. Sem produto para oferecer, a frase que falava dele sai inteira. */
export function escrever(modelo, { nome, produto = null, cupom = null }) {
  const linhas = String(modelo).split('\n').map((l) => (produto || !l.includes('{produto}') ? l : l.split(/(?<=[.!?])\s+/).filter((f) => !f.includes('{produto}')).join(' ')));
  const t = linhas.join('\n').replaceAll('{nome}', () => String(nome).trim().split(/\s+/)[0]).replaceAll('{produto}', () => produto ?? '').trim();
  return cupom ? `${t}\n\n${fraseDoCupom(cupom)}` : t;
}
