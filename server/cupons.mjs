import { Aviso, centavos, texto } from './erro.mjs';
import { diaDe } from './analises.mjs';

/** O cupom vale agora? Quem responde é sempre esta conta, na tela e na hora de cobrar. */
export function situacaoDo(c, agora = Date.now()) {
  if (!c.ativo) return 'desligado';
  if (c.comeca && c.comeca > agora) return 'agendado';
  if (c.acaba && c.acaba < agora) return 'encerrado';
  if (c.limite && c.usos >= c.limite) return 'esgotado';
  return 'ativo';
}
const USOS = "(SELECT COUNT(*) FROM pedidos p WHERE p.cupom = c.codigo AND p.etapa <> 'cancelado')";
const DADO = "(SELECT COALESCE(SUM(p.desconto - p.desconto_pix - p.junto), 0) FROM pedidos p WHERE p.cupom = c.codigo AND p.etapa <> 'cancelado')";
const ver = (c) => ({ id: c.id, codigo: c.codigo, tipo: c.tipo, valor: c.valor, minimo: c.minimo, limite: c.limite, comeca: c.comeca, acaba: c.acaba, ativo: Boolean(c.ativo), quem: c.quem, uma: Boolean(c.uma), usos: c.usos, dado: c.dado, situacao: situacaoDo(c) });
const VALE = "p.pago_em IS NOT NULL AND p.etapa <> 'cancelado' AND p.teste = 0";
/** Cada cupom com o que ele vendeu e quanta gente comprou pela primeira vez com ele. */
export function listarCupons(banco) {
  const vendeu = new Map(banco.todos(`SELECT p.cupom, SUM(p.total - p.devolvido) AS n, MAX(p.pago_em) AS t FROM pedidos p WHERE p.cupom <> '' AND ${VALE} GROUP BY 1`).map((x) => [x.cupom, x]));
  const novos = new Map(banco.todos(`SELECT p.cupom, COUNT(DISTINCT p.telefone) AS n FROM pedidos p JOIN (SELECT p.telefone, MIN(p.pago_em) AS t FROM pedidos p WHERE ${VALE} AND p.telefone <> '' GROUP BY 1) f ON f.telefone = p.telefone AND f.t = p.pago_em WHERE p.cupom <> '' AND ${VALE} GROUP BY 1`).map((x) => [x.cupom, x.n]));
  // Venda de cada um dos últimos 30 dias, para ver se o cupom ainda puxa gente.
  const hoje = diaDe(Date.now()); const lista = Array.from({ length: 30 }, (_, i) => diaDe(Date.now() - (29 - i) * 864e5)); const dias = new Map(); for (const x of banco.todos(`SELECT p.cupom, p.pago_em, p.total - p.devolvido AS n FROM pedidos p WHERE p.cupom <> '' AND ${VALE} AND p.pago_em > ?`, Date.now() - 31 * 864e5)) { const i = lista.indexOf(diaDe(x.pago_em)); if (i < 0) continue; if (!dias.has(x.cupom)) dias.set(x.cupom, lista.map(() => 0)); dias.get(x.cupom)[i] += x.n; }
  return banco.todos(`SELECT c.*, ${USOS} AS usos, ${DADO} AS dado FROM cupons c ORDER BY c.id DESC`).map((c) => ({ ...ver(c), dias: dias.get(c.codigo) ?? [], hoje, vendeu: vendeu.get(c.codigo)?.n ?? 0, ultimo: vendeu.get(c.codigo)?.t ?? null, novos: novos.get(c.codigo) ?? 0 }));
}
/** Esta pessoa já comprou? Vale o telefone, o e-mail ou o documento: trocar um só não engana. */
const jaComprou = (banco, { telefone = '', email = '', documento = '' }, mais, ...v) => Boolean(banco.um(`SELECT 1 FROM pedidos p WHERE ${mais} AND ((p.telefone = ? AND p.telefone <> '') OR (lower(p.email) = lower(?) AND p.email <> '') OR (p.documento = ? AND p.documento <> '')) LIMIT 1`, ...v, telefone, email, documento));

/** O desconto de primeira compra vale num pedido só. Abrir vários antes de pagar pode; pagar mais de um com ele, não. */
export function soNaPrimeira(banco, q) {
  const cupons = "p.cupom IN (SELECT codigo FROM cupons WHERE quem = 'primeira')"; const regras = banco.loja().gratis.filter((r) => r.primeira).map((r) => r.nome); const ganhou = `(${cupons} OR p.frete_regra IN (SELECT value FROM json_each(?)))`; const l = JSON.stringify(regras);
  if (!banco.um(`SELECT 1 FROM pedidos p WHERE p.id = ? AND ${ganhou}`, q.id, l)) return;
  const outro = `p.id <> ? AND ${ganhou} AND p.etapa <> 'cancelado'`;
  if (jaComprou(banco, q, `${outro} AND p.pago_em IS NOT NULL`, q.id, l)) throw new Aviso('O desconto de primeira compra já foi usado em outro pedido seu. Cancele este e compre sem ele.', 409);
  if (jaComprou(banco, q, `${outro} AND EXISTS (SELECT 1 FROM pagamentos g WHERE g.pedido_id = p.id AND g.estado IN ('aberto', 'abrindo'))`, q.id, l)) throw new Aviso('Você tem outro pedido com o desconto de primeira compra esperando o pagamento. Pague aquele, ou cancele ele para pagar este.', 409);
}

