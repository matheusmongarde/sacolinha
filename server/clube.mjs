import crypto from 'node:crypto';
import { DIA, precoClube, regraClube, somaMeses } from '../compartilhado/clube.mjs';
import { comRegras } from '../compartilhado/frete.mjs';
import demonstracao from './conexoes/demonstracao.mjs';
import { Aviso } from './erro.mjs';
import { emailLimpo } from './pedidos.mjs';

const CARENCIA = 3 * DIA; const ARREPENDE = 7 * DIA; const NASCENDO = ['abrindo', 'aberta', 'confirmando']; const VIVAS = [...NASCENDO, 'ativa', 'pausada', 'atrasada'];
const lista = (l) => l.map((x) => `'${x}'`).join(',');
/** Tem assinatura que ainda cobra? Enquanto tiver, a conta não some. */
export const assinaturaViva = (banco, email) => Boolean(banco.um(`SELECT 1 FROM assinaturas WHERE email = ? AND estado IN (${lista(VIVAS)})`, email));

/** O clube da loja. Quem cobra todo mês é o serviço de pagamento; a loja consulta e decide uma coisa só: até quando está pago.
 *  Benefício vale até lá. Pausou, cancelou ou o cartão falhou: ninguém perde o que já pagou, ninguém ganha o que não pagou. */
