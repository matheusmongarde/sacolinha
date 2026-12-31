// Os números do painel. Venda = pedido pago e não cancelado, no dia em que o dinheiro entrou.
const FUSO = 'America/Sao_Paulo';
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' });
export const diaDe = (t) => fmt.format(t);
// O pedido que sai numa troca não é venda nova.
const VALE = "p.pago_em IS NOT NULL AND p.etapa <> 'cancelado' AND p.teste = 0 AND p.pagamento <> 'troca'";

/** Os períodos da tela: 7, 30 ou 90 dias, este mês até hoje, ou o mês passado inteiro. */
export function periodoDe(p, agora = Date.now()) {
  const [a, m, d] = diaDe(agora).split('-').map(Number); if (p === 'mes') return { dias: d, ate: agora }; if (p === 'passado') { const fim = Date.UTC(a, m - 1, 1, 3) - 36e5; return { dias: Number(diaDe(fim).split('-')[2]), ate: fim }; } return { dias: [7, 30, 90].includes(Number(p)) ? Number(p) : 30, ate: agora };
}
/** Pedido que já conta como venda e o dinheiro ainda não entrou. */
export function aReceber(banco) {
  const w = "p.pago_em IS NULL AND p.teste = 0 AND p.etapa <> 'cancelado' AND p.total > 0"; const s = (x) => banco.um(`SELECT COUNT(*) AS n, COALESCE(SUM(p.total), 0) AS v FROM pedidos p WHERE ${w} AND ${x}`); const NA = "p.pagamento IN ('entrega', 'whatsapp')";
  return { entrega: s(NA), espera: s(`NOT ${NA}`), lista: banco.todos(`SELECT p.id AS pedido, p.nome, p.total, p.etapa, p.pagamento, p.criado_em AS quando, p.telefone FROM pedidos p WHERE ${w} ORDER BY p.etapa = 'entregue' DESC, p.criado_em LIMIT 9`) };
}

/** O mês de agora contra a meta: quanto já entrou, em que dia estamos e em quanto fechou o mês passado. */
export function doMes(banco, meta, agora = Date.now()) {
  const [a, m, d] = diaDe(agora).split('-').map(Number); const ini = Date.UTC(a, m - 1, 1, 3); const s = (de, ate) => banco.um(`SELECT COALESCE(SUM(p.total - p.devolvido), 0) AS v FROM pedidos p WHERE ${VALE} AND p.pago_em >= ? AND p.pago_em < ?`, de, ate).v; const vendeu = s(ini, agora + 1); const hoje = s(Date.UTC(a, m - 1, d, 3), agora + 1); const dias = new Date(Date.UTC(a, m, 0)).getUTCDate();
  // O ritmo conta só os dias fechados: hoje ainda não acabou.
  const fechados = vendeu - hoje; const ritmo = d > 1 ? fechados / (d - 1) : hoje; return { meta, vendeu, hoje, dia: d, dias, passado: s(Date.UTC(a, m - 2, 1, 3), ini), fecha: Math.max(vendeu, Math.round(fechados + ritmo * (dias - d + 1))) };
}