/** `pessoa`: quem está comprando. Só chega na hora de fechar, quando já se sabe quem é. */
export function usarCupom(banco, codigo, subtotal, pessoa = null) {
  const limpo = String(codigo || '').trim().toUpperCase(); if (!limpo) return null;
  const c = banco.um(`SELECT c.*, ${USOS} AS usos, 0 AS dado FROM cupons c WHERE c.codigo = ?`, limpo);
  if (!c || situacaoDo(c) === 'desligado') throw new Aviso('Esse cupom não existe.', 404);
  const s = situacaoDo(c);
  if (s === 'agendado') throw new Aviso('Esse cupom ainda não começou.', 409);
  if (s !== 'ativo') throw new Aviso('Esse cupom já acabou.', 409);
  if (subtotal < c.minimo) throw new Aviso(`Esse cupom vale para compras a partir de ${(c.minimo / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.`, 409);
  if (pessoa && c.quem === 'primeira' && (jaComprou(banco, pessoa, VALE) || jaComprou(banco, pessoa, "p.pagamento = 'entrega' AND p.etapa <> 'cancelado'"))) throw new Aviso('Esse cupom é só para a primeira compra. Tire o cupom para continuar.', 409);
  if (pessoa && c.uma && jaComprou(banco, pessoa, "p.cupom = ? AND p.etapa <> 'cancelado'", c.codigo)) throw new Aviso('Você já usou esse cupom. Tire o cupom para continuar.', 409);
  return { codigo: c.codigo, tipo: c.tipo, valor: c.valor, minimo: c.minimo, quem: c.quem, uma: Boolean(c.uma) };
}

/** O cupom, se valer para esta compra. Se não, nada: serve para quem só quer oferecer. */
export const cupomVale = (banco, codigo, subtotal) => { try { return usarCupom(banco, codigo, subtotal); } catch { return null; } };

export function salvarCupom(banco, id, d) {
  const codigo = texto(d.codigo, 24, 'Código', true).toUpperCase(); if (!/^[A-Z0-9_-]{3,24}$/.test(codigo)) throw new Aviso('O código usa só letras e números, sem espaço.');
  if (!['percentual', 'valor', 'frete'].includes(d.tipo)) throw new Aviso('Escolha o tipo do desconto.');
  let valor = 0;
  if (d.tipo === 'percentual') { valor = d.valor; if (!Number.isInteger(valor) || valor < 1 || valor > 100) throw new Aviso('A porcentagem vai de 1 a 100.'); }
  if (d.tipo === 'valor') valor = centavos(d.valor, 'Valor do desconto', { min: 1 });
  const minimo = centavos(d.minimo ?? 0, 'Compra mínima'); const limite = d.limite || null; if (limite !== null && (!Number.isInteger(limite) || limite < 1)) throw new Aviso('O limite de usos precisa ser um número inteiro.');
  const data = (v) => (Number.isFinite(v) && v > 0 ? v : null); const comeca = data(d.comeca); const acaba = data(d.acaba); if (comeca && acaba && acaba <= comeca) throw new Aviso('O fim precisa ser depois do começo.');
  const quem = d.quem ?? 'todos'; if (!['todos', 'primeira'].includes(quem)) throw new Aviso('Escolha quem pode usar.'); const uma = d.uma ? 1 : 0;
  if (banco.um('SELECT 1 FROM cupons WHERE codigo = ? AND id <> ?', codigo, id ?? 0)) throw new Aviso('Já existe um cupom com esse código.');
  if (id) {
    const a = banco.um('SELECT codigo FROM cupons WHERE id = ?', id); if (!a) throw new Aviso('Esse cupom não existe mais.', 404);
    if (a.codigo !== codigo && banco.um('SELECT 1 FROM pedidos WHERE cupom = ?', a.codigo)) throw new Aviso('Esse cupom já foi usado, então o código não muda. Crie outro.', 409);
    banco.faz('UPDATE cupons SET codigo=?, tipo=?, valor=?, minimo=?, limite=?, comeca=?, acaba=?, ativo=?, quem=?, uma=? WHERE id=?', codigo, d.tipo, valor, minimo, limite, comeca, acaba, d.ativo === false ? 0 : 1, quem, uma, id);
  } else banco.faz('INSERT INTO cupons (codigo, tipo, valor, minimo, limite, comeca, acaba, ativo, criado_em, quem, uma) VALUES (?,?,?,?,?,?,?,?,?,?,?)', codigo, d.tipo, valor, minimo, limite, comeca, acaba, d.ativo === false ? 0 : 1, Date.now(), quem, uma);
  return listarCupons(banco).find((c) => c.codigo === codigo);
}
export function apagarCupom(banco, id) { if (!banco.faz('DELETE FROM cupons WHERE id = ?', id).changes) throw new Aviso('Esse cupom não existe mais.', 404); }