export function criarClube(banco, conexoes, tarefas, { buscar, avisar = () => {}, agora = Date.now } = {}) {
  const ler = (a) => a && { ...a, dados: JSON.parse(a.dados) }; const linha = (id) => ler(banco.um('SELECT * FROM assinaturas WHERE id = ?', id));
  const servico = (id) => (id === demonstracao.id ? { ...demonstracao, segredos: {} } : conexoes.pegar(id));
  const cobrancas = (id) => banco.todos('SELECT * FROM assinatura_cobrancas WHERE assinatura_id = ? ORDER BY em DESC, id DESC', id);
  const guardar = (id, dados) => banco.faz('UPDATE assinaturas SET dados = ? WHERE id = ?', JSON.stringify(dados), id);
  const filas = new Map(); // uma coisa por vez para cada pessoa
  const vezDe = (email, f) => { const p = (filas.get(email) ?? Promise.resolve()).catch(() => {}).then(f); filas.set(email, p); p.catch(() => {}).finally(() => { if (filas.get(email) === p) filas.delete(email); }); return p; };
  const calado = async (f) => { try { return await f(); } catch (e) { if (!('definitivo' in e) && !(e instanceof Aviso)) console.error(e); return null; } };

  function quem(loja, dono = false) { dono ||= Boolean(banco.teste); const l = conexoes.ligadas('pagamento').filter((c) => c.clube && (dono || !c.teste)); return l.find((c) => c.id === loja.clube.quem) ?? l[0] ?? (dono ? servico(demonstracao.id) : null); }
  // Três dias de folga para o banco processar a mensalidade. Quem pulou o mês não tem folga: não há mensalidade a caminho.
  const vale = (a) => Boolean(a?.comecou_em) && a.valido_ate + (['ativa', 'atrasada'].includes(a.estado) && !/"cobraEm"/.test(typeof a.dados === 'string' ? a.dados : JSON.stringify(a.dados)) ? CARENCIA : 0) > agora();
  /** Esta pessoa é do clube agora? Assinatura de teste só vale para o dono. */
  const socio = (email, dono = false) => (email ? banco.todos('SELECT * FROM assinaturas WHERE email = ? AND comecou_em IS NOT NULL ORDER BY valido_ate DESC', email).filter((a) => vale(a) && (dono || !a.teste))[0] ?? null : null);

  const pagoAte = (id, sobra) => { const n = banco.um("SELECT MAX(ate) AS n FROM assinatura_cobrancas WHERE assinatura_id = ? AND estado = 'paga'", id).n; return n ? n + sobra : 0; };
  /** Grava o que o serviço respondeu. */
  function aplicar(id, r) {
    return banco.junto(() => {
      const a = linha(id); const t = agora(); if (r.referencia && r.referencia !== a.codigo) throw Object.assign(new Error(`A resposta da assinatura ${id} não bate.`), { definitivo: true });
      for (const c of r.cobrancas ?? []) {
        const x = banco.um('SELECT * FROM assinatura_cobrancas WHERE assinatura_id = ? AND externo = ?', id, c.externo); const nossa = ['devolvendo', 'devolvida'].includes(x?.estado) && c.estado === 'paga';
        if (!x) banco.faz('INSERT INTO assinatura_cobrancas (assinatura_id, externo, valor, estado, em, ate, pagamento, recado) VALUES (?,?,?,?,?,?,?,?)', id, c.externo, c.valor, c.estado, c.em, c.ate, c.pagamento ?? '', c.recado ?? '');
        else banco.faz('UPDATE assinatura_cobrancas SET valor = ?, estado = ?, em = ?, ate = ?, pagamento = ?, recado = ? WHERE id = ?', c.valor, nossa ? x.estado : c.estado, c.em, c.ate, c.pagamento ?? x.pagamento, c.recado ?? '', x.id);
      }
      const l = cobrancas(id); const ultima = l.find((c) => c.em <= t && c.estado !== 'esperando'); const comecou = a.comecou_em ?? (l.some((c) => c.estado === 'paga') ? t : null);
      let estado = r.estado; if (estado === 'ativa' && r.cancela) estado = 'cancelada'; if ((estado === 'ativa' || (estado === 'pausada' && !a.volta_em)) && ultima?.estado === 'falhou') estado = 'atrasada'; if (estado === 'ativa' && !comecou) estado = 'confirmando';
      if (estado === 'atrasada' && !comecou) estado = 'confirmando';
      const valido = pagoAte(id, a.sobra); const { cartao, ...dados } = a.dados; if (r.url) dados.url = r.url; if (r.estado === 'cancelada') dados.fim = true; if (r.externo) delete dados.trocando; const recado = ['atrasada', 'confirmando'].includes(estado) && ultima?.estado === 'falhou' ? ultima.recado : r.recado ?? '';
      banco.faz('UPDATE assinaturas SET externo = ?, sessao = ?, cliente = ?, estado = ?, valido_ate = ?, proxima = ?, comecou_em = ?, terminou_em = ?, volta_em = ?, recado = ?, dados = ?, conferido_em = ? WHERE id = ?',
        r.externo ?? a.externo, r.sessao ?? a.sessao, r.cliente ?? a.cliente, estado, valido, r.proxima ?? a.proxima, comecou, estado === 'cancelada' ? a.terminou_em ?? t : null, estado === 'pausada' ? a.volta_em : null, recado, JSON.stringify(dados), t, id);
      if (comecou && !a.comecou_em) { avisar(id, 'clubeComecou'); avisar(id, 'dono'); }
      if (estado === 'atrasada' && a.estado !== 'atrasada') avisar(id, 'clubeFalhou', `-${ultima?.id ?? t}`);
      if (estado === 'cancelada' && a.comecou_em && a.estado !== 'cancelada') avisar(id, 'clubeAcabou');
      return linha(id);
    });
  }
  const fechar = (id, recado = '') => { banco.faz("UPDATE assinaturas SET estado = 'cancelada', terminou_em = COALESCE(terminou_em, ?), recado = ?, volta_em = NULL, conferido_em = ? WHERE id = ?", agora(), recado, agora(), id); return linha(id); };

  /** A resposta se perdeu na hora de assinar? Stripe repete com a mesma chave; no Mercado Pago a loja procura antes de tentar de novo. */
  async function nascer(a, c) {
    const nome = banco.loja().clube.nome;
    try {
      if (c.clube.achar && a.dados.tentou) { const r = await c.clube.achar(c.segredos, a, { buscar }); if (r) return aplicar(a.id, r); return a.criado_em < agora() - 18e4 ? fechar(a.id) : a; }
      if (c.clube.achar) guardar(a.id, { ...a.dados, cartao: undefined, tentou: true });
      const r = await c.clube.abrir(c.segredos, { nome: `${nome}, ${banco.loja().nome}`.slice(0, 60), valor: a.preco, email: a.email, pagador: a.dados.pagador, referencia: a.codigo, chave: a.chave, volta: a.dados.volta, cartao: a.dados.cartao, criado: a.criado_em }, { buscar });
      if (r.sim) guardar(a.id, { ...linha(a.id).dados, sim: r.sim }); return aplicar(a.id, r);
    } catch (e) {
      if (e.definitivo) { console.error(`Clube ${a.id}: ${e.message}`, e.corpo?.message ?? e.corpo?.error?.message ?? ''); fechar(a.id, 'Não deu para assinar assim. Confira o cartão ou use outro.'); } throw e;
    }
  }
  async function olhar(id) {
    const a = linha(id); const c = a && servico(a.conexao); if (!c?.clube) return a;
    if (a.estado === 'abrindo') return nascer(a, c); if (!a.externo && !a.sessao) return a;
    return aplicar(id, await c.clube.consultar(c.segredos, a, { buscar }));
  }
  const conferir = (a) => vezDe(a.email, () => olhar(a.id));
  /** Pede ao serviço e só depois grava: se ele recusar, nada muda aqui. */
  async function mandar(a, f) {
    const c = servico(a.conexao); if (!c?.clube) throw new Aviso('A loja está sem o serviço que cobra o clube. Fale com ela.', 409);
    let r; try { r = await f(c.clube, c.segredos); } catch (e) { throw 'definitivo' in e ? new Aviso(e.definitivo ? 'O serviço de pagamento não aceitou agora. Tente de novo ou fale com a loja.' : e.message, 502) : e; }
    if (r?.sim) guardar(a.id, { ...linha(a.id).dados, sim: r.sim }); return r;
  }
  const dela = (email, dono) => { const l = banco.todos('SELECT * FROM assinaturas WHERE email = ? ORDER BY id DESC', email).map(ler).filter((a) => dono || !a.teste); return l.find((a) => VIVAS.includes(a.estado)) ?? l.find(vale) ?? null; };
  const minha = (email, dono) => { const a = dela(email, dono); if (!a) throw new Aviso('Você não está no clube.', 404); return a; };

  const pedirVolta = (cid) => { banco.faz("UPDATE assinatura_cobrancas SET estado = 'devolvendo', recado = '' WHERE id = ?", cid); tarefas.por('clube-devolver', { id: cid }, { unica: `clube-devolver-${cid}-${crypto.randomUUID()}` }); };
  tarefas.ensinar('clube-devolver', async ({ id }) => {
    const x = banco.um('SELECT * FROM assinatura_cobrancas WHERE id = ?', id); if (!x || x.estado === 'devolvida') return; const a = linha(x.assinatura_id); const c = servico(a.conexao); banco.faz("UPDATE assinatura_cobrancas SET estado = 'devolvendo' WHERE id = ?", id);
    try { if (!c?.clube) throw Object.assign(new Error('Conecte de novo o serviço de pagamento para devolver.'), { definitivo: true }); const r = await c.clube.devolver(c.segredos, a, x, { chave: `clube-${x.id}` }, { buscar }); if (r?.sim) guardar(a.id, { ...linha(a.id).dados, sim: r.sim }); } catch (e) {
      if (e.definitivo) banco.junto(() => { banco.faz("UPDATE assinatura_cobrancas SET estado = 'paga', recado = ? WHERE id = ?", e.message, id); banco.faz('UPDATE assinaturas SET valido_ate = ? WHERE id = ?', pagoAte(a.id, a.sobra), a.id); }); throw e;
    }
    banco.faz("UPDATE assinatura_cobrancas SET estado = 'devolvida', recado = '' WHERE id = ?", id);
  });
  const semDireito = (a) => banco.faz('UPDATE assinaturas SET valido_ate = MIN(valido_ate, MAX(?, ?)), sobra = 0 WHERE id = ?', pagoAte(a.id, 0), agora() - CARENCIA, a.id);
  /** Sozinha, a pessoa desiste uma vez. Entrar, usar o desconto e pedir de volta todo mês, só falando com a loja. */
  const jaVoltou = (a) => Boolean(a.email && banco.um("SELECT 1 FROM assinatura_cobrancas c JOIN assinaturas x ON x.id = c.assinatura_id WHERE x.email = ? AND x.id <> ? AND c.estado IN ('devolvendo', 'devolvida')", a.email, a.id));
  const podeArrepender = (a) => Boolean(a.comecou_em) && a.estado !== 'cancelada' && agora() - a.comecou_em < ARREPENDE && cobrancas(a.id).some((c) => c.estado === 'paga') && !jaVoltou(a);

  async function cancelar(a, { devolver = false } = {}) {
    if (a.estado === 'cancelada') return a; const volta = devolver && podeArrepender(a); const ja = volta || !a.comecou_em || a.estado === 'atrasada' || a.valido_ate < agora();
    if (a.externo || a.sessao) await mandar(a, (k, s) => k.cancelar(s, a, { ja }, { buscar }));
    banco.junto(() => { fechar(a.id); if (ja) guardar(a.id, { ...linha(a.id).dados, fim: true }); if (volta) { for (const c of cobrancas(a.id)) if (c.estado === 'paga') pedirVolta(c.id); semDireito(a); } if (a.comecou_em) avisar(a.id, 'clubeAcabou'); });
    if (volta) await tarefas.rodar(); return linha(a.id);
  }
  async function voltar(a) {
    if (a.estado !== 'pausada') throw new Aviso('O clube não está parado.', 409); const antes = a.proxima > agora();
    await mandar(a, (k, s) => k.voltar(s, a, { buscar })); banco.faz("UPDATE assinaturas SET estado = 'ativa', volta_em = NULL WHERE id = ?", a.id); if (antes) { const { cobraEm, ...d } = linha(a.id).dados; guardar(a.id, d); }
    await calado(() => olhar(a.id)); return linha(a.id);
  }

  let rodando = false;
  const api = {
    quem, socio, vale, conferir,
    /** Dá para entrar no clube agora? É só com ele aberto que um produto fica reservado para quem é do clube. */
    aberto: (loja, dono) => loja.clube.liga && Boolean(quem(loja, dono)),
    ver(a, painel = false) {
      if (!a) return null; const c = servico(a.conexao); const l = cobrancas(a.id).filter((x) => x.estado !== 'esperando');
      const r = { id: a.id, estado: a.estado, vale: vale(a), ate: a.valido_ate || null, proxima: a.dados.cobraEm && a.dados.cobraEm > agora() ? a.dados.cobraEm : a.proxima, parado: Boolean(a.volta_em), preco: a.preco, desde: a.comecou_em, recado: a.recado, conexao: a.conexao, teste: Boolean(a.teste), url: a.estado === 'aberta' ? a.dados.url ?? null : null,
        desfaz: Boolean(a.estado === 'cancelada' && c?.clube?.desfazer && a.valido_ate > agora() && !a.dados.fim), cartao: c?.clube?.como ?? null, arrepende: podeArrepender(a), poupou: banco.um("SELECT COALESCE(SUM(clube_poupou), 0) AS n FROM pedidos WHERE clube_id = ? AND pago_em IS NOT NULL AND etapa <> 'cancelado'", a.id).n, cobrancas: l.map((x) => ({ id: x.id, valor: x.valor, estado: x.estado, em: x.em, recado: x.recado })) };
      return painel ? { ...r, nome: a.nome, email: a.email, servico: c?.nome ?? a.conexao, pedidos: banco.um("SELECT COUNT(*) AS n FROM pedidos WHERE clube_id = ? AND etapa <> 'cancelado'", a.id).n, telefone: banco.um("SELECT telefone FROM pedidos WHERE email = ? AND telefone <> '' ORDER BY pago_em IS NULL, id DESC LIMIT 1", a.email)?.telefone ?? '' } : r;
    },
    dela: (email, dono = false) => api.ver(dela(email, dono)),
    async fresca(email, dono) { const a = dela(email, dono); if (a && (NASCENDO.includes(a.estado) || a.dados.trocando) && a.conferido_em < agora() - 3000) await calado(() => conferir(a)); return api.dela(email, dono); },

    assinar: (email, { nome = '', cartao = null, pagador = '', base = '', dono = false }) => vezDe(email, async () => {
      const loja = banco.loja(); if (!loja.clube.liga) throw new Aviso('O clube não está aberto agora.', 409); const c = quem(loja, dono); if (!c) throw new Aviso('O clube não está recebendo agora. Fale com a loja.', 409);
      if (c.clube.como === 'formulario' && !/^[\w-]{16,120}$/.test(cartao ?? '')) throw new Aviso('Preencha os dados do cartão.'); const paga = emailLimpo(pagador || email);
      for (const x of banco.todos(`SELECT id FROM assinaturas WHERE email = ? AND estado IN (${lista(VIVAS)})`, email)) {
        let a = linha(x.id); if (NASCENDO.includes(a.estado)) { await calado(() => olhar(x.id)); a = linha(x.id); }
        if (a.estado === 'aberta' && a.conexao === c.id && a.preco === loja.clube.preco && c.clube.como === 'pagina') return api.ver(a);
        if (['abrindo', 'confirmando'].includes(a.estado) && !a.recado) throw new Aviso('Ainda estou conferindo com o banco. Espere um pouco, não precisa pagar de novo.', 409);
        if (NASCENDO.includes(a.estado)) await cancelar(a); else if (a.estado !== 'cancelada') throw new Aviso('Você já está no clube.', 409);
      }
      // Cancelou e voltou antes de acabar: os dias que já pagou somam.
      const sobra = Math.max(0, ...banco.todos('SELECT * FROM assinaturas WHERE email = ? AND comecou_em IS NOT NULL', email).filter((a) => Boolean(a.teste) === Boolean(c.teste || (c.id === demonstracao.id && !banco.teste))).map((a) => a.valido_ate - agora()));
      const id = Number(banco.faz('INSERT INTO assinaturas (codigo, email, nome, conexao, estado, preco, chave, sobra, dados, teste, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?)', crypto.randomBytes(12).toString('base64url'), email, nome, c.id, 'abrindo', loja.clube.preco, crypto.randomUUID(), sobra,
        JSON.stringify({ volta: `${base}/clube?voltou=1`, pagador: paga, ...(cartao ? { cartao } : {}) }), c.teste || (c.id === demonstracao.id && !banco.teste) ? 1 : 0, agora()).lastInsertRowid);
      try { return api.ver(await nascer(linha(id), c)); } catch (e) { if (linha(id).estado === 'abrindo') return api.ver(linha(id)); throw 'definitivo' in e ? new Aviso(linha(id).recado || e.message, 409) : e; }
    }),
    /** Pula 1 ou 2 cobranças. O que já está pago continua valendo até o fim. */
    pular: (email, meses, dono) => vezDe(email, async () => {
      const a = minha(email, dono); if (![1, 2].includes(meses)) throw new Aviso('Escolha 1 ou 2 meses.'); if (a.estado !== 'ativa') throw new Aviso(a.estado === 'pausada' ? 'O clube já está parado.' : 'Agora não dá para pular. Resolva o pagamento antes.', 409);
      if (!a.proxima || a.proxima < agora() + 36e5) throw new Aviso('A cobrança deste mês já está saindo. Dá para pular a próxima.', 409);
      const volta = somaMeses(a.proxima, meses - 1) + DIA; await mandar(a, (k, s) => k.pausar(s, a, { volta }, { buscar }));
      banco.faz("UPDATE assinaturas SET estado = 'pausada', volta_em = ? WHERE id = ?", volta, a.id); guardar(a.id, { ...linha(a.id).dados, cobraEm: somaMeses(a.proxima, meses) }); return api.ver(linha(a.id));
    }),
    voltar: (email, dono) => vezDe(email, async () => api.ver(await voltar(minha(email, dono)))),
    cancelar: (email, devolver, dono) => vezDe(email, async () => api.ver(await cancelar(minha(email, dono), { devolver }))),
    desfazer: (email, dono) => vezDe(email, async () => {
      const a = minha(email, dono); if (!api.ver(a).desfaz) throw new Aviso('Essa assinatura já terminou. Assine de novo.', 409);
      await mandar(a, (k, s) => k.desfazer(s, a, { buscar })); banco.faz("UPDATE assinaturas SET estado = 'ativa', terminou_em = NULL WHERE id = ?", a.id); return api.ver(await olhar(a.id));
    }),
    /** Trocar o cartão: com o código do cartão novo, ou na página do serviço. */
    cartao: (email, token, base, dono) => vezDe(email, async () => {
      const a = minha(email, dono); if (!VIVAS.includes(a.estado) || !a.externo) throw new Aviso('Essa assinatura não tem mais cobrança.', 409); const c = servico(a.conexao); if (c?.clube?.como === 'formulario' && !/^[\w-]{16,120}$/.test(token ?? '')) throw new Aviso('Preencha os dados do cartão.');
      const r = await mandar(a, (k, s) => k.cartao(s, a, { token, volta: `${base}/clube?cartao=1` }, { buscar })); if (r?.url) guardar(a.id, { ...linha(a.id).dados, trocando: agora() }); else await calado(() => olhar(a.id)); return { url: r?.url ?? null, clube: api.ver(linha(a.id)) };
    }),

    // ---- para o dono
    listar: () => banco.todos(`SELECT * FROM assinaturas WHERE comecou_em IS NOT NULL OR estado IN (${lista(VIVAS)}) ORDER BY id DESC LIMIT 1000`).map((a) => ({ ...api.ver(ler(a), true), usou: banco.um("SELECT MAX(criado_em) AS t FROM pedidos WHERE clube_id = ? AND pago_em IS NOT NULL AND etapa <> 'cancelado'", a.id).t })),
    numeros() {
      const mes = agora() - 30 * DIA; const n = (sql, ...p) => banco.um(sql, ...p).n; const l = banco.todos('SELECT * FROM assinaturas WHERE teste = 0 AND comecou_em IS NOT NULL');
      return { socios: new Set(l.filter(vale).map((a) => a.email)).size, porMes: l.filter((a) => ['ativa', 'atrasada'].includes(a.estado)).reduce((s, a) => s + a.preco, 0), entrou: n("SELECT COALESCE(SUM(c.valor), 0) AS n FROM assinatura_cobrancas c JOIN assinaturas a ON a.id = c.assinatura_id WHERE a.teste = 0 AND c.estado = 'paga' AND c.em BETWEEN ? AND ?", mes, agora()), deu: n("SELECT COALESCE(SUM(clube_poupou), 0) AS n FROM pedidos WHERE clube_id IS NOT NULL AND teste = 0 AND pago_em IS NOT NULL AND etapa <> 'cancelado' AND criado_em > ?", mes), compraram: n("SELECT COALESCE(SUM(total - devolvido), 0) AS n FROM pedidos WHERE clube_id IS NOT NULL AND teste = 0 AND pago_em IS NOT NULL AND etapa <> 'cancelado' AND criado_em > ?", mes), mudou: api.mudou() };
    },
    /** O clube faz comprar mais? O que cada pessoa gastava por mês nos 90 dias antes de entrar, contra o que gasta desde que entrou. */
    mudou() {
      const t = agora(); const soma = (email, a, b) => banco.um("SELECT COALESCE(SUM(total - devolvido), 0) AS n FROM pedidos WHERE email = ? AND pago_em IS NOT NULL AND etapa <> 'cancelado' AND teste = 0 AND pagamento <> 'troca' AND criado_em >= ? AND criado_em < ?", email, a, b).n; const abriu = banco.um('SELECT MIN(criado_em) AS t FROM pedidos').t ?? t; let antes = 0; let depois = 0; let n = 0;
      for (const a of banco.todos("SELECT email, MIN(comecou_em) AS d FROM assinaturas WHERE teste = 0 AND comecou_em IS NOT NULL AND email <> '' GROUP BY email")) { const de = Math.max(a.d - 90 * DIA, abriu); if (t - a.d < 14 * DIA || a.d - de < 14 * DIA) continue; n += 1; antes += (soma(a.email, de, a.d) / (a.d - de)) * 30 * DIA; depois += (soma(a.email, a.d, t) / (t - a.d)) * 30 * DIA; }
      return n < 5 ? null : { n, antes: Math.round(antes / n), depois: Math.round(depois / n) };
    },
    /** Quem compra e ainda não é do clube, mas economizaria mais do que ele custa. */
    convidar() {
      const l = banco.loja(); const c = l.clube; if (!c.liga || !c.preco) return { preco: c.preco, liga: c.liga, lista: [] }; const socios = new Set(banco.todos('SELECT * FROM assinaturas WHERE teste = 0').filter((a) => vale(a) || VIVAS.includes(a.estado)).map((a) => a.email));
      return { preco: c.preco, liga: true, lista: [...api.economia(c)].map(([email, v]) => ({ email, poupa: Math.round(v / 3) })).filter((x) => x.poupa > c.preco && !socios.has(x.email)).sort((a, b) => b.poupa - a.poupa).map((x) => { const p = banco.um('SELECT nome, telefone, codigo FROM pedidos WHERE email = ? ORDER BY pago_em IS NULL, id DESC LIMIT 1', x.email); return { ...x, ...p, chamado: p.telefone ? banco.um("SELECT MAX(quando) AS t FROM conversas WHERE telefone = ? AND motivo = 'Convite do clube'", p.telefone).t : null, parou: Boolean(banco.um('SELECT 1 FROM silencio WHERE email = ?', x.email)) }; }) };
    },
    /** Com estes benefícios, quem comprou nos últimos 90 dias teria ganhado mais do que paga? E a loja? */
    simular(d) {
      const l = [...api.economia(d).values()].map((v) => Math.round(v / 3)); const ganham = l.filter((v) => v > d.preco); return { de: l.length, ganham: ganham.length, recebe: ganham.length * d.preco, da: ganham.reduce((s, v) => s + v, 0) };
    },
    /** Quanto cada pessoa de fora do clube teria economizado em 90 dias. */
    economia(d) {
      const pessoas = new Map(); const pct = new Map(banco.todos('SELECT id, clube FROM produtos').map((p) => [p.id, p.clube]));
      for (const p of banco.todos("SELECT id, email, subtotal, frete, frete_cheio, endereco FROM pedidos WHERE pago_em IS NOT NULL AND etapa <> 'cancelado' AND teste = 0 AND clube_id IS NULL AND troca_de IS NULL AND email <> '' AND criado_em > ?", agora() - 90 * DIA)) {
        let v = 0; for (const i of banco.todos('SELECT produto_id, preco, quantidade FROM pedido_itens WHERE pedido_id = ?', p.id)) v += (i.preco - precoClube(i.preco, d.desconto, pct.get(i.produto_id))) * i.quantidade;
        if (p.frete && p.endereco) v += Math.max(0, p.frete - comRegras([{ id: 'x', nome: '', preco: p.frete_cheio ?? p.frete, endereco: true, gratisAcima: null }], { regras: regraClube({ ...d, nome: 'x' }), subtotal: p.subtotal - v, cep: JSON.parse(p.endereco).cep, produtos: [] })[0].preco);
        pessoas.set(p.email, (pessoas.get(p.email) ?? 0) + v);
      }
      return pessoas;
    },
    cancelarPeloDono: async (id) => { const a = linha(id); if (!a) throw new Aviso('Essa assinatura não existe.', 404); await vezDe(a.email, () => cancelar(linha(id))); },
    async devolver(cid) {
      const x = banco.um('SELECT * FROM assinatura_cobrancas WHERE id = ?', cid); if (!x) throw new Aviso('Essa cobrança não existe.', 404); const a = linha(x.assinatura_id);
      await vezDe(a.email, async () => banco.junto(() => { if (banco.um('SELECT estado FROM assinatura_cobrancas WHERE id = ?', cid).estado !== 'paga') throw new Aviso('Essa cobrança não pode ser devolvida.', 409); pedirVolta(cid); semDireito(a); })); await tarefas.rodar();
    },
    /** Produto novo que abre antes para o clube: quem é do clube fica sabendo. */
    anunciar(pid) { const l = banco.loja(); const p = banco.um('SELECT id, ativo, clube_ate FROM produtos WHERE id = ?', pid); if (!p?.ativo || !(p.clube_ate > agora()) || !l.clube.liga) return; const foi = new Set(); for (const a of banco.todos('SELECT * FROM assinaturas WHERE teste = 0 AND comecou_em IS NOT NULL')) if (vale(a) && !foi.has(a.email)) { foi.add(a.email); avisar(a.id, 'clubeAntes', `-${pid}`, { produto: pid }); } },
    async simularPasso(id, oque) { const a = linha(id); if (a?.conexao !== demonstracao.id) throw new Aviso('Só a assinatura de demonstração anda assim.', 409); await vezDe(a.email, async () => { const d = linha(id).dados; guardar(id, { ...d, sim: demonstracao.clube.andar(d.sim, oque, { valor: a.preco, agora: agora() }) }); if (oque === 'mes' && a.volta_em) { const { cobraEm, ...r } = linha(id).dados; guardar(id, r); banco.faz('UPDATE assinaturas SET volta_em = NULL WHERE id = ?', id); } await olhar(id); }); },

    campainha(conexao, ids) { for (const i of new Set(ids.filter((x) => typeof x === 'string' || typeof x === 'number').map(String))) for (const a of banco.todos('SELECT id, email FROM assinaturas WHERE conexao = ? AND (externo = ? OR sessao = ?)', conexao, i, i)) calado(() => conferir(a)); },
    async vigiar() {
      if (rodando) return; rodando = true;
      try {
        const t = agora();
        for (const a of banco.todos(`SELECT id, email FROM assinaturas WHERE (estado IN (${lista(NASCENDO)}) AND conferido_em < CASE WHEN criado_em > ? THEN ? ELSE ? END) OR (estado IN ('ativa', 'atrasada') AND proxima < ? AND conferido_em < ?)
          OR (conferido_em < ? AND (estado IN ('ativa', 'atrasada', 'pausada') OR (estado = 'cancelada' AND comecou_em IS NOT NULL AND terminou_em > ?))) ORDER BY conferido_em LIMIT 30`, t - 12e5, t - 15e3, t - 3e5, t, t - 6e5, t - DIA, t - 40 * DIA)) {
          const x = await calado(() => conferir(a)); banco.faz('UPDATE assinaturas SET conferido_em = MAX(conferido_em, ?) WHERE id = ?', t, a.id);
          if (x && NASCENDO.includes(x.estado) && x.criado_em < t - (x.estado === 'confirmando' ? 10 : 1) * DIA) await calado(() => vezDe(a.email, () => cancelar(linha(a.id))));
        }
        for (const a of banco.todos("SELECT id, email FROM assinaturas WHERE estado = 'pausada' AND volta_em < ? LIMIT 30", t)) await calado(() => vezDe(a.email, async () => { const x = linha(a.id); if (x.estado === 'pausada' && x.volta_em < t) await voltar(x); }));
        // Vai voltar a cobrar: avisa três dias antes.
        for (const a of banco.todos("SELECT * FROM assinaturas WHERE estado IN ('ativa', 'pausada') AND dados LIKE '%cobraEm%'").map(ler)) if (a.dados.cobraEm < t) { const { cobraEm, ...d } = a.dados; guardar(a.id, d); } else if (a.dados.cobraEm < t + 3 * DIA) avisar(a.id, 'clubeVolta', `-${a.dados.cobraEm}`);
      } finally { rodando = false; }
    },
  };
  return api;
}