export function analises(banco, dias, agora = Date.now()) {
  const lista = Array.from({ length: dias }, (_, i) => diaDe(agora - (dias - 1 - i) * 864e5));
  const antes = new Set(Array.from({ length: dias }, (_, i) => diaDe(agora - (dias + i) * 864e5))); const agoraDias = new Set(lista);
  const inicio = agora - (dias * 2 + 1) * 864e5;
  const pagos = banco.todos(`SELECT p.id, p.total - p.devolvido AS total, p.pago_em, p.telefone, p.desconto, p.cupom FROM pedidos p WHERE ${VALE} AND p.pago_em >= ?`, inicio).map((p) => ({ ...p, dia: diaDe(p.pago_em) }));
  const primeira = new Map(banco.todos(`SELECT telefone, MIN(pago_em) AS t FROM pedidos p WHERE ${VALE} AND telefone <> '' GROUP BY telefone`).map((x) => [x.telefone, x.t]));
  const visitas = banco.todos('SELECT dia, quantas FROM visitas');
  const devolvidos = banco.todos("SELECT pago_em FROM pedidos WHERE pago_em IS NOT NULL AND etapa = 'cancelado' AND teste = 0 AND pago_em >= ?", inicio).map((x) => diaDe(x.pago_em));
  const soma = (quais) => {
    const l = pagos.filter((p) => quais.has(p.dia)); const total = l.reduce((s, p) => s + p.total, 0); const v = visitas.filter((x) => quais.has(x.dia)).reduce((s, x) => s + x.quantas, 0);
    return { total, pedidos: l.length, ticket: l.length ? Math.round(total / l.length) : 0, novos: [...primeira.values()].filter((t) => quais.has(diaDe(t))).length, visitas: v, conversao: v ? l.length / v : null, devolvidos: devolvidos.filter((d) => quais.has(d)).length, comDesconto: l.filter((p) => p.cupom).length, desconto: l.reduce((s, p) => s + p.desconto, 0) };
  };
  const doPeriodo = pagos.filter((p) => agoraDias.has(p.dia)); const ids = new Set(doPeriodo.map((p) => p.id)); const idsAntes = new Set(pagos.filter((p) => antes.has(p.dia)).map((p) => p.id)); const prod = new Map(); const era = new Map();
  const onde = new Map(lista.map((d, i) => [d, i])); const diaDo = new Map(doPeriodo.map((p) => [p.id, onde.get(p.dia)])); const partes = Math.min(dias, 15);
  for (const i of banco.todos(`SELECT i.pedido_id, i.produto_id, i.nome, i.foto, i.fundo, i.preco, i.custo, i.quantidade - i.faltou AS quantidade FROM pedido_itens i JOIN pedidos p ON p.id = i.pedido_id WHERE ${VALE} AND p.pago_em >= ? ORDER BY i.id`, inicio)) {
    if (idsAntes.has(i.pedido_id)) era.set(i.produto_id, { nome: i.nome, foto: i.foto, fundo: i.fundo, total: (era.get(i.produto_id)?.total ?? 0) + i.preco * i.quantidade }); if (!ids.has(i.pedido_id)) continue;
    const x = prod.get(i.produto_id) ?? { id: i.produto_id, unidades: 0, total: 0, custo: 0, semCusto: false, serie: Array(partes).fill(0) }; Object.assign(x, { nome: i.nome, foto: i.foto, fundo: i.fundo });
    x.serie[Math.floor((diaDo.get(i.pedido_id) * partes) / dias)] += i.quantidade; x.unidades += i.quantidade; x.total += i.preco * i.quantidade; if (i.custo === null) x.semCusto = true; else x.custo += i.custo * i.quantidade; prod.set(i.produto_id, x);
  }
  for (const [id, x] of era) if (!prod.has(id)) prod.set(id, { ...x, id, unidades: 0, total: 0, custo: 0, semCusto: false, serie: Array(partes).fill(0) });
  return {
    dias, agora: soma(agoraDias), antes: soma(antes),
    serie: lista.map((dia) => { const l = doPeriodo.filter((p) => p.dia === dia); return { dia, total: l.reduce((s, p) => s + p.total, 0), pedidos: l.length }; }),
    serieAntes: [...antes].reverse().map((dia) => { const l = pagos.filter((p) => p.dia === dia); return { dia, total: l.reduce((s, p) => s + p.total, 0), pedidos: l.length }; }),
    produtos: [...prod.values()].sort((a, b) => b.total - a.total).map(({ custo, semCusto, ...x }) => ({ ...x, antes: era.get(x.id)?.total ?? 0, lucro: semCusto ? null : x.total - custo })),
  };
}

/** Quanto cada produto e cada opção vendeu, para a lista de produtos, o estoque e os "mais vendidos" da loja. */
export function vendidos(banco, dias) {
  const l = banco.todos(`SELECT i.produto_id, i.variante_id, SUM(i.quantidade - i.faltou) AS n FROM pedido_itens i JOIN pedidos p ON p.id = i.pedido_id WHERE ${VALE} AND p.pago_em >= ? GROUP BY i.produto_id, i.variante_id`, Date.now() - dias * 864e5);
  const produto = new Map(); const variante = new Map();
  for (const x of l) { produto.set(x.produto_id, (produto.get(x.produto_id) || 0) + x.n); variante.set(x.variante_id, x.n); }
  return { produto, variante };
}
export const contarVisita = (banco) => banco.faz('INSERT INTO visitas (dia, quantas) VALUES (?, 1) ON CONFLICT (dia) DO UPDATE SET quantas = quantas + 1', diaDe(Date.now()));
