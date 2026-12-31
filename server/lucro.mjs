import { diaDe } from './analises.mjs';

const pct = (valor, centesimos) => Math.round((valor * (centesimos ?? 0)) / 10000);
/** Os custos valem como estavam no dia da venda: mudar o imposto hoje não reescreve o lucro do mês passado. */
export const fotoDosCustos = (loja) => JSON.stringify(loja.custos);

/** Quanto sobrou de um pedido, depois de tudo. `falta`: o que a loja ainda não sabe. `estimado`: o que ela calculou sem ter o valor de verdade. */
export function lucroDe(banco, loja, p) {
  if (p.etapa === 'cancelado') return null; const c = p.custos ? { ...loja.custos, ...JSON.parse(p.custos) } : loja.custos; // Crédito da loja: conta como gasto no pedido que o gerou, e como dinheiro no pedido em que foi usado.
  const credito = banco.um("SELECT COALESCE(SUM(valor), 0) AS v FROM vales WHERE motivo IN (?, ?, ?) OR motivo IN (SELECT 'Troca cancelada, pedido ' || id FROM pedidos WHERE troca_de = ?)", `Troca do pedido ${p.id}`, `Avaliação do pedido ${p.id}`, `Faltou produto no pedido ${p.id}`, p.id).v; const venda = p.total + (p.pagamento === 'troca' ? 0 : p.credito) - p.devolvido; const falta = []; const estimado = [];
  let produtos = 0; let sem = 0;
  // O que voltou inteiro para o estoque não foi gasto nesta venda.
  for (const i of banco.todos('SELECT i.custo, i.quantidade - i.faltou - COALESCE((SELECT SUM(t.voltou) FROM troca_itens t WHERE t.item_id = i.id), 0) AS n FROM pedido_itens i WHERE i.pedido_id = ?', p.id)) { if (i.n <= 0) continue; if (i.custo === null) sem += 1; else produtos += i.custo * i.n; } if (sem) falta.push('custo');
  let taxa = 0; const cobra = ['pix', 'cartao'].includes(p.pagamento) && p.total > 0; const pagos = banco.todos("SELECT meio, valor, taxa FROM pagamentos WHERE pedido_id = ? AND estado IN ('pago', 'contestado')", p.id);
  const calcula = (meio, valor) => { if (c.taxas[meio] === null) falta.push('taxa'); else { taxa += pct(valor, c.taxas[meio]); estimado.push('taxa'); } };
  if (pagos.length) for (const g of pagos) { if (g.taxa === null) calcula(g.meio, g.valor); else taxa += g.taxa; } else if (cobra) calcula(p.pagamento, p.total); else if (p.pagamento === 'entrega') taxa += pct(p.total, c.taxas.entrega);
  const e = JSON.parse(p.entrega); const comprou = banco.um("SELECT COUNT(*) AS n, SUM(preco) AS v FROM envios WHERE pedido_id = ? AND estado IN ('paga', 'pronta', 'fora') AND preco > 0", p.id); let frete = 0;
  if (p.frete_custo !== null) frete = p.frete_custo; else if (comprou.n) frete = comprou.v; else if (e.servico || e.endereco) { frete = e.servico?.preco ?? p.frete_cheio ?? p.frete; if (frete > 0) estimado.push('frete'); }
  const volta = banco.um("SELECT COALESCE(SUM(preco), 0) AS v FROM trocas WHERE pedido_id = ? AND etiqueta NOT IN ('', 'carrinho', 'cancelada')", p.id).v; const embalagem = c.embalagem; const imposto = pct(Math.max(0, venda), c.imposto);
  return { venda, credito, produtos, taxa, frete, volta, embalagem, imposto, sobra: venda - credito - produtos - taxa - frete - volta - embalagem - imposto, falta: [...new Set(falta)], estimado: [...new Set(estimado)] };
}

const PARTES = ['venda', 'credito', 'produtos', 'taxa', 'frete', 'volta', 'embalagem', 'imposto', 'sobra'];
/** O mesmo, somado num período. A troca entra: o produto novo e o frete dele também saíram do bolso da loja. */
export function lucroDoPeriodo(banco, loja, dias, agora = Date.now()) {
  const nova = () => ({ ...Object.fromEntries(PARTES.map((k) => [k, 0])), meios: {}, pedidos: 0, semCusto: 0, semTaxa: 0, estimados: 0 }); const r = { agora: nova(), antes: nova(), porDia: {} }; const hoje = new Set(Array.from({ length: dias }, (_, i) => diaDe(agora - i * 864e5))); const antes = new Set(Array.from({ length: dias }, (_, i) => diaDe(agora - (dias + i) * 864e5)));
  for (const p of banco.todos("SELECT * FROM pedidos WHERE pago_em >= ? AND etapa <> 'cancelado' AND teste = 0", agora - (dias * 2 + 1) * 864e5)) {
    const d = diaDe(p.pago_em); const x = hoje.has(d) ? r.agora : antes.has(d) ? r.antes : null; if (!x) continue; const l = lucroDe(banco, loja, p); r.porDia[d] = (r.porDia[d] ?? 0) + l.sobra; for (const k of PARTES) x[k] += l[k]; const g = (x.meios[p.pagamento] ??= { pedidos: 0, venda: 0, taxa: 0 }); g.pedidos += 1; g.venda += l.venda; g.taxa += l.taxa; x.pedidos += 1; if (l.falta.includes('custo')) x.semCusto += 1; if (l.falta.includes('taxa')) x.semTaxa += 1; if (l.estimado.length) x.estimados += 1;
  }
  return r;
}
