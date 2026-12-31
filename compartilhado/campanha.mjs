// A campanha com hora marcada: quanto cada produto custa enquanto ela vale.
import { precoClube } from './clube.mjs';
/** O produto está na campanha? Sem lista, a loja inteira está. */
export const naLista = (c, produto) => (!c ? null : !c.itens.length ? { produto, preco: null } : c.itens.find((i) => i.produto === produto) ?? null);
/** `valor`: preço da opção; `base`: preço do produto. Quem marcou um preço em reais marcou o do produto; opção mais cara acompanha na mesma proporção. Campanha nunca aumenta preço. */
export function precoNaCampanha(c, produto, valor, base) {
  const i = naLista(c, produto); if (!i) return valor;
  const v = i.preco !== null ? Math.round((valor * i.preco) / base) : valor - Math.round((valor * c.desconto) / 100); return Math.min(valor, Math.max(1, v));
}
/** Quem é do clube, na campanha: soma os dois quando o dono quer, senão paga o menor.
 * @param {{ antes: number, agora: number, doClube: number, doProduto?: number | null, soma?: boolean }} x */
export const precoDoSocio = ({ antes, agora, doClube, doProduto = null, soma = false }) => (agora < antes && !soma ? Math.min(agora, precoClube(antes, doClube, doProduto)) : precoClube(agora, doClube, doProduto));
