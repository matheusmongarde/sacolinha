// Compre junto: o desconto de levar o conjunto. A sacola mostra com esta conta e o servidor cobra com ela.
/** @param {{ tipo: string, valor: number }} j @param {number} soma */
export const descontoDo = (j, soma) => (j.tipo === 'valor' ? (j.valor < soma ? j.valor : 0) : Math.min(Math.max(0, soma - 1), Math.round((soma * j.valor) / 100))); // desconto do tamanho do conjunto não vale: sairia de graça na opção mais barata
/** Cada unidade entra num conjunto só. Quando dá para montar mais de um, ganha o que desconta mais, com as opções mais caras primeiro.
 * @param {{ produto: number, preco: number, quantidade: number }[]} itens @param {{ id: number, nome: string, produtos: number[], tipo: string, valor: number }[]} juntos */
export function contaJunto(itens, juntos) {
  /** @type {Map<number, { preco: number, q: number }[]>} */
  const tem = new Map(); for (const i of itens) tem.set(i.produto, [...(tem.get(i.produto) ?? []), { preco: i.preco, q: i.quantidade }]); for (const l of tem.values()) l.sort((a, b) => b.preco - a.preco);
  /** @type {{ id: number, nome: string, vezes: number, valor: number }[]} */
  const quais = []; let total = 0;
  for (;;) {
    let bom = null;
    for (const j of juntos) { const l = j.produtos.map((p) => tem.get(p)?.find((x) => x.q > 0)); if (!l.length || !l.every(Boolean)) continue; const v = descontoDo(j, l.reduce((s, x) => s + x.preco, 0)); if (v > 0 && (!bom || v > bom.v)) bom = { j, l, v }; }
    if (!bom) return { total, quais };
    const n = Math.min(...bom.l.map((x) => x.q)); for (const x of bom.l) x.q -= n; total += bom.v * n;
    const q = quais.find((x) => x.id === bom.j.id); if (q) { q.vezes += n; q.valor += bom.v * n; } else quais.push({ id: bom.j.id, nome: bom.j.nome, vezes: n, valor: bom.v * n });
  }
}
