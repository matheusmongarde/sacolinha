import { soNaPrimeira } from './cupons.mjs';
import crypto from 'node:crypto';
import { contaDo, semJurosAte } from '../compartilhado/conta.mjs';
import demonstracao from './conexoes/demonstracao.mjs';
import { centavos, Aviso } from './erro.mjs';
import { andarPedido, horasDe, mexerEstoque, passo } from './pedidos.mjs';
import { dadoEmTroca, temTroca } from './trocas.mjs';
import { jaDeuCredito, recolherVales } from './vales.mjs';

const RECUSAS = 8; // cartões recusados num pedido só, antes de parar de tentar
const CARTOES = /^(deb)?(visa|master|amex|elo|hipercard|diners|cabal|jcb|discover|maestro|aura)$/; // só cartão: por aqui o serviço também aceitaria pix e boleto, que vencem depois do pedido
const HORA = 36e5; const MEIOS = ['pix', 'cartao'];

/** O dinheiro da loja. A regra é uma só: quem diz que foi pago é o serviço de pagamento, consultado por nós.
 *  Aviso que chega de fora só serve para a gente ir olhar antes. */
export function criarPagamentos(banco, conexoes, tarefas, { buscar, agora = Date.now } = {}) {
  const linha = (id) => { const p = banco.um('SELECT * FROM pagamentos WHERE id = ?', id); return p && { ...p, dados: JSON.parse(p.dados) }; };
  const doPedido = (id) => banco.todos('SELECT id FROM pagamentos WHERE pedido_id = ? ORDER BY id', id).map((x) => linha(x.id));
  const pedido = (id) => banco.um('SELECT * FROM pedidos WHERE id = ?', id);
  const servico = (id) => (id === demonstracao.id ? { ...demonstracao, segredos: {} } : conexoes.pegar(id));
  // Quantas vezes cada bandeira e banco aceitou de verdade. Vale 30 dias, porque o serviço pode mudar a regra.
  const tetos = (id) => Object.fromEntries(Object.entries(banco.ler('parcelas-teto')?.[id] ?? {}).filter(([, x]) => x.t > agora() - 30 * 24 * HORA).map(([k, x]) => [k, x.n]));
  const comTetos = (c) => (c?.publico ? { ...c, publico: (s) => ({ ...c.publico(s), tetos: tetos(c.id) }) } : c);
  /** Só guarda recusa de parcela longa: uma recusa em 2 ou 3 vezes é daquele cartão, e não pode encurtar a lista dos outros. */
  const aprender = (id, cartao, n) => { if (n < 6 || !cartao) return; const l = banco.ler('parcelas-teto') ?? {}; const k = `${cartao.bandeira}|${cartao.emissor ?? ''}`; const meus = Object.entries(l[id] ?? {}).filter(([x]) => x !== k).slice(-199); banco.guardar('parcelas-teto', { ...l, [id]: { ...Object.fromEntries(meus), [k]: { n, t: agora() } } }); };
  const guardar = (id, dados) => banco.faz('UPDATE pagamentos SET dados = ? WHERE id = ?', JSON.stringify(dados), id);
  // Uma coisa por vez em cada pedido: dois cliques, ou o relógio e o cliente juntos, não cobram nem devolvem dobrado.
  const filas = new Map();
  const vezDe = (id, f) => { const p = (filas.get(id) ?? Promise.resolve()).catch(() => {}).then(f); filas.set(id, p); p.catch(() => {}).finally(() => { if (filas.get(id) === p) filas.delete(id); }); return p; };

  /** Quem cobra cada meio. Conexão em modo de teste, e a demonstração, só para o dono. */
  function opcoes(loja, dono = false) {
    dono ||= Boolean(banco.teste);
    const l = conexoes.ligadas('pagamento').filter((c) => dono || !c.teste);
    return Object.fromEntries(MEIOS.map((m) => { const quem = l.filter((c) => c.meios[m]); return [m, comTetos(quem.find((c) => c.id === loja.pagamento.quem?.[m]) ?? quem[0]) ?? (dono ? servico(demonstracao.id) : null)]; }));
  }

  const devolvidoDe = (pid) => banco.um('SELECT COALESCE(SUM(devolvido), 0) + (SELECT devolvido_fora FROM pedidos WHERE id = ?) AS n FROM pagamentos WHERE pedido_id = ?', pid, pid).n;
  const restaDevolver = (p) => p.valor - Math.max(p.devolvido, banco.um("SELECT COALESCE(SUM(valor), 0) AS n FROM devolucoes WHERE pagamento_id = ? AND estado IN ('pedida', 'feita', 'fora')", p.id).n);
  function pedirDevolucao(p, valor, motivo) {
    const id = Number(banco.faz('INSERT INTO devolucoes (pagamento_id, valor, motivo, chave, criada_em) VALUES (?,?,?,?,?)', p.id, valor, motivo, crypto.randomUUID(), agora()).lastInsertRowid);
    tarefas.por('devolver', { id }, { unica: `devolver-${id}` }); return id;
  }

  /** Grava o que o serviço respondeu e anda com o pedido, tudo junto. */
  function aplicar(id, r) {
    return banco.junto(() => {
      const p = linha(id); const antes = p.estado;
      const cobrado = p.dados.base ?? p.valor;
      if (r.referencia !== p.referencia || (r.valor !== null && r.valor !== cobrado)) throw Object.assign(new Error(`A resposta do pagamento ${id} não bate com o pedido.`), { definitivo: true });
      const { cartao, ...dados } = p.dados; // o código do cartão só serve uma vez: respondeu, sai do banco
      if (r.copia) dados.copia = r.copia; if (r.url) dados.url = r.url; if (r.pagou) dados.pagou = r.pagou;
      // Cobrança com valor ajustado: devolvido e taxa voltam para a conta da loja, que é o preço que o cliente viu.
      if (dados.base !== undefined || dados.troco) { r = { ...r, devolvido: r.devolvido === cobrado ? p.valor : Math.min(p.valor, Math.max(0, Math.round((r.devolvido * (dados.pagou ?? p.valor)) / cobrado) - (dados.troco ?? 0))) }; if (dados.base !== undefined && r.taxa != null) r.taxa = r.sobrou != null ? Math.max(0, p.valor - r.sobrou) : r.taxa + p.valor - cobrado; }
      banco.faz('UPDATE pagamentos SET externo = ?, intencao = ?, estado = ?, devolvido = ?, recado = ?, dados = ?, teste = ?, taxa = COALESCE(?, taxa), conferido_em = ? WHERE id = ?', r.externo, r.intencao ?? p.intencao, r.estado, r.devolvido, r.recado || '', JSON.stringify(dados), r.teste || p.teste ? 1 : 0, r.taxa ?? null, agora(), id);
      let q = pedido(p.pedido_id); if ((r.teste || (p.teste && p.conexao !== demonstracao.id)) && !q.teste) banco.faz('UPDATE pedidos SET teste = 1 WHERE id = ?', q.id);
      if (r.estado === 'pago' && antes !== 'pago' && antes !== 'contestado') {
        const resta = r.valor === null ? p.valor : p.valor - r.devolvido;
        if (q.pago_em) { if (resta > 0) { pedirDevolucao(p, resta, 'Pago duas vezes'); passo(banco, q.id, 'pago-dobrado'); } } else {
          let cabe = true;
          if (q.etapa === 'cancelado') { try { mexerEstoque(banco, q.id, -1); } catch { cabe = false; } }
          banco.faz('UPDATE pedidos SET pago_em = ?, pagamento = ? WHERE id = ?', agora(), p.meio, q.id); passo(banco, q.id, 'pago', agora());
          if (q.etapa === 'cancelado' && cabe) { banco.faz("UPDATE pedidos SET etapa = 'novo' WHERE id = ?", q.id); passo(banco, q.id, 'reaberto'); }
          // Pagou depois do prazo e o produto já foi para outra pessoa: o dinheiro volta sozinho.
          if (!cabe && resta > 0) { pedirDevolucao(p, resta, 'Pago depois do prazo, sem estoque'); passo(banco, q.id, 'pago-tarde'); }
        }
      }
      if (r.estado === 'contestado' && antes !== 'contestado') passo(banco, q.id, 'contestado');
      const total = devolvidoDe(q.id); q = pedido(q.id); if (total !== q.devolvido) banco.faz('UPDATE pedidos SET devolvido = ? WHERE id = ?', total, q.id);
      return linha(id);
    });
  }
  /** Cobrança feita com a chave de teste, numa loja que já usa a chave de verdade: o serviço não acha mais, e dinheiro nunca houve. */
  const sobrouDoTeste = (p, c) => Boolean(p.teste) && p.conexao !== demonstracao.id && !c.teste;
  async function olhar(id) {
    const p = linha(id); if (!p) return null; const c = servico(p.conexao); if (!c) return p;
    if (sobrouDoTeste(p, c) && ['aberto', 'abrindo'].includes(p.estado)) { const { cartao, ...dados } = p.dados; banco.faz("UPDATE pagamentos SET estado = 'cancelado', dados = ?, conferido_em = ? WHERE id = ?", JSON.stringify(dados), agora(), id); return linha(id); }
    if (p.estado === 'abrindo') return cobrar(p, c);
    if (!p.externo) return p;
    return acertar(c, aplicar(id, await c.consultar(c.segredos, p, { buscar })));
  }
  /** Se a resposta se perder no caminho, a linha fica "abrindo" e a próxima tentativa usa a mesma chave: o serviço devolve a cobrança que já fez. */
  async function cobrar(p, c) {
    const q = pedido(p.pedido_id); let r;
    const nome = banco.loja()?.nome || 'Loja';
    try { p = await valorCerto(p, c); r = await c.cobrar(c.segredos, { teste: Boolean(p.teste), meio: p.meio, valor: p.valor, base: p.dados.base, referencia: p.referencia, chave: p.chave, vence: p.vence_em, criado: p.criado_em, descricao: `Pedido ${q.id}, ${nome}`, cliente: { nome: q.nome, email: q.email, documento: q.documento }, aviso: p.dados.aviso, volta: p.dados.volta, cartao: p.dados.cartao }, { buscar }); } catch (e) {
      if (e.definitivo) { const { cartao, ...dados } = p.dados; if (e.teto) aprender(p.conexao, cartao, e.teto); banco.faz("UPDATE pagamentos SET estado = 'recusado', recado = ?, dados = ?, conferido_em = ? WHERE id = ?", e.recado ?? 'Não deu para cobrar assim. Tente de novo ou pague de outro jeito.', JSON.stringify(dados), agora(), p.id); console.error(`Pagamento ${p.id}: ${e.message}`, e.corpo?.message ?? e.corpo?.error?.message ?? ''); }
      throw e;
    }
    return acertar(c, aplicar(p.id, r));
  }
  // À vista, há conta em que o serviço cobra uma taxa a mais de quem compra. A loja devolve a diferença na hora e, da próxima vez, já cobra o valor que fecha no preço.
  const contaDe = (c) => String(c.segredos.publica ?? '').slice(-16); const aMais = (c) => banco.ler('a-mais')?.[contaDe(c)] ?? 1;
  async function acertar(c, p) {
    const d = p.dados; if (p.estado !== 'pago' || p.meio !== 'cartao' || d.parcelas !== 1 || !d.pagou || d.troco || p.devolvido) return p; const cobrado = d.base ?? p.valor; const sobra = d.pagou - p.valor; const guarda = (x) => banco.guardar('a-mais', { ...banco.ler('a-mais'), [contaDe(c)]: x });
    if (Math.abs(sobra) > 2) guarda(d.pagou / cobrado); if (sobra <= 2) return p;
    guardar(p.id, { ...d, troco: sobra });
    try { await c.devolver(c.segredos, p, { valor: Math.round((sobra * cobrado) / d.pagou), chave: `${p.chave}-troco` }, { buscar }); } catch (e) { guardar(p.id, d); console.error(`Pagamento ${p.id}: não devolvi a diferença do cartão. ${e.message}`); }
    return linha(p.id);
  }
  /** Quanto pedir ao serviço para o cliente pagar exatamente o preço da loja. */
  async function valorCerto(p, c) {
    const x = p.dados.cartao; if (!x || p.dados.base !== undefined || p.meio !== 'cartao') return p; let base = null;
    if (x.semJuros && c.semJuros) base = await c.semJuros(c.segredos, p.valor, x, { buscar }); else if (x.parcelas === 1 && c.semJuros && aMais(c) !== 1) base = Math.round(p.valor / aMais(c));
    if (base === null || base === p.valor) return p; guardar(p.id, { ...p.dados, base }); return linha(p.id);
  }
  async function encerrar(p) { // tira do ar uma cobrança que ninguém pagou
    let x = await olhar(p.id); if (x.estado !== 'aberto') return x; const c = servico(x.conexao);
    if (!c) { banco.faz("UPDATE pagamentos SET estado = 'cancelado' WHERE id = ?", x.id); return linha(x.id); }
    let erro = null; try { const r = await c.cancelar(c.segredos, x, { buscar }); if (x.conexao === demonstracao.id) guardar(x.id, { ...x.dados, ...r }); } catch (e) { erro = e; }
    x = await olhar(x.id); if (x.estado === 'aberto') throw erro ?? new Aviso('O pagamento ainda está em andamento. Tente de novo daqui a pouco.', 409); return x;
  }
  const emAnalise = (p) => p.meio === 'cartao' && servico(p.conexao)?.meios.cartao === 'formulario';
  const abertas = (pid) => doPedido(pid).filter((p) => ['aberto', 'abrindo'].includes(p.estado));

  /** Cliente escolheu como pagar, ou mudou de ideia. */
  const abrir = (q0, meio, { dono = false, base = '', cartao = null } = {}) => vezDe(q0.id, async () => {
    if (!MEIOS.includes(meio)) throw new Aviso('Escolha como quer pagar.'); const loja = banco.loja(); let q = pedido(q0.id);
    if (q.pago_em) throw new Aviso('Este pedido já está pago.', 409); if (q.etapa !== 'novo') throw new Aviso('Este pedido não pode mais ser pago.', 409);
    const c = opcoes(loja, dono)[meio]; if (!c) throw new Aviso('A loja não está recebendo desse jeito agora. Escolha outro.', 409);
    if (!q.documento) throw new Aviso('Falta o CPF para pagar assim.', 409);
    const como = c.meios[meio]; if (como === 'formulario' && !cartao) throw new Aviso('Preencha os dados do cartão.');
    if (cartao) { const n = cartao.parcelas; if (!/^[\w-]{16,120}$/.test(cartao.token) || !Number.isInteger(n) || n < 1 || n > 36 || !CARTOES.test(cartao.bandeira) || !/^\w{0,20}$/.test(cartao.emissor ?? '')) throw new Aviso('Confira os dados do cartão.'); }
    if (como === 'formulario' && banco.um("SELECT COUNT(*) AS n FROM pagamentos WHERE pedido_id = ? AND meio = 'cartao' AND estado = 'recusado'", q.id).n >= RECUSAS) throw new Aviso('Foram muitas tentativas com cartão neste pedido. Pague no Pix ou fale com a loja.', 409);
    for (const p of abertas(q.id)) {
      if (p.meio === meio && p.conexao === c.id && como !== 'formulario' && p.estado === 'aberto' && (!p.vence_em || p.vence_em > agora() + 6e4)) return p;
      const x = await encerrar(p); if (x.estado === 'pago') return x;
    }
    const id = banco.junto(() => {
      q = pedido(q.id); if (q.pago_em || q.etapa !== 'novo') throw new Aviso('Este pedido mudou. Atualize a página.', 409); soNaPrimeira(banco, q);
      const semPix = q.desconto - q.desconto_pix; const { pix, total } = contaDo({ subtotal: q.subtotal - semPix, entrega: { preco: q.frete, gratisAcima: null }, pagamento: meio, descontoPix: loja.regras.descontoPix, credito: q.credito });
      // A tela prometeu sem juros e a regra mudou nesse meio tempo: avisa, em vez de cobrar diferente.
      if (cartao) { const pode = cartao.parcelas > 1 && cartao.parcelas <= semJurosAte(total, loja.regras) && Boolean(c.semJuros); if (cartao.semJuros && !pode) throw new Aviso('O parcelamento mudou agora. Confira as parcelas e pague de novo.', 409); cartao = { ...cartao, semJuros: pode }; }
      // Quem paga no Pix precisa de pelo menos meia hora, mesmo escolhendo no fim do prazo.
      // Mas o prazo só estica até uma hora além do combinado: senão dava para segurar o estoque para sempre sem pagar.
      const desde = banco.um("SELECT MAX(quando) AS n FROM pedido_passos WHERE pedido_id = ? AND passo IN ('novo', 'reaberto')", q.id).n ?? q.criado_em; const fim = Math.max(q.vence_em ?? agora() + 35 * 6e4, desde + (horasDe(loja, banco.um('SELECT SUM(quantidade) AS n FROM pedido_itens WHERE pedido_id = ?', q.id).n) + 1) * HORA);
      const vence = Math.min(fim, Math.max(q.vence_em ?? 0, agora() + 35 * 6e4)); if (vence < agora() + 30 * 6e4) throw new Aviso('O prazo para pagar este pedido acabou. Faça o pedido de novo.', 409);
      banco.faz('UPDATE pedidos SET pagamento = ?, desconto = ?, desconto_pix = ?, total = ?, vence_em = ? WHERE id = ?', meio, semPix + pix, pix, total, vence, q.id);
      const n = Number(banco.faz('INSERT INTO pagamentos (pedido_id, conexao, meio, valor, chave, referencia, dados, teste, vence_em, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?)', q.id, c.id, meio, total, crypto.randomUUID(), '',
        JSON.stringify({ volta: `${base}/pedido/${q.codigo}`, ...(/^https:\/\//.test(base) && !/localhost|127\.0\.0\.1/.test(base) ? { aviso: `${base}/api/aviso/${c.id}` } : {}), ...(cartao ? { cartao, parcelas: cartao.parcelas } : {}) }), c.teste || (c.id === demonstracao.id && !banco.teste) ? 1 : 0, vence, agora()).lastInsertRowid);
      if (c.teste) banco.faz('UPDATE pedidos SET teste = 1 WHERE id = ?', q.id); // recusado também é teste
      banco.faz('UPDATE pagamentos SET referencia = ? WHERE id = ?', `${q.codigo}-${n}`, n); return n;
    });
    try { return await cobrar(linha(id), c); } catch (e) { if (linha(id).estado === 'abrindo') return linha(id); throw 'definitivo' in e ? new Aviso(linha(id).recado || e.message, 409) : e; }
  });
  /** Devolver R$ 100 é a pessoa receber R$ 100: na conta do serviço o valor pode ser outro. null devolve tudo que resta. */
  const noServico = (p, v) => (v === p.valor ? null : p.dados.base === undefined && !p.dados.troco ? v : v === p.valor - p.devolvido ? null : Math.round((v * (p.dados.base ?? p.valor)) / (p.dados.pagou ?? p.valor)));
  const conferir = (p) => vezDe(p.pedido_id, () => olhar(p.id));

  async function vencer(q) {
    await vezDe(q.id, async () => {
      // Cartão em análise: a pessoa já fez a parte dela e o banco leva até dois dias úteis. Espera, em vez de cancelar a compra.
      for (const p of abertas(q.id)) { if (p.criado_em > agora() - 4 * 24 * HORA && (await olhar(p.id)).estado === 'aberto' && emAnalise(linha(p.id))) return; }
      for (const p of abertas(q.id)) { const x = await encerrar(p); if (x.estado === 'pago') return; }
      const n = pedido(q.id); if (n.etapa === 'novo' && !n.pago_em) andarPedido(banco, q.id, 'cancelado');
    });
  }
  const chamando = new Set(); // já tem uma conferência deste pagamento na fila: a campainha repetida não põe outra
  const calado = async (f) => { try { await f(); } catch (e) { if (!('definitivo' in e) && !(e instanceof Aviso)) console.error(e); } };
  let rodando = false;
  /** O relógio: olha o que está aberto, cancela o que venceu e revê uma vez por dia o que já foi pago (contestação do cartão aparece semanas depois). */
  async function vigiar() {
    if (rodando) return; rodando = true;
    try {
      const t = agora();
      for (const p of banco.todos(`SELECT id, pedido_id FROM pagamentos WHERE (estado IN ('aberto', 'abrindo') AND COALESCE(conferido_em, 0) < CASE WHEN criado_em > ? THEN ? ELSE ? END)
        OR (estado = 'pago' AND devolvido < valor AND conferido_em < ? AND criado_em > ?) OR (estado = 'pago' AND taxa IS NULL AND conferido_em < ? AND criado_em > ?) ORDER BY conferido_em LIMIT 30`, t - HORA / 3, t - 15e3, t - 18e4, t - 864e5, t - 120 * 864e5, t - 6e5, t - 2 * HORA)) {
        await calado(() => conferir(p)); banco.faz('UPDATE pagamentos SET conferido_em = MAX(COALESCE(conferido_em, 0), ?) WHERE id = ?', t, p.id);
      }
      for (const q of banco.todos("SELECT id FROM pedidos WHERE pago_em IS NULL AND etapa = 'novo' AND vence_em < ? LIMIT 30", t)) await calado(() => vencer(q));
    } finally { rodando = false; }
  }

  tarefas.ensinar('devolver', async ({ id }) => {
    const d0 = banco.um('SELECT d.*, p.pedido_id FROM devolucoes d JOIN pagamentos p ON p.id = d.pagamento_id WHERE d.id = ?', id);
    await vezDe(d0.pedido_id, async () => {
      const d = banco.um('SELECT * FROM devolucoes WHERE id = ?', id); if (d.estado === 'feita') return; const p = linha(d.pagamento_id); const c = servico(p.conexao);
      if (d.estado === 'falhou') { if (restaDevolver(p) < d.valor) throw Object.assign(new Error('Esse dinheiro já foi devolvido.'), { definitivo: true }); banco.faz("UPDATE devolucoes SET estado = 'pedida' WHERE id = ?", id); }
      try {
        if (!c) throw Object.assign(new Error('Conecte de novo o serviço de pagamento para devolver.'), { definitivo: true });
        const r = sobrouDoTeste(p, c) ? null : await c.devolver(c.segredos, p, { valor: noServico(p, d.valor), chave: d.chave }, { buscar }); if (p.conexao === demonstracao.id) guardar(p.id, { ...p.dados, ...r });
      } catch (e) {
        // Recusado de vez: nada voltou. A próxima tentativa é um pedido novo, com chave nova.
        if (e.definitivo) banco.faz("UPDATE devolucoes SET estado = 'falhou', chave = ?, erro = ? WHERE id = ?", crypto.randomUUID(), e.message, id); throw e;
      }
      banco.junto(() => { banco.faz("UPDATE devolucoes SET estado = 'feita', erro = '', terminou = ? WHERE id = ?", agora(), id); passo(banco, p.pedido_id, 'devolvido'); });
      await calado(() => olhar(p.id));
    });
  });

  const pagoDe = (pid) => doPedido(pid).find((p) => p.estado === 'pago' && restaDevolver(p) > 0);
  const existe = (numero) => { const q = pedido(numero); if (!q) throw new Aviso('Esse pedido não existe.', 404); return q; };
  return {
    opcoes, abrir, vigiar, conferir,
    /** O pedido na tela de quem compra: se faz mais de 3 s que ninguém olha, olha agora. */
    async fresco(q) { for (const p of q ? abertas(q.id) : []) if ((p.conferido_em ?? 0) < agora() - 3000) await calado(() => conferir(p)); },
    campainha(conexao, ids) { for (const id of new Set(ids.filter((x) => typeof x === 'string' || typeof x === 'number').map(String))) for (const p of banco.todos('SELECT id, pedido_id FROM pagamentos WHERE conexao = ? AND (externo = ? OR intencao = ?)', conexao, id, id)) { if (chamando.has(p.id)) continue; chamando.add(p.id); calado(() => conferir(p)).finally(() => chamando.delete(p.id)); } },
    async simular(codigo, resultado) {
      const q = banco.um('SELECT * FROM pedidos WHERE codigo = ?', codigo); const p = q && abertas(q.id).find((x) => x.conexao === demonstracao.id); if (!p) throw new Aviso('Não tem pagamento de demonstração aberto.', 409);
      guardar(p.id, { ...p.dados, simulado: resultado === 'recusado' ? 'recusado' : 'pago' }); await conferir(p);
    },
    /** Quanto deste pedido ainda pode voltar em dinheiro. `fora`: foi pago sem passar por um serviço, e quem devolve é o dono. */
    resta(numero) {
      const q = existe(numero); const p = pagoDe(q.id); const deu = jaDeuCredito(banco, q.id); if (p) return { valor: Math.max(0, restaDevolver(p) - deu), fora: false }; const l = doPedido(q.id); if (l.some((x) => x.estado === 'contestado')) throw new Aviso('O cliente contestou este pagamento no banco. Quem decide a devolução é o banco.', 409);
      return l.some((x) => x.estado === 'pago') || !q.pago_em ? { valor: 0, fora: false } : { valor: Math.max(0, q.total - q.devolvido_fora - deu), fora: true };
    },
    /** `junto`: o que mais precisa ser gravado com a devolução, ou nada é. */
    async devolver(numero, valor, { motivo = 'Pedido da loja', junto = null } = {}) {
      // Devolver direto no pedido não pode pagar de novo o que uma troca já resolveu ou vai resolver.
      const naTroca = (q) => { if (junto) return 0; if (temTroca(banco, q.id)) throw new Aviso('Tem uma troca aberta neste pedido. Resolva por ela.', 409); return Math.max(0, dadoEmTroca(banco, q.id) - q.credito); };
      const q = existe(numero); await vezDe(q.id, async () => banco.junto(() => {
        const p = pagoDe(q.id); if (!p) throw new Aviso('Não tem dinheiro deste pedido para devolver por aqui.', 409); const resta = Math.max(0, restaDevolver(p) - naTroca(q) - jaDeuCredito(banco, q.id)); if (!resta) throw new Aviso('O dinheiro deste pedido já voltou para o cliente.', 409); const v = centavos(valor ?? resta, 'Valor', { min: 1 });
        if (v > resta) throw new Aviso('É mais do que ainda dá para devolver.', 409); pedirDevolucao(p, v, motivo); junto?.();
      }));
      await tarefas.rodar();
    },
    /** A devolução que o serviço recusou: tenta outra vez agora e diz na hora se passou. */
    async deNovo(id) {
      const d = banco.um('SELECT estado FROM devolucoes WHERE id = ?', id); if (!d) throw new Aviso('Essa devolução não existe.', 404); if (d.estado !== 'falhou') throw new Aviso('Essa devolução não está parada.', 409);
      const t = banco.um("SELECT id FROM tarefas WHERE tipo = 'devolver' AND estado = 'falhou' AND json_extract(dados, '$.id') = ? ORDER BY id DESC LIMIT 1", id); if (!t || !tarefas.deNovo(t.id)) tarefas.por('devolver', { id }, { unica: `devolver-${id}-${crypto.randomUUID()}` }); await tarefas.rodar();
      const x = banco.um('SELECT estado, erro FROM devolucoes WHERE id = ?', id); if (x.estado === 'falhou') throw new Aviso(x.erro || 'O serviço de pagamento recusou de novo.', 409); return { feita: x.estado === 'feita' };
    },
    /** O dono devolveu com a mão dele (Pix, dinheiro): sai da fila e ninguém paga duas vezes. */
    async porFora(id) {
      const x = banco.um('SELECT p.pedido_id FROM devolucoes d JOIN pagamentos p ON p.id = d.pagamento_id WHERE d.id = ?', id); if (!x) throw new Aviso('Essa devolução não existe.', 404);
      await vezDe(x.pedido_id, async () => banco.junto(() => {
        const d = banco.um('SELECT * FROM devolucoes WHERE id = ?', id); if (d.estado !== 'falhou') throw new Aviso('Essa devolução não está parada.', 409); if (restaDevolver(linha(d.pagamento_id)) < d.valor) throw new Aviso('Esse dinheiro já foi devolvido.', 409);
        banco.faz("UPDATE devolucoes SET estado = 'fora', erro = '', terminou = ? WHERE id = ?", agora(), id); banco.faz('UPDATE pedidos SET devolvido_fora = devolvido_fora + ?, devolvido = devolvido + ? WHERE id = ?', d.valor, d.valor, x.pedido_id); passo(banco, x.pedido_id, 'devolvido'); banco.faz("UPDATE tarefas SET estado = 'feita', erro = '' WHERE tipo = 'devolver' AND estado = 'falhou' AND json_extract(dados, '$.id') = ?", id);
      }));
    },
    /** Cancelar pago devolve o dinheiro; cancelar sem pagar tira a cobrança do ar antes, para ninguém pagar um pedido que não existe mais. */
    async cancelar(numero, { cliente = false } = {}) {
      // Enquanto o cancelamento esperava a vez, a loja pode ter despachado: quem compra só cancela o que ainda está aqui.
      const q = existe(numero); const aqui = () => { if (cliente && pedido(q.id).etapa !== 'novo') throw new Aviso('Este pedido já saiu. Quando chegar, você pode devolver por aqui.', 409); };
      await vezDe(q.id, async () => {
        aqui();
        for (const p of abertas(q.id)) { const x = await encerrar(p); if (x.estado === 'pago') throw new Aviso('O cliente acabou de pagar este pedido. Confira antes de cancelar.', 409); }
        // O crédito que a pessoa ganhou por um produto que faltou volta junto: o que ela não gastou some, e o que gastou sai do dinheiro.
        banco.junto(() => { aqui(); andarPedido(banco, q.id, 'cancelado', {}, () => { const gasto = recolherVales(banco, q.id, 'falta'); const p = pagoDe(q.id); const volta = p ? Math.max(0, restaDevolver(p) - gasto) : 0; if (volta) pedirDevolucao(p, volta, 'Pedido cancelado'); }); });
      });
      await tarefas.rodar();
    },
  };
}
/** O que a página do pedido precisa saber da cobrança. */
export function cobrancaDe(banco, pid) {
  const p = banco.um('SELECT * FROM pagamentos WHERE pedido_id = ? ORDER BY id DESC LIMIT 1', pid); if (!p) return null; const d = JSON.parse(p.dados); const aberto = p.estado === 'aberto';
  return { meio: p.meio, conexao: p.conexao, estado: p.estado, recado: p.recado, vence: p.vence_em, copia: aberto ? d.copia ?? null : null, url: aberto ? d.url ?? null : null };
}
