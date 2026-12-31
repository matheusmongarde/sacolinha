import { campanhaDe, precoDe } from './campanhas.mjs';
import { diaDe } from './analises.mjs';
import { diaDaqui } from '../compartilhado/prazo.mjs';
import { Aviso } from './erro.mjs';
import { ESPERA_CERTIFICADO, PARADA, semNotaSql, valorDaNota } from './notas.mjs';
import { ver } from './pedidos.mjs';
import { trocasDe } from './trocas.mjs';
import { valesDe } from './vales.mjs';

const OK = "(p.pago_em IS NOT NULL OR p.pagamento IN ('entrega', 'whatsapp'))";
/** Cada passo do pedido em SQL. É a mesma conta de compartilhado/preparo.mjs, e o teste compara as duas. */
export function passosSql(preparo, hoje) {
  const enviar = preparo === 'direto' ? '1 = 1' : preparo === 'separar' ? '(p.separado_em IS NOT NULL OR p.embalado_em IS NOT NULL)' : 'p.embalado_em IS NOT NULL'; const h = `'${hoje}'`;
  return {
    todos: '1 = 1', pagar: `p.etapa = 'novo' AND NOT ${OK}`, separar: `p.etapa = 'novo' AND ${OK} AND NOT ${enviar} AND p.separado_em IS NULL`, embalar: `p.etapa = 'novo' AND ${OK} AND NOT ${enviar} AND p.separado_em IS NOT NULL`, enviar: `p.etapa = 'novo' AND ${OK} AND ${enviar}`,
    caminho: "p.etapa = 'enviado'", entregues: "p.etapa = 'entregue'", cancelados: "p.etapa = 'cancelado'",
    atrasados: `((p.etapa = 'enviado' AND p.chega < ${h}) OR (p.etapa = 'novo' AND ${OK} AND COALESCE(p.espera, p.sai) < ${h}))`, problema: "p.etapa = 'enviado' AND EXISTS (SELECT 1 FROM envios e WHERE e.pedido_id = p.id AND e.estado <> 'cancelada' AND e.fase = 'problema')",
  };
}
const limpo = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const como = (t) => `%${t.replace(/[\\%_]/g, '\\$&')}%`;
/** Acha por nome, telefone, e-mail, CPF, rastreio, número ou produto. Sem `contato`, telefone, e-mail e CPF ficam de fora. */
function onde(q, prefixo = '', contato = true) {
  const b = limpo(q).slice(0, 80); if (!b) return ['1 = 1', []]; const dig = b.replace(/\D/g, ''); const semPrefixo = prefixo && b.startsWith(limpo(prefixo)) ? b.slice(limpo(prefixo).length) : b; const l = ['limpo(p.nome) LIKE ? ESCAPE \'\\\'', "limpo(p.rastreio) LIKE ? ESCAPE '\\'"]; const v = [como(b), como(b)];
  if (/^#?\d{1,9}$/.test(semPrefixo)) { l.push('p.id = ?'); v.push(Number(semPrefixo.replace('#', ''))); } if (contato && dig.length > 3 && dig.length >= b.replace(/[\s().+-]/g, '').length) { l.push('p.telefone LIKE ?', 'p.documento LIKE ?'); v.push(`%${dig}%`, `%${dig}%`); }
  if (contato && /[@.]|^[a-z0-9_-]+$/.test(b)) { l.push("p.email LIKE ? ESCAPE '\\'"); v.push(como(b)); } l.push("EXISTS (SELECT 1 FROM pedido_itens i WHERE i.pedido_id = p.id AND limpo(i.nome || ' ' || i.opcao) LIKE ? ESCAPE '\\')"); v.push(como(b)); return [`(${l.join(' OR ')})`, v];
}
const pagina = (d) => Math.max(0, Math.min(100000, Number.parseInt(d.pagina, 10) || 0)); const porVez = (d, max = 100) => Math.max(1, Math.min(max, Number.parseInt(d.por, 10) || 25));

export function criarBusca(banco, { agora = Date.now } = {}) {
  const FOTO = '(SELECT i.foto FROM pedido_itens i WHERE i.pedido_id = p.id ORDER BY i.id LIMIT 1) AS foto, (SELECT i.fundo FROM pedido_itens i WHERE i.pedido_id = p.id ORDER BY i.id LIMIT 1) AS fundo';
  /** O mês pronto para o contador? Quantas vendas, quantas já com nota, e o que ainda segura. */
  const fechamento = (l) => {
    const [y, m] = diaDe(agora()).split('-').map(Number); const ini = Date.UTC(y, m - 1, 1, 3); const w = "p.pago_em >= ? AND p.etapa <> 'cancelado' AND p.teste = 0 AND p.pagamento <> 'troca'"; const com = banco.um(`SELECT COUNT(*) AS n FROM pedidos p WHERE ${w} AND EXISTS (SELECT 1 FROM notas_fiscais n WHERE n.pedido_id = p.id AND n.tipo = 'venda' AND n.estado = 'autorizada')`, ini).n;
    const sem = banco.um(`SELECT COUNT(*) AS n FROM pedidos p WHERE p.pago_em >= ? AND ${semNotaSql(l, agora())}`, ini).n; const paradas = banco.um(`SELECT COUNT(*) AS n FROM notas_fiscais n JOIN pedidos p ON p.id = n.pedido_id WHERE n.tipo = 'venda' AND p.pago_em >= ? AND ${PARADA}`, ini).n; return { mes: diaDe(agora()).slice(0, 7), com, sem, paradas, vendas: com + sem + paradas };
  };
  const hoje = () => diaDaqui(agora());
  function pedidos(d, { por = porVez(d), contato = true } = {}) {
    const l = banco.loja(); const f = passosSql(l.regras.preparo, hoje()); const filtro = Object.hasOwn(f, d.filtro ?? '') ? d.filtro : 'todos'; const [w, v] = onde(d.q, l.regras.prefixo, contato); const dias = Math.min(3650, Number.parseInt(d.dias, 10) || 0); const corte = dias ? Date.parse(`${hoje()}T00:00:00-03:00`) - (dias - 1) * 864e5 : 0; const cond = `${w} AND p.criado_em >= ?`;
    const contas = banco.um(`SELECT ${Object.entries(f).map(([k, x]) => `COALESCE(SUM(CASE WHEN ${x} THEN 1 ELSE 0 END), 0) AS ${k}`).join(', ')} FROM pedidos p WHERE ${cond}`, ...v, corte);
    return { total: contas[filtro], contas, pedidos: banco.todos(`SELECT p.* FROM pedidos p WHERE ${cond} AND ${f[filtro]} ORDER BY p.criado_em DESC, p.id DESC LIMIT ? OFFSET ?`, ...v, corte, por, pagina(d) * por).map((p) => ver(banco, p, l)) };
  }
  const SOMA = "COALESCE(SUM(CASE WHEN p.pago_em IS NOT NULL AND p.etapa <> 'cancelado' AND p.teste = 0 THEN p.total - p.devolvido END), 0)"; const PAGAS = "COUNT(CASE WHEN p.pago_em IS NOT NULL AND p.etapa <> 'cancelado' AND p.teste = 0 AND p.pagamento <> 'troca' THEN 1 END)";
  const SUMIU = 60 * 864e5; /** Cada pessoa tem o seu ritmo: passou da hora quem está há uma vez e meia o tempo que costuma levar, e nunca antes de 14 dias. */
  const sumiu = (t) => `pagas > 0 AND ultimo < ${t - SUMIU}`; const passou = (t) => `pagas > 1 AND esperam = 0 AND abertos = 0 AND ultimo >= ${t - SUMIU} AND ${t} - ultima > MAX(${14 * 864e5}, 1.5 * (ultima - primeira) / (pagas - 1))`;
  const PAGA = "p.pago_em IS NOT NULL AND p.etapa <> 'cancelado' AND p.teste = 0 AND p.pagamento <> 'troca'";
  const FILTRO = () => { const t = agora(); return { todos: '1 = 1', voltou: 'pagas > 1', novos: `desde > ${t - 30 * 864e5}`, resolver: 'esperam > 0', primeira: `esperam = 0 AND pagas < 2 AND NOT (${sumiu(t)})`, ritmo: `esperam = 0 AND pagas > 1 AND NOT (${sumiu(t)}) AND NOT (${passou(t)})`, hora: passou(t), sumiu: `esperam = 0 AND ${sumiu(t)}` }; };
  const PARTES = ['resolver', 'primeira', 'ritmo', 'hora', 'sumiu']; /** Já chamaram nas últimas duas semanas: vai para o fim da fila, não some dela. */
  const chamado = () => `EXISTS (SELECT 1 FROM conversas v WHERE v.telefone = g.telefone AND v.quando > ${agora() - 14 * 864e5})`;
  const ORDEM = { recente: 'ultimo DESC', gastou: 'gastou DESC', nome: 'limpo(nome)', pedidos: 'pagas DESC, gastou DESC' };
  const ritmoDe = (n, a, b) => (n > 1 ? Math.max(1, Math.round((b - a) / (n - 1) / 864e5)) : null);
  const levaDe = (tel, n) => banco.todos(`SELECT i.produto_id AS id, MAX(i.nome) AS nome, MAX(i.foto) AS foto, MAX(i.fundo) AS fundo, SUM(i.quantidade - i.faltou) AS n FROM pedido_itens i JOIN pedidos p ON p.id = i.pedido_id WHERE p.telefone = ? AND p.pago_em IS NOT NULL AND p.etapa <> 'cancelado' GROUP BY COALESCE(i.produto_id, i.nome) HAVING n > 0 ORDER BY n DESC, MAX(i.id) DESC LIMIT ${n}`, tel);
  /** O que esta pessoa está esperando da loja, o mais antigo primeiro. */
  function porque(c, h) {
    if (!c.esperam) return null; const t = banco.um("SELECT t.id, t.estado, t.quer, t.pedido_id AS pedido, t.criada_em AS quando FROM trocas t JOIN pedidos p ON p.id = t.pedido_id WHERE p.telefone = ? AND t.estado IN ('pedida', 'chegou') ORDER BY t.criada_em LIMIT 1", c.telefone); if (t) return { tipo: 'troca', ...t };
    const p = banco.um(`SELECT p.id, p.etapa, p.chega FROM pedidos p WHERE p.telefone = ? AND ${h.atrasados} ORDER BY p.id LIMIT 1`, c.telefone); return p && { tipo: 'atraso', pedido: p.id, saiu: p.etapa === 'enviado', chega: p.chega };
  }
  /** Quanto da loja depende de poucos: a parte que sai do quinto que mais compra. */
  function melhores(base) { const l = banco.todos(`${base} SELECT telefone, nome, gastou, pagas FROM g WHERE gastou > 0 ORDER BY gastou DESC, telefone`); const soma = (x) => x.reduce((s, c) => s + c.gastou, 0); return { melhores: l.slice(0, 5), parte: l.length >= 10 ? Math.round((soma(l.slice(0, Math.ceil(l.length / 5))) / soma(l)) * 100) : null }; }
  /** O chamado valeu a pena? Conta quem comprou em até 14 dias depois de ser chamado para voltar. */
  function retorno() {
    const t = agora() - 30 * 864e5; const VOLTA = "v.motivo IN ('Hora de voltar', 'Sumiu')"; const n = banco.um(`SELECT COUNT(DISTINCT telefone) AS n FROM conversas v WHERE ${VOLTA} AND v.quando > ?`, t).n; if (!n) return null;
    return { chamou: n, ...banco.um(`SELECT COUNT(DISTINCT p.telefone) AS voltaram, COALESCE(SUM(p.total - p.devolvido), 0) AS vendeu FROM pedidos p WHERE ${PAGA} AND EXISTS (SELECT 1 FROM conversas v WHERE v.telefone = p.telefone AND ${VOLTA} AND v.quando > ? AND p.criado_em BETWEEN v.quando AND v.quando + ${14 * 864e5})`, t) };
  }
  /** O produto como está à venda agora, ou nada se saiu da loja ou acabou. */
  function aVenda(id) {
    const p = banco.um('SELECT id, nome, slug, preco, clube_ate FROM produtos WHERE id = ? AND ativo = 1', id); if (!p || p.clube_ate > agora()) return null; const campanha = campanhaDe(banco, agora());
    const v = banco.todos('SELECT id, preco FROM variantes WHERE produto_id = ? AND (estoque IS NULL OR estoque > 0)', id).map((x) => precoDe({ ...x, produto_id: id, preco_produto: p.preco }, { campanha }).preco); if (!v.length) return null;
    const f = banco.um('SELECT arquivo, fundo FROM fotos WHERE produto_id = ? ORDER BY ordem LIMIT 1', id); return { id, nome: p.nome, slug: p.slug, preco: Math.min(...v), foto: f?.arquivo ?? null, fundo: f?.fundo ?? null };
  }
  const daLeva = (tel) => { const l = levaDe(tel, 1)[0]; return l?.id ? aVenda(l.id) : null; };
  /** O que oferecer: o que levou quem compra parecido e esta pessoa ainda não tem; depois, o que ela já levou e faz tempo. */
  function oferecer(tel) {
    const COMPROU = "FROM pedido_itens i JOIN pedidos p ON p.id = i.pedido_id WHERE p.telefone <> '' AND p.pago_em IS NOT NULL AND p.etapa <> 'cancelado' AND p.teste = 0 AND i.produto_id IS NOT NULL";
    const novos = banco.todos(`WITH meus AS (SELECT DISTINCT i.produto_id AS id ${COMPROU} AND p.telefone = ?), perto AS (SELECT DISTINCT p.telefone AS t ${COMPROU} AND p.telefone <> ? AND i.produto_id IN (SELECT id FROM meus)) SELECT i.produto_id AS id, COUNT(DISTINCT p.telefone) AS n ${COMPROU} AND p.telefone IN (SELECT t FROM perto) AND i.produto_id NOT IN (SELECT id FROM meus) GROUP BY i.produto_id ORDER BY n DESC, id`, tel, tel).map((x) => ({ ...x, quando: null }));
    const velhos = banco.todos(`SELECT i.produto_id AS id, MAX(p.criado_em) AS quando ${COMPROU} AND p.telefone = ? GROUP BY i.produto_id HAVING quando < ? ORDER BY quando, id`, tel, agora() - 30 * 864e5).map((x) => ({ ...x, n: 0 }));
    const r = []; for (const x of [...novos, ...velhos]) { const p = aVenda(x.id); if (p) r.push({ ...p, n: x.n, quando: x.quando }); if (r.length === 3) break; } return r;
  }
  /** A última vez que alguém da equipe chamou cada pessoa, no mês. */
  const falados = () => Object.fromEntries(banco.todos('SELECT telefone, por, MAX(quando) AS quando FROM conversas WHERE quando > ? GROUP BY telefone', agora() - 30 * 864e5).map(({ telefone, ...x }) => [telefone, x]));
  /** Clientes saem dos pedidos: quem comprou é cliente, sem cadastro à parte. */
  function clientes(d, { por = porVez(d), contato = true } = {}) {
    const f = FILTRO(); const filtro = Object.hasOwn(f, d.filtro ?? '') ? d.filtro : 'todos'; const b = limpo(d.q).slice(0, 80); const dig = b.replace(/\D/g, ''); const h = passosSql(banco.loja().regras.preparo, hoje());
    const base = `WITH c AS (SELECT p.telefone, MIN(p.criado_em) AS desde, MAX(p.criado_em) AS ultimo, COUNT(*) AS pedidos, MIN(CASE WHEN ${PAGA} THEN p.criado_em END) AS primeira, MAX(CASE WHEN ${PAGA} THEN p.criado_em END) AS ultima, SUM(CASE WHEN p.etapa IN ('novo', 'enviado') THEN 1 ELSE 0 END) AS abertos, ${PAGAS} AS pagas, ${SOMA} AS gastou, MAX(p.id) AS mais, SUM(CASE WHEN ${h.atrasados} THEN 1 ELSE 0 END) + (SELECT COUNT(*) FROM trocas t JOIN pedidos x ON x.id = t.pedido_id WHERE x.telefone = p.telefone AND t.estado IN ('pedida', 'chegou')) AS esperam FROM pedidos p WHERE p.telefone <> '' GROUP BY p.telefone), g AS (SELECT c.*, u.nome, u.email, u.endereco, COALESCE((SELECT nota FROM notas n WHERE n.telefone = c.telefone), '') AS nota FROM c JOIN pedidos u ON u.id = c.mais)`;
    const w = b ? `(limpo(nome) LIKE ? ESCAPE '\\'${contato ? ` OR EXISTS (SELECT 1 FROM pedidos y WHERE y.telefone = g.telefone AND y.email LIKE ? ESCAPE '\\')` : ''}${contato && dig.length > 3 && !/[a-z@]/.test(b) ? ' OR telefone LIKE ?' : ''})` : '1 = 1'; const v = !b ? [] : !contato ? [como(b)] : [como(b), como(b), ...(dig.length > 3 && !/[a-z@]/.test(b) ? [`%${dig}%`] : [])];
    const contas = banco.um(`${base} SELECT ${Object.entries(f).map(([k, x]) => `COALESCE(SUM(CASE WHEN ${x} THEN 1 ELSE 0 END), 0) AS ${k}`).join(', ')}, COALESCE(SUM(gastou), 0) AS vendido, COALESCE(SUM(CASE WHEN ${f.hora} THEN gastou / pagas ELSE 0 END), 0) AS volta, COALESCE(SUM(CASE WHEN ${f.hora} AND ${chamado()} THEN 1 ELSE 0 END), 0) AS chamados FROM g WHERE ${w}`, ...v);
    const { volta, chamados, ...cs } = contas; const perto = por <= 100;
    return { total: contas[filtro], contas: cs, ...(perto && !b ? { resumo: { valor: Math.round(volta), chamados, retorno: retorno(), ...melhores(base) } } : {}), clientes: banco.todos(`${base} SELECT *, CASE ${PARTES.map((k) => `WHEN ${f[k]} THEN '${k}'`).join(' ')} END AS parte FROM g WHERE ${w} AND ${f[filtro]} ORDER BY ${d.ordem === 'chamar' ? `${chamado()}, gastou DESC` : ORDEM[d.ordem] ?? ORDEM.recente}, telefone LIMIT ? OFFSET ?`, ...v, por, pagina(d) * por).map(({ mais, endereco, primeira, ultima, abertos, ...c }) => { const e = endereco && JSON.parse(endereco); return { ...c, cidade: e ? `${e.cidade} ${e.uf}` : '', ...(perto ? { ritmo: ritmoDe(c.pagas, primeira, ultima), leva: levaDe(c.telefone, 1)[0] ?? null, compras: banco.todos(`SELECT p.criado_em AS t FROM pedidos p WHERE p.telefone = ? AND ${PAGA} AND p.criado_em > ? ORDER BY p.criado_em`, c.telefone, agora() - 120 * 864e5).map((x) => x.t), agora: porque(c, h) } : {}) }; }) };
  }
  /** Tudo que a loja viveu com esta pessoa, numa linha do tempo só, e o que ela está esperando agora. */
  function ficha(telefone) {
    const l = banco.loja(); const crus = banco.todos('SELECT * FROM pedidos p WHERE telefone = ? AND telefone <> \'\' ORDER BY id DESC', telefone); if (!crus.length) throw new Aviso('Essa pessoa não está mais aqui.', 404); const f = passosSql(l.regras.preparo, hoje()); const quais = (k) => new Set(banco.todos(`SELECT p.id FROM pedidos p WHERE telefone = ? AND ${f[k]}`, telefone).map((x) => x.id)); const atraso = quais('atrasados'); const problema = quais('problema');
    const lista = crus.map((p) => { const x = ver(banco, p, l); return { ...x, atrasado: atraso.has(p.id), problema: problema.has(p.id) }; }); const valeu = (p) => Boolean(p.pago_em) && p.etapa !== 'cancelado'; /* qualquer um faz um pedido com o telefone de outro: o que foi pago vem antes */ const pagas = crus.filter((p) => p.pago_em && p.etapa !== 'cancelado' && !p.teste && p.pagamento !== 'troca'); const gastou = crus.filter((p) => p.pago_em && p.etapa !== 'cancelado' && !p.teste).reduce((s, p) => s + p.total - p.devolvido, 0); const emails = [...new Set([...crus].sort((a, b) => Number(valeu(b)) - Number(valeu(a))).map((p) => p.email).filter(Boolean))];
    const trocas = crus.flatMap((p) => trocasDe(banco, p.id, true).map((t) => ({ ...t, pedido: p.id }))); const avaliacoes = banco.todos('SELECT a.id, a.nota, a.texto, a.estado, a.resposta, a.criada AS quando, a.pedido_id AS pedido, r.nome AS produto FROM avaliacoes a JOIN pedidos p ON p.id = a.pedido_id JOIN produtos r ON r.id = a.produto_id WHERE p.telefone = ? ORDER BY a.id DESC', telefone);
    const leva = levaDe(telefone, 4); const pg = pagas.map((p) => p.criado_em);
    const enderecos = [...new Map([...crus].sort((a, b) => Number(valeu(b)) - Number(valeu(a))).filter((p) => p.endereco).map((p) => { const e = JSON.parse(p.endereco); return [`${e.cep}${e.numero}${limpo(e.complemento)}`, e]; })).values()].slice(0, 5); const marcas = emails.map(() => '?').join(','); const sacola = emails.length ? banco.um(`SELECT id, codigo, mexida, itens FROM sacolas WHERE estado = 'aberta' AND email IN (${marcas}) AND mexida > ? ORDER BY mexida DESC LIMIT 1`, ...emails, agora() - 30 * 864e5) : null;
    const clube = emails.length ? banco.um(`SELECT estado, comecou_em AS desde FROM assinaturas WHERE email IN (${marcas}) AND comecou_em IS NOT NULL ORDER BY id DESC LIMIT 1`, ...emails) : null;
    return { oferecer: oferecer(telefone), telefone, nome: crus[0].nome, emails, documento: crus.find((p) => p.documento)?.documento ?? '', ritmo: ritmoDe(pg.length, pg.at(-1), pg[0]), ultima: pg[0] ?? null, conversas: banco.todos('SELECT id, por, motivo, quando, como FROM conversas WHERE telefone = ? ORDER BY id DESC LIMIT 50', telefone), desde: crus.at(-1).criado_em, ultimo: crus[0].criado_em, pagas: pagas.length, gastou, media: pagas.length ? Math.round(gastou / pagas.length) : 0, nota: banco.um('SELECT nota FROM notas WHERE telefone = ?', telefone)?.nota ?? '', pedidos: lista, trocas, avaliacoes, leva, enderecos, creditos: emails.flatMap((e) => valesDe(banco, e)).map(({ saldo }) => ({ saldo })), sacola: sacola ? { codigo: sacola.codigo, mexida: sacola.mexida, itens: JSON.parse(sacola.itens).reduce((s, i) => s + i.quantidade, 0) } : null, clube: clube ?? null };
  }
  return {
    pedidos, clientes, ficha, falados, daLeva,
    pedido(n) { const p = banco.um('SELECT * FROM pedidos WHERE id = ?', n); if (!p) throw new Aviso('Esse pedido não existe.', 404); const vez = p.telefone ? banco.um("SELECT COUNT(*) AS n FROM pedidos WHERE telefone = ? AND id <= ? AND etapa <> 'cancelado'", p.telefone, p.id).n : 0; return { ...ver(banco, p, banco.loja()), vez }; },
    trocas(d, lista, { contato = true } = {}) { const b = limpo(d.q); const l = lista.filter((t) => !b || limpo(`${t.nome} ${contato ? t.telefone : ''} ${t.pedido} ${t.itens.map((i) => i.nome).join(' ')}`).includes(b)); const por = porVez(d); return { total: l.length, trocas: l.slice(pagina(d) * por, (pagina(d) + 1) * por) }; },
    /** As notas, as que pararam e as vendas que ficaram sem nenhuma. `sem` e `certificado` só contam se a loja usa nota. */
    notas(d, ligada = false, { contato = true } = {}) {
      const por = porVez(d); const l = banco.loja(); const [w, v] = onde(d.q, l.regras.prefixo, contato); const num = /^\d{1,9}$/.test(String(d.q ?? '').trim()) ? String(d.q).trim() : null; const [w2, v2] = num ? [`(${w} OR n.numero = ?)`, [...v, num]] : [w, v]; const base = 'FROM notas_fiscais n JOIN pedidos p ON p.id = n.pedido_id'; const espera = `n.recado = '${ESPERA_CERTIFICADO}'`;
      const F = { todas: `(n.estado NOT IN ('falta', 'erro') OR ${PARADA})`, resolver: `${PARADA} AND NOT ${espera}`, certificado: `${PARADA} AND ${espera}` }; const c = banco.um(`SELECT ${Object.entries(F).map(([k, x]) => `COALESCE(SUM(CASE WHEN ${x} THEN 1 ELSE 0 END), 0) AS ${k}`).join(', ')} ${base} WHERE ${w2}`, ...v2);
      const usa = ligada || Boolean(banco.um('SELECT 1 AS x FROM notas_fiscais LIMIT 1')); const sem = semNotaSql(l, agora()); const ns = usa ? banco.um(`SELECT COUNT(*) AS n, COALESCE(SUM(p.total + p.credito - p.devolvido), 0) AS v FROM pedidos p WHERE ${sem} AND ${w}`, ...v) : { n: 0, v: 0 }; const f = d.filtro === 'sem' || Object.hasOwn(F, d.filtro ?? '') ? d.filtro : 'todas'; const r = { ...c, fechar: usa ? fechamento(l) : null, sem: ns.n, valorSem: ns.v, total: f === 'sem' ? ns.n : c[f], usa };
      if (f === 'sem') return { ...r, lista: usa ? banco.todos(`SELECT 0 AS id, 'venda' AS tipo, 'sem' AS estado, '' AS numero, '' AS recado, p.pago_em AS quando, p.id AS pedido, NULL AS troca, p.teste, p.nome, ${FOTO}, p.total + p.credito - p.devolvido AS valor FROM pedidos p WHERE ${sem} AND ${w} ORDER BY p.pago_em, p.id LIMIT ? OFFSET ?`, ...v, por, pagina(d) * por) : [] };
      return { ...r, lista: banco.todos(`SELECT n.id, n.tipo, n.estado, n.numero, n.recado, COALESCE(n.autorizada_em, n.criada_em) AS quando, n.pedido_id AS pedido, n.troca_id AS troca, n.teste, p.nome, ${FOTO}, p.total + p.credito AS cheio, n.xml, (SELECT valor FROM trocas t WHERE t.id = n.troca_id) AS voltou, ${espera} AS espera ${base} WHERE ${w2} AND ${F[f]} ORDER BY ${PARADA} DESC, quando DESC, n.id DESC LIMIT ? OFFSET ?`, ...v2, por, pagina(d) * por).map(({ xml, cheio, voltou, ...n }) => ({ ...n, espera: Boolean(n.espera), valor: valorDaNota(xml) || voltou || cheio })) };
    },
    /** O dinheiro que voltou para cliente, por serviço de pagamento ou por fora. */
    devolucoes(d, { contato = true } = {}) {
      const por = porVez(d); const [w, v] = onde(d.q, banco.loja().regras.prefixo, contato); const mes = agora() - 30 * 864e5; const base = "FROM (SELECT d.id, d.valor, d.estado, d.motivo, d.erro, d.criada_em AS quando, d.terminou, g.conexao, g.meio, g.pedido_id AS pedido FROM devolucoes d JOIN pagamentos g ON g.id = d.pagamento_id WHERE d.estado <> 'fora' UNION ALL SELECT -p.id, p.devolvido_fora, 'feita', 'Devolvido direto por você', '', (SELECT MAX(quando) FROM pedido_passos x WHERE x.pedido_id = p.id AND x.passo = 'devolvido'), NULL, 'fora', '', p.id FROM pedidos p WHERE p.devolvido_fora > 0) z JOIN pedidos p ON p.id = z.pedido";
      const F = { todas: '1 = 1', resolver: "z.estado = 'falhou'", voltando: "z.estado = 'pedida'" }; const f = Object.hasOwn(F, d.filtro ?? '') ? d.filtro : 'todas'; const c = banco.um(`SELECT ${Object.entries(F).map(([k, x]) => `COALESCE(SUM(CASE WHEN ${x} THEN 1 ELSE 0 END), 0) AS ${k}`).join(', ')} ${base} WHERE ${w}`, ...v);
      const soma = banco.todos(`SELECT CASE WHEN z.motivo IN ('', 'Pedido cancelado') OR z.motivo LIKE 'Pago %' THEN 'cancelado' WHEN z.motivo LIKE 'Faltou%' THEN 'faltou' WHEN z.motivo LIKE 'Troca%' OR z.motivo LIKE 'Devolu%' THEN 'troca' ELSE 'voce' END AS k, SUM(z.valor) AS v, COUNT(*) AS n ${base} WHERE z.estado = 'feita' AND z.quando > ? GROUP BY 1 ORDER BY 2 DESC`, mes); const vendeu = banco.um("SELECT COALESCE(SUM(total), 0) AS v FROM pedidos WHERE pago_em > ? AND teste = 0 AND pagamento <> 'troca'", mes).v; const parado = banco.um("SELECT COALESCE(SUM(valor), 0) AS v FROM devolucoes WHERE estado = 'falhou'").v;
      const meses = Array.from({ length: 6 }, (_, i) => { const [y, m] = diaDe(agora()).split('-').map(Number); return new Date(Date.UTC(y, m - 6 + i, 1)).toISOString().slice(0, 7); }).map((k) => ({ mes: k, v: 0 })); for (const x of banco.todos(`SELECT z.quando, z.valor ${base} WHERE z.estado = 'feita' AND z.quando > ?`, agora() - 190 * 864e5)) { const y = meses.find((q) => q.mes === diaDe(x.quando).slice(0, 7)); if (y) y.v += x.valor; }
      // Por que devolvem de verdade: o motivo que o cliente marcou, e os produtos que mais voltam perto do que venderam.
      const d90 = agora() - 90 * 864e5; const motivos = banco.todos("SELECT motivo AS k, COUNT(*) AS n, SUM(valor) AS v FROM trocas WHERE criada_em > ? AND estado NOT IN ('recusada', 'cancelada') GROUP BY motivo ORDER BY n DESC", d90);
      const voltam = banco.todos(`SELECT i.produto_id AS id, MAX(i.nome) AS nome, MAX(i.foto) AS foto, MAX(i.fundo) AS fundo, SUM(ti.quantidade) AS n, (SELECT SUM(x.quantidade) FROM pedido_itens x JOIN pedidos p ON p.id = x.pedido_id WHERE x.produto_id = i.produto_id AND p.pago_em > ? AND p.teste = 0) AS vendeu,
        (SELECT t2.motivo FROM troca_itens y JOIN trocas t2 ON t2.id = y.troca_id JOIN pedido_itens i2 ON i2.id = y.item_id WHERE i2.produto_id = i.produto_id AND t2.criada_em > ? GROUP BY t2.motivo ORDER BY COUNT(*) DESC, t2.motivo LIMIT 1) AS motivo
        FROM troca_itens ti JOIN trocas t ON t.id = ti.troca_id JOIN pedido_itens i ON i.id = ti.item_id WHERE t.criada_em > ? AND t.estado NOT IN ('recusada', 'cancelada') AND i.produto_id IS NOT NULL GROUP BY i.produto_id ORDER BY n DESC, i.produto_id LIMIT 4`, d90, d90, d90);
      return { ...c, meses, motivos, voltam, total: c[f], mes: soma.reduce((s, x) => s + x.v, 0), porque: soma, vendeu, parado, lista: banco.todos(`SELECT z.*, p.nome, p.telefone, (SELECT t.motivo FROM trocas t WHERE t.pedido_id = p.id AND z.motivo NOT LIKE 'Pedido cancelado%' ORDER BY t.id DESC LIMIT 1) AS disse, ${FOTO} ${base} WHERE ${w} AND ${F[f]} ORDER BY z.estado = 'falhou' DESC, z.quando DESC LIMIT ? OFFSET ?`, ...v, por, pagina(d) * por) };
    },
    /** A loja está dando conta? O que entrou e o que saiu em cada dia, quanto demora e quanto chega no dia prometido. */
    ritmo() {
      const f = passosSql(banco.loja().regras.preparo, hoje()); const t = agora(); const zero = Date.parse(`${hoje()}T00:00:00-03:00`); const dias = Array.from({ length: 14 }, (_, i) => ({ dia: diaDe(zero - (13 - i) * 864e5), entrou: 0, saiu: 0 })); const em = new Map(dias.map((d) => [d.dia, d])); const de = zero - 13 * 864e5;
      for (const x of banco.todos(`SELECT COALESCE(p.pago_em, p.criado_em) AS q FROM pedidos p WHERE ${OK} AND p.etapa <> 'cancelado' AND COALESCE(p.pago_em, p.criado_em) >= ?`, de)) { const d = em.get(diaDe(x.q)); if (d) d.entrou += 1; }
      for (const x of banco.todos("SELECT MIN(quando) AS q FROM pedido_passos s JOIN pedidos p ON p.id = s.pedido_id WHERE s.passo = 'enviado' AND p.etapa <> 'cancelado' GROUP BY pedido_id HAVING q >= ?", de)) { const d = em.get(diaDe(x.q)); if (d) d.saiu += 1; }
      const semana = dias.slice(-8, -1); const media = (k) => semana.reduce((s, d) => s + d[k], 0) / 7;
      const horas = banco.todos("SELECT (MIN(s.quando) - p.pago_em) / 36e5 AS h FROM pedido_passos s JOIN pedidos p ON p.id = s.pedido_id WHERE s.passo = 'enviado' AND p.pago_em IS NOT NULL GROUP BY p.id HAVING MIN(s.quando) >= ? AND h >= 0 ORDER BY h", t - 30 * 864e5).map((x) => x.h);
      const chegou = banco.todos("SELECT p.chega, MIN(s.quando) AS q FROM pedido_passos s JOIN pedidos p ON p.id = s.pedido_id WHERE s.passo = 'entregue' AND p.etapa = 'entregue' AND p.chega IS NOT NULL GROUP BY p.id HAVING q >= ?", t - 30 * 864e5);
      // Quem já passou do dia e não chegou conta como atraso, senão a nota fica bonita à toa.
      return { dias, entra: media('entrou'), sai: media('saiu'), fila: banco.um(`SELECT COUNT(*) AS n FROM pedidos p WHERE (${f.separar}) OR (${f.embalar}) OR (${f.enviar})`).n, horas: horas.length ? horas[Math.floor(horas.length / 2)] : null, chegaram: chegou.length + banco.um("SELECT COUNT(*) AS n FROM pedidos p WHERE p.etapa = 'enviado' AND p.chega < ?", hoje()).n, noDia: chegou.filter((x) => diaDe(x.q) <= x.chega).length };
    },
    /** O que pede ação no Dinheiro, para o menu e a tela Hoje. */
    dinheiroParado: () => ({ notas: banco.um(`SELECT COUNT(*) AS n FROM notas_fiscais n JOIN pedidos p ON p.id = n.pedido_id WHERE ${PARADA} AND n.recado <> ?`, ESPERA_CERTIFICADO).n, devolucoes: banco.um("SELECT COUNT(*) AS n FROM devolucoes WHERE estado = 'falhou'").n }),
  };
}
