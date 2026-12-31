import { Aviso, centavos, texto } from './erro.mjs';

const VALE = "pago_em IS NOT NULL AND etapa <> 'cancelado' AND teste = 0 AND juntos IS NOT NULL";
const ler = (j) => ({ id: j.id, nome: j.nome, produtos: JSON.parse(j.produtos), tipo: j.tipo, valor: j.valor, ativo: Boolean(j.ativo) });
/** Os conjuntos que valem agora: ligados e com todos os produtos à venda. */
export const juntosDe = (banco) => { const vende = new Set(banco.todos('SELECT id FROM produtos WHERE ativo = 1').map((p) => p.id)); return banco.todos('SELECT * FROM juntos WHERE ativo = 1 ORDER BY id').map(ler).filter((j) => j.produtos.every((p) => vende.has(p))).map(({ ativo, ...j }) => j); };
export function listarJuntos(banco) {
  const soma = new Map(); for (const p of banco.todos(`SELECT total - devolvido AS total, juntos FROM pedidos WHERE ${VALE}`)) for (const j of JSON.parse(p.juntos)) { const x = soma.get(j.id) ?? { vezes: 0, deu: 0, vendeu: 0 }; x.vezes += j.vezes; x.deu += j.valor; x.vendeu += p.total; soma.set(j.id, x); }
  return banco.todos('SELECT * FROM juntos ORDER BY id DESC').map((j) => ({ ...ler(j), ...(soma.get(j.id) ?? { vezes: 0, deu: 0, vendeu: 0 }) }));
}
export function salvarJunto(banco, id, d) {
  const produtos = [...new Set((Array.isArray(d.produtos) ? d.produtos : []).filter(Number.isInteger))]; if (produtos.length < 2 || produtos.length > 5) throw new Aviso('Escolha de 2 a 5 produtos.');
  const l = produtos.map((p) => banco.um('SELECT p.nome, COALESCE((SELECT MIN(COALESCE(v.preco, p.preco)) FROM variantes v WHERE v.produto_id = p.id), p.preco) AS preco FROM produtos p WHERE p.id = ?', p)); if (!l.every(Boolean)) throw new Aviso('Um dos produtos não existe mais.', 404);
  if (!['percentual', 'valor'].includes(d.tipo)) throw new Aviso('Escolha o tipo do desconto.'); const soma = l.reduce((s, p) => s + p.preco, 0); let valor;
  if (d.tipo === 'percentual') { valor = d.valor; if (!Number.isInteger(valor) || valor < 1 || valor > 90) throw new Aviso('A porcentagem vai de 1 a 90.'); } else { valor = centavos(d.valor, 'Desconto do conjunto', { min: 1 }); if (valor >= soma) throw new Aviso('O desconto é maior que o conjunto nas opções mais baratas.'); }
  const nome = texto(d.nome, 60, 'Nome do conjunto') || l.map((p) => p.nome).join(' + ').slice(0, 60); const j = JSON.stringify(produtos); const ativo = d.ativo === false ? 0 : 1; let qual = id;
  if (id) { if (!banco.faz('UPDATE juntos SET nome=?, produtos=?, tipo=?, valor=?, ativo=? WHERE id=?', nome, j, d.tipo, valor, ativo, id).changes) throw new Aviso('Esse conjunto não existe mais.', 404); }
  else qual = Number(banco.faz('INSERT INTO juntos (nome, produtos, tipo, valor, ativo, criado_em) VALUES (?,?,?,?,?,?)', nome, j, d.tipo, valor, ativo, Date.now()).lastInsertRowid);
  return listarJuntos(banco).find((x) => x.id === qual);
}
export function apagarJunto(banco, id) { if (!banco.faz('DELETE FROM juntos WHERE id = ?', id).changes) throw new Aviso('Esse conjunto não existe mais.', 404); }
/** Pares que já saíram no mesmo pedido mais de uma vez: é o cliente dizendo o que combina. */
export function saemJuntos(banco) {
  const tem = banco.todos('SELECT produtos FROM juntos').map((j) => JSON.parse(j.produtos));
  return banco.todos("SELECT a.produto_id AS a, b.produto_id AS b, COUNT(DISTINCT a.pedido_id) AS n FROM pedido_itens a JOIN pedido_itens b ON b.pedido_id = a.pedido_id AND b.produto_id > a.produto_id JOIN pedidos p ON p.id = a.pedido_id WHERE p.pago_em IS NOT NULL AND p.etapa <> 'cancelado' AND p.teste = 0 GROUP BY 1, 2 HAVING n > 1 ORDER BY n DESC LIMIT 40")
    .filter((x) => banco.um('SELECT COUNT(*) AS n FROM produtos WHERE ativo = 1 AND id IN (?, ?)', x.a, x.b).n === 2 && !tem.some((l) => l.includes(x.a) && l.includes(x.b))).slice(0, 3).map((x) => ({ ids: [x.a, x.b], n: x.n }));
}
