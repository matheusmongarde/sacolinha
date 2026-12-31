// As contas do clube, uma só vez: a tela mostra com elas e o servidor cobra com elas.
export const DIA = 864e5;
const BRASILIA = 3 * 36e5;
/** Mesmo dia do mês seguinte, no horário de Brasília. Quem assina dia 31 cai no último dia dos meses curtos.
 * @param {number} t @param {number} [n] */
export function somaMeses(t, n = 1) { const d = new Date(t - BRASILIA); const dia = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n); d.setUTCDate(Math.min(dia, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate())); return d.getTime() + BRASILIA; }
/** `doProduto`: desconto só daquele produto. Vazio, vale o do clube.
 * @param {number} preco @param {number} doClube @param {number | null} [doProduto] */
export const precoClube = (preco, doClube, doProduto = null) => Math.max(1, preco - Math.round((preco * (doProduto ?? doClube)) / 100));
/** O frete grátis do clube é uma regra de frete como as outras. @param {any} c */
export const regraClube = (c) => (c?.frete.liga ? [{ id: 'clube', liga: true, nome: c.nome, minimo: c.frete.minimo, ufs: [], produtos: [], primeira: false, teto: c.frete.teto, vale: c.frete.vale }] : []);
