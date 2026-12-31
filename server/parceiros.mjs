import crypto from 'node:crypto';
import { passoDe } from '../compartilhado/preparo.mjs';
import { campanhaDe, comCampanha } from './campanhas.mjs';
import { Aviso } from './erro.mjs';
import { andarPedido, emailLimpo, telefoneLimpo } from './pedidos.mjs';
import { mexerNoEstoque, montar, salvarProduto } from './produtos.mjs';
import { comoQuem } from './quem.mjs';

const PORVEZ = 25;
const impressao = (x) => crypto.createHash('sha1').update(JSON.stringify(x)).digest('hex');
/** A loja conversando com o ZapFlow e o PomboFlow de quem tem ela. Nenhum dos dois segura uma venda: tudo vai pela fila,
 *  e se um estiver desligado a fila espera. Cada envio leva o retrato de agora, então mandar duas vezes dá no mesmo. */
export function criarParceiros(banco, conexoes, tarefas, avisos, { lembretes, pagamentos, correcoes, envios, trocas, notas, buscar, agora = Date.now } = {}) {
  const zap = () => conexoes.ligadas('atender').find((c) => c.id === 'zapflow') ?? null; const pombo = () => conexoes.ligadas('aviso').find((c) => c.id === 'pomboflow') ?? null; const o = { buscar };
  /** O nome desta instalação lá fora: duas lojas no mesmo ZapFlow não se misturam. */
  const instalacao = () => { let x = banco.ler('instalacao'); if (!x) { x = `loja-${crypto.randomBytes(6).toString('hex')}`; banco.guardar('instalacao', x); } return x; };
  const pedido = (id) => banco.um('SELECT * FROM pedidos WHERE id = ?', id); const laDo = (id) => banco.um('SELECT * FROM zap_pedidos WHERE pedido_id = ?', id);
  /** Só vai o que é venda: pago, ou combinado de pagar ao receber. Teste e carrinho não viram cliente de ninguém. */
  const vale = (p) => Boolean(p && !p.teste && p.telefone && (p.pago_em || ['entrega', 'whatsapp'].includes(p.pagamento)));
  const naFila = (tipo, dados) => { const j = JSON.stringify(dados); if (!banco.um("SELECT 1 FROM tarefas WHERE tipo = ? AND estado = 'espera' AND vezes = 0 AND dados = ?", tipo, j)) tarefas.por(tipo, dados); };

  // ---- ZapFlow
  const etapaLa = (p) => { if (p.etapa !== 'novo') return { enviado: 'entrega', entregue: 'concluido', cancelado: 'cancelado' }[p.etapa]; const s = passoDe({ etapa: p.etapa, pago: Boolean(p.pago_em), pagamento: p.pagamento, separado: p.separado_em, embalado: p.embalado_em }, banco.loja().regras.preparo); return s === 'enviar' && p.separado_em ? 'entrega' : p.separado_em ? 'preparo' : 'recebido'; };
  /** Onde o pedido está. Do endereço, só a cidade por onde o pacote passou. */
  function entregaDe(p) {
    const iso = (t) => (t ? new Date(t).toISOString() : undefined); const quando = (x) => banco.um('SELECT quando FROM pedido_passos WHERE pedido_id = ? AND passo = ? ORDER BY id DESC LIMIT 1', p.id, x)?.quando; const r = envios.rastro(p); const u = r?.passos.at(-1);
    return { how: p.endereco ? 'envio' : 'retirada', carrier: p.endereco ? JSON.parse(p.entrega).nome : '', codes: String(p.rastreio || '').split(/,\s*/).filter(Boolean), due: p.chega ?? undefined, sent_at: p.endereco && ['enviado', 'entregue'].includes(p.etapa) ? iso(quando('enviado') ?? p.criado_em) : undefined, delivered_at: p.etapa === 'entregue' ? iso(quando('entregue') ?? p.criado_em) : undefined, phase: r?.fase, last: u?.id ? { text: u.texto, city: u.cidade, state: u.uf, at: iso(u.quando) } : undefined };
  }
  /** As trocas e devoluções do pedido. `line`: a posição do item, a mesma nos dois lados. */
  function trocasPara(p) {
    const site = banco.loja().avisos.site; const linhas = banco.todos('SELECT id FROM pedido_itens WHERE pedido_id = ? ORDER BY id', p.id).map((i) => i.id);
    return banco.todos('SELECT id FROM trocas WHERE pedido_id = ? ORDER BY id', p.id).map(({ id }) => { const t = trocas.ver(id); const itens = banco.todos('SELECT id, item_id FROM troca_itens WHERE troca_id = ?', id);
      return { id: String(id), state: t.estado, wants: t.quer, reason: t.motivo, text: t.texto, value_cents: t.valor + t.frete, refunded_cents: t.devolvido, credit: t.credito ? { code: t.credito.codigo, value_cents: t.credito.valor } : undefined, new_ref: t.novo ? String(t.novo.numero) : undefined, at: new Date(t.quando).toISOString(), url: site ? `${site}/painel/trocas/${id}` : '',
        items: t.itens.map((i) => ({ id: i.id, line: linhas.indexOf(itens.find((x) => x.id === i.id).item_id), name: `${i.nome}${i.opcao ? ` (${i.opcao})` : ''}`, quantity: i.quantidade, new_option: i.nova, back: i.voltou })) }; });
  }
  const fotoDe = (p) => impressao([entregaDe(p), trocasPara(p)]);
  function retrato(p) {
    const l = banco.loja(); const site = l.avisos.site;
    return { store: instalacao(), store_name: l.nome, number: `${l.regras.prefixo}${p.id}`, customer: { name: p.nome, phone: p.telefone, email: p.email }, notes: p.observacao, items: banco.todos('SELECT nome, opcao, quantidade, preco, variante_id FROM pedido_itens WHERE pedido_id = ? ORDER BY id', p.id).map((i) => ({ name: i.nome, option: i.opcao, quantity: i.quantidade, price_cents: i.preco, variant: i.variante_id ?? undefined })),
      command: banco.um('SELECT id FROM zap_ordens WHERE pedido_id = ?', p.id)?.id, pay: p.pago_em ? undefined : ['pix', 'cartao'].includes(p.pagamento) ? 'link' : 'entrega',
      total_cents: p.total, refunded_cents: Math.min(p.total, p.devolvido), paid: Boolean(p.pago_em), paid_at: p.pago_em ? new Date(p.pago_em).toISOString() : undefined, method: p.pagamento, stage: etapaLa(p), created_at: new Date(p.criado_em).toISOString(), url: site ? `${site}/painel/pedidos/${p.id}` : '', track_url: site ? `${site}/pedido/${p.codigo}` : '', delivery: entregaDe(p), exchanges: trocasPara(p), swap_of: p.troca_de ? String(p.troca_de) : undefined };
  }
  /** O que já está lá continua sendo contado, mesmo o que ainda espera o pagamento do link. */
  const conta = (p) => vale(p) || Boolean(p && laDo(p.id));
  async function mandarPedido(c, id) {
    const p = pedido(id); if (!conta(p)) return; const foto = fotoDe(p); const r = await c.pedido(c.segredos, id, retrato(p), o);
    if (!r?.ignored) banco.faz('INSERT INTO zap_pedidos (pedido_id, contato, la, etapa, quando, foto) VALUES (?,?,?,?,?,?) ON CONFLICT (pedido_id) DO UPDATE SET contato = excluded.contato, la = excluded.la, etapa = excluded.etapa, quando = excluded.quando, foto = excluded.foto', id, String(r?.contact_id ?? ''), String(r?.order_id ?? ''), String(r?.stage ?? ''), agora(), foto);
  }
  tarefas.ensinar('zap-pedido', async ({ id }) => { const c = zap(); if (c) await mandarPedido(c, id); });
  tarefas.ensinar('zap-aviso', async ({ id, ...d }) => { const c = zap(); const m = c && avisos.paraZap(id, d); if (m) await c.avisar(c.segredos, { store: instalacao(), ...m }, o); });

  const pagoAqui = (id) => Boolean(banco.um("SELECT 1 FROM pagamentos WHERE pedido_id = ? AND estado IN ('pago', 'contestado')", id));
  /** A equipe mexeu no ZapFlow: a loja se acerta. Dinheiro que entrou pela loja não volta sozinho: nesse caso só avisa no pedido. */
  const voltou = new Set();
  async function acertar(x) {
    const id = Number(x.ref); const p = pedido(id); if (!p) return; const era = laDo(id)?.etapa; const pre = banco.loja().regras.preparo; const anda = (a, d) => andarPedido(banco, id, a, d);
    banco.faz('UPDATE zap_pedidos SET etapa = ? WHERE pedido_id = ?', x.stage, id);
    // Cancelou lá e nada foi pago pela loja: cancela aqui também, e o produto volta para o estoque dos dois.
    if (x.stage === 'cancelado') { if (p.etapa !== 'cancelado' && !pagoAqui(id)) await pagamentos.cancelar(id); return; }
    // Reabriu lá. Só vale se eu já sabia que estava cancelado lá e a notícia se repetiu: um aviso atrasado não reabre pedido.
    if (p.etapa === 'cancelado') { if (voltou.delete(id)) { anda('reaberto'); naFila('zap-pedido', { id }); } else if (era === 'cancelado') { voltou.add(id); banco.faz("UPDATE zap_pedidos SET etapa = 'cancelado' WHERE pedido_id = ?", id); } return; }
    if (x.stage === 'entrega' && p.etapa === 'novo' && pre !== 'direto' && !(pre === 'completo' ? p.embalado_em : p.separado_em)) anda(pre === 'completo' ? 'embalado' : 'separado');
    // Sem o pagamento confirmado aqui, "concluído" lá não fecha a venda: quem recebeu o dinheiro confirma na loja.
    if (x.stage === 'concluido' && p.pago_em && ['novo', 'enviado'].includes(p.etapa)) { if (p.etapa === 'novo') anda('enviado'); anda('entregue'); }
  }
  /** O pacote andou sem o pedido mudar de etapa: conta lá também. Os entregues há pouco vão uma vez, para a data ficar certa. */
  function contarCaminho() {
    let vez = 0; for (const { id, foto } of banco.todos("SELECT p.id, z.foto FROM zap_pedidos z JOIN pedidos p ON p.id = z.pedido_id WHERE p.etapa = 'enviado' OR (p.etapa = 'entregue' AND z.foto = '' AND (p.criado_em > ? OR EXISTS (SELECT 1 FROM trocas t WHERE t.pedido_id = p.id))) ORDER BY p.id DESC LIMIT 300", agora() - 60 * 864e5)) if (foto !== fotoDe(pedido(id))) { naFila('zap-pedido', { id }); if ((vez += 1) >= PORVEZ) return; }
  }
  /** O que quem atende precisa ter na conversa: quem parou com a sacola cheia e o que a loja vende. Só vai o que mudou. */
  async function contar(c) {
    const l = banco.loja(); const site = l.avisos.site; if (!site) return; const quem = { store: instalacao(), store_name: l.nome };
    const paradas = new Map(lembretes.painel().lista.filter((s) => !s.pedido && !s.calado && s.telefone && s.itens.length && s.mexida < agora() - l.lembrar.horas * 36e5).map((s) => [s.id, { corpo: { ...quem, open: true, customer: { name: s.nome, phone: s.telefone, email: s.email }, items: s.itens.map((i) => ({ name: i.nome, quantity: Math.max(1, i.quantidade) })), total_cents: s.valor, updated_at: new Date(s.mexida).toISOString(), url: `${site}/sacola/${s.codigo}` } }]));
    const foram = new Map(banco.todos('SELECT sacola_id, foto FROM zap_sacolas').map((x) => [x.sacola_id, x.foto])); let vez = 0;
    // Voltou a mexer, comprou ou pediu para não ser lembrado: deixa de ser sacola parada lá também.
    for (const id of foram.keys()) if (!paradas.has(id) && (vez += 1) <= PORVEZ) { await c.sacola(c.segredos, id, { ...quem, open: false }, o); banco.faz('DELETE FROM zap_sacolas WHERE sacola_id = ?', id); }
    for (const [id, { corpo }] of paradas) { const foto = impressao(corpo); if (foram.get(id) === foto || (vez += 1) > PORVEZ) continue; try { await c.sacola(c.segredos, id, corpo, o); } catch (e) { if (!e.definitivo || [401, 403].includes(e.status)) throw e; } banco.faz('INSERT INTO zap_sacolas (sacola_id, foto) VALUES (?,?) ON CONFLICT (sacola_id) DO UPDATE SET foto = excluded.foto', id, foto); }
  }

  // ---- um catálogo só: o que a loja vende aparece no ZapFlow, e o que venderem lá sai daqui
  let relogio = 0; const instante = () => (relogio = Math.max(relogio + 1, agora()));
  const linhas = (ids) => montar(banco, ids ? ids.map((id) => banco.um('SELECT * FROM produtos WHERE id = ?', id)).filter(Boolean) : banco.todos('SELECT * FROM produtos ORDER BY id'), { painel: true });
  function paraZap(lista) {
    const l = banco.loja(); const site = l.avisos.site; const hoje = comCampanha(lista, campanhaDe(banco, agora())); const foto = (f) => (f && site ? (f.startsWith('exemplos/') ? `${site}/${f}` : `${site}/fotos/${f}`) : '');
    return lista.map((p, n) => {
      const promo = (cheio, v) => { const x = hoje[n].variantes.find((y) => y.id === v.id)?.preco ?? hoje[n].preco; return x < cheio ? x : null; };
      return { id: String(p.id), name: p.nome, description: p.descricao, category: p.categoria, price_cents: p.preco, cost_cents: p.custo, status: p.situacao, url: site && p.situacao === 'ativo' && !p.clubeAte ? `${site}/p/${p.slug}` : '', image: foto(p.fotos[0]?.arquivo), low: l.regras.estoqueBaixo,
        options: p.opcoes.map((x) => ({ name: x.nome, values: x.valores.map((v) => v.nome) })), variants: p.variantes.map((v) => ({ id: v.id, values: v.valores, price_cents: v.preco ?? p.preco, sale_cents: promo(v.preco ?? p.preco, v), sku: v.sku, stock: v.estoque, image: foto(p.fotos.find((f) => f.valor && v.valores.includes(f.valor))?.arquivo) })) };
    });
  }
  /** Só vai o que mudou desde a última vez, aos poucos. */
  async function levarCatalogo(c) {
    const l = banco.loja(); const todos = linhas(); const em = instante(); const feitas = banco.todos("SELECT id FROM zap_ordens WHERE tipo = 'estoque' ORDER BY n DESC LIMIT 200").map((x) => x.id);
    const foram = new Map(banco.todos('SELECT produto_id, foto FROM zap_produtos').map((x) => [x.produto_id, x.foto])); const mudou = paraZap(todos).map((p) => ({ p, foto: impressao(p) })).filter((x) => foram.get(Number(x.p.id)) !== x.foto); const vivos = new Set(todos.map((p) => p.id)); const sairam = [...foram.keys()].filter((id) => !vivos.has(id));
    for (let i = 0; i < Math.max(mudou.length, sairam.length ? 1 : 0); i += 100) {
      const vez = mudou.slice(i, i + 100); const vai = i ? [] : sairam; await c.produtos(c.segredos, { store: instalacao(), store_name: l.nome, url: l.avisos.site || '', at: em, done: feitas, products: vez.map((x) => x.p), gone: vai.map(String) }, o);
      banco.junto(() => { for (const x of vez) banco.faz('INSERT INTO zap_produtos (produto_id, foto) VALUES (?,?) ON CONFLICT (produto_id) DO UPDATE SET foto = excluded.foto', Number(x.p.id), x.foto); for (const id of vai) banco.faz('DELETE FROM zap_produtos WHERE produto_id = ?', id); });
    }
  }

  const comProdutos = (ids) => ({ em: instante(), produtos: paraZap(linhas([...new Set(ids)])) });
  const limpo = (f) => { try { return f(); } catch { return ''; } };
  const FAZEM = {
    venda(d) {
      const c = d.cliente ?? {}; const l = banco.loja(); const site = l.avisos.site; const leva = ['entrega', 'envio'].includes(d.entrega); const dia = /^\d{4}-\d{2}-\d{2}$/.test(d.dia ?? '') ? `Combinado para ${d.dia.split('-').reverse().join('/')}.` : '';
      const p = correcoes.vender({ nome: c.nome, telefone: limpo(() => telefoneLimpo(c.telefone)), email: limpo(() => (c.email ? emailLimpo(c.email) : '')), leva, solto: d.entrega === 'entrega', endereco: d.endereco, frete: d.frete, desconto: d.desconto, observacao: [dia, d.observacao].filter(Boolean).join(' ').slice(0, 500), itens: d.itens, pagamento: { recebido: 'recebido', link: 'link' }[d.pagamento] ?? 'entrega' }, pagamentos.opcoes(l), { fora: true });
      banco.faz("INSERT INTO zap_pedidos (pedido_id, contato, la, etapa, quando) VALUES (?, '', '', 'recebido', ?) ON CONFLICT DO NOTHING", p.numero, agora());
      return { pedido: p.numero, ref: String(p.numero), numero: `${l.regras.prefixo}${p.numero}`, link: site ? `${site}/painel/pedidos/${p.numero}` : '', acompanhar: site ? `${site}/pedido/${p.codigo}` : '', ...comProdutos(p.itens.map((i) => i.produto).filter(Boolean)) };
    },
    /** Chegou compra, quebrou, foi usado ou reservado lá. */
    estoque(d) {
      const v = banco.um('SELECT estoque, produto_id FROM variantes WHERE id = ?', d.variante); if (!v) throw new Aviso('Essa opção não existe mais na loja.', 404);
      if (v.estoque !== null) { if (v.estoque + d.quantidade < 0) throw new Aviso(`A loja só tem ${v.estoque}: vendeu no site antes.`, 409); mexerNoEstoque(banco, [d]); }
      return comProdutos([v.produto_id]);
    },
    produto(d) {
      const id = d.id ? Number(d.id) : null; const p = id ? linhas([id])[0] : null; if (id && !p) throw new Aviso('Esse produto não existe mais na loja.', 404); const era = p?.variantes ?? [];
      const n = { ...(p ?? { fotos: [], vitrine: false }), ...Object.fromEntries(['nome', 'descricao', 'categoria', 'preco', 'custo', 'situacao'].filter((k) => d[k] !== undefined).map((k) => [k, d[k]])) }; if (n.precoDe && n.precoDe <= n.preco) n.precoDe = null; if (p && n.categoria !== p.categoria) n.sub = '';
      let vs = era.map((v) => ({ ...v, estoqueVisto: v.estoque }));
      if (d.opcoes) {
        const cor = (nome, valor) => p?.opcoes.find((x) => x.nome === nome)?.valores.find((x) => x.nome === valor)?.cor; n.opcoes = d.opcoes.map((x) => ({ nome: x.nome, valores: x.valores.map((v) => ({ nome: v, cor: cor(x.nome, v) })) }));
        const de = (l, valores) => l.find((x) => JSON.stringify(x.valores) === JSON.stringify(valores)); const todas = d.opcoes.reduce((l, x) => l.flatMap((c) => x.valores.map((v) => [...c, v])), [[]]);
        // Tirou todas as opções: vira um item só, com a soma. Combinação que não veio fica como está, ou nasce sem estoque.
        vs = todas.map((valores) => { const a = de(era, valores); const c = de(d.combinacoes ?? [], valores); if (!valores.length && !a && !c && era.length) return { valores, estoque: era.some((v) => v.estoque === null) ? null : era.reduce((s, v) => s + v.estoque, 0), sku: '', preco: null }; return { valores, preco: c ? c.preco : a?.preco ?? null, sku: c ? c.sku : a?.sku ?? '', estoque: c && 'estoque' in c ? c.estoque : a ? a.estoque : 0, estoqueVisto: c && 'estoque' in c ? c.visto ?? undefined : a?.estoque }; });
      }
      // Preço igual ao do produto continua acompanhando ele.
      for (const x of d.variantes ?? []) { const v = vs.find((y) => y.id === x.id); if (!v) throw new Aviso('Essa opção não existe mais na loja.', 404); if (x.preco !== undefined) v.preco = x.preco === n.preco ? null : x.preco; if (x.sku !== undefined) v.sku = x.sku; if (x.soma) { if (v.estoque === null || v.estoque + x.soma < 0) throw new Aviso('A loja não tem tudo isso no estoque.', 409); v.estoque += x.soma; } }
      return comProdutos([salvarProduto(banco, id, { ...n, variantes: vs }).id]);
    },
  };
  /** Faz uma ordem do ZapFlow uma vez só. Se a resposta se perdeu no caminho, repete a resposta, não a venda. */
  function executar({ id, type, data }) {
    const ja = banco.um('SELECT resposta FROM zap_ordens WHERE id = ?', id); if (ja) return JSON.parse(ja.resposta);
    const guardar = (r, n = null) => { const leve = { ...r, ...(r.result ? { result: { ...r.result, produtos: undefined } } : {}) }; banco.faz('INSERT INTO zap_ordens (id, tipo, pedido_id, resposta, quando) VALUES (?,?,?,?,?)', id, type, n, JSON.stringify(leve), agora()); return r; };
    try { return banco.junto(() => { const f = FAZEM[type]; if (!f) throw new Aviso('A loja não conhece esse pedido. Atualize a loja.'); const { pedido: n, ...result } = comoQuem('ZapFlow', () => f(data)); return guardar({ done: true, result }, n); }); } catch (e) { if (!(e instanceof Aviso)) throw e; return guardar({ done: false, error: e.message }); }
  }
  const ordem = (id) => { const x = banco.um('SELECT resposta FROM zap_ordens WHERE id = ?', id); return x && JSON.parse(x.resposta); };
  const daQui = (n) => { const p = pedido(Number(n)); if (!p) throw new Aviso('Esse pedido não existe mais na loja.', 404); return p; };
  /** O que dá para devolver ou trocar neste pedido. Só olha, então não fica guardado. */
  function verTroca(d) {
    const p = daQui(d.pedido); if (p.etapa === 'novo') throw new Aviso('Este pedido ainda não saiu. Cancele em vez de devolver.', 409); const a = trocas.abrir(p); let resta = null; try { const x = pagamentos.resta(trocas.raiz(p).id); resta = x.valor; } catch (e) { if (!(e instanceof Aviso)) throw e; }
    return { ...a, itens: a.itens.map((i) => ({ ...i, nome: `${i.nome}${i.opcao ? ` (${i.opcao})` : ''}`, opcoes: i.opcoes.map((x) => ({ id: x.id, nome: x.nome, restam: x.restam })) })), resta };
  }
  /** Mexe em dinheiro e pode esperar o banco: anota a troca antes de seguir. Se a luz cair no meio, continua a mesma troca, sem abrir outra. */
  const DEMORAM = {
    async troca(d, id, anotar) {
      let n = ordem(id)?.indo;
      if (!n) banco.junto(() => {
        const p = daQui(d.pedido); n = trocas.pedir(p, { motivo: d.motivo, texto: d.texto, itens: d.itens, quer: d.quer, devolverPara: d.devolverPara }, { dono: true });
        const t = trocas.ver(n); if (Number.isInteger(d.visto) && t.valor + t.frete !== d.visto) throw new Aviso('O valor desta devolução mudou. Abra de novo e confira.', 409); anotar(n);
      });
      if (trocas.ver(n).estado === 'pedida') try {
        if (d.como === 'esperar') await trocas.aprovar(n, { como: 'fora', recado: d.recado || 'Combine a volta com a loja.' });
        else { const deLa = banco.todos('SELECT id, item_id FROM troca_itens WHERE troca_id = ?', n); await trocas.aprovar(n, { como: 'nada', porFora: d.porFora === true, estoque: Object.fromEntries(deLa.map((x) => [x.id, d.itens.find((i) => i.id === x.item_id)?.volta ?? 0])) }); }
      } catch (e) { if (e instanceof Aviso && trocas.ver(n).estado === 'pedida') await trocas.desistir(n); throw e; }
      return n;
    },
    async 'troca-chegou'(d) { const n = Number(d.troca); const e = trocas.ver(n).estado; if (['aprovada', 'voltando'].includes(e)) trocas.chegou(n); if (e !== 'feita') await trocas.terminar(n, { estoque: d.estoque ?? {}, porFora: d.porFora === true }); return n; },
    async 'troca-desistir'(d) { const n = Number(d.troca); if (trocas.ver(n).estado !== 'desistiu') await trocas.desistir(n); return n; },
  };
  async function executarDevagar({ id, type, data }) {
    const ja = ordem(id); if (ja && !ja.indo) return ja; const guardar = (r) => banco.faz('INSERT INTO zap_ordens (id, tipo, pedido_id, resposta, quando) VALUES (?,?,NULL,?,?) ON CONFLICT (id) DO UPDATE SET resposta = excluded.resposta', id, type, JSON.stringify(r), agora());
    try {
      const n = await comoQuem('ZapFlow', () => DEMORAM[type](data, id, (x) => guardar({ indo: x }))); if (trocas.ver(n).estado === 'feita') notas.devolver(n, true);
      const p = banco.um('SELECT p.* FROM trocas t JOIN pedidos p ON p.id = t.pedido_id WHERE t.id = ?', n); const mexeu = banco.todos('SELECT DISTINCT i.produto_id AS x FROM troca_itens t JOIN pedido_itens i ON i.id = t.item_id WHERE t.troca_id = ? AND i.produto_id IS NOT NULL', n).map((i) => i.x);
      const r = { done: true, result: { troca: String(n), ref: String(p.id) } }; guardar(r); return { ...r, result: { ...r.result, retrato: retrato(p), ...comProdutos(mexeu) } };
    } catch (e) { if (!(e instanceof Aviso)) throw e; const r = { done: false, error: e.message }; guardar(r); return r; }
  }
  const atenderOrdem = (x) => {
    if (x.type === 'troca-ver') try { return { done: true, result: verTroca(x.data) }; } catch (e) { if (!(e instanceof Aviso)) throw e; return { done: false, error: e.message }; }
    return Object.hasOwn(DEMORAM, x.type) ? executarDevagar(x) : executar(x);
  };
  let parou = false;
  async function atenderUmaVez(espera = 0) {
    const c = zap(); if (!c || !banco.loja()) return null; const l = await c.ordens(c.segredos, { loja: instalacao(), espera }, o);
    for (const x of l) { const r = await atenderOrdem(x); await c.responder(c.segredos, x.id, { store: instalacao(), ...r }, o); } return l.length;
  }
  let ouvindo = false;
  async function ouvir() {
    const c = zap(); if (!c || ouvindo) return; ouvindo = true;
    try {
      const loja = banco.loja(); await levarCatalogo(c); await contar(c); contarCaminho(); const l = await c.mudados(c.segredos, { loja: instalacao(), nome: loja.nome, site: loja.avisos.site }, o);
      // Cancelou lá e voltou atrás: o aviso sai do pedido.
      banco.faz("UPDATE zap_pedidos SET etapa = '' WHERE etapa = 'cancelado' AND pedido_id IN (SELECT id FROM pedidos WHERE etapa <> 'cancelado') AND pedido_id NOT IN (SELECT value FROM json_each(?))", JSON.stringify(l.map((x) => Number(x.ref))));
      for (const x of l) try { await comoQuem('ZapFlow', () => acertar(x)); } catch (e) { if (!(e instanceof Aviso)) throw e; }
    } catch (e) { if (!('definitivo' in e)) throw e; } finally { ouvindo = false; }
  }

  // ---- PomboFlow
  const MINHAS = ['loja', 'cliente', 'comprou de novo', 'novidades', 'clube'];
  function pessoa(email) {
    const l = banco.todos('SELECT nome, telefone, total, devolvido FROM pedidos WHERE email = ? AND teste = 0 AND pago_em IS NOT NULL AND etapa <> ? ORDER BY id DESC', email, 'cancelado'); const c = banco.um('SELECT nome, telefone FROM compradores WHERE email = ?', email); const quer = Boolean(banco.um('SELECT 1 FROM inscritos WHERE email = ? AND email NOT IN (SELECT email FROM silencio)', email)); // pediu para parar vale mais que um e-mail escrito no rodapé, que qualquer um escreve
    if (!l.length && !quer) return null; const socio = banco.um("SELECT 1 FROM assinaturas WHERE email = ? AND teste = 0 AND estado = 'ativa'", email);
    return { nome: l[0]?.nome || c?.nome || '', telefone: l[0]?.telefone || c?.telefone || '', gastou: l.reduce((s, p) => s + Math.max(0, p.total - p.devolvido), 0), quer, calado: Boolean(banco.um('SELECT 1 FROM silencio WHERE email = ?', email)), tags: ['loja', l.length && 'cliente', l.length > 1 && 'comprou de novo', quer && 'novidades', socio && 'clube'].filter(Boolean) };
  }
  async function mandarContato(c, email, { quis = false } = {}) {
    const x = pessoa(email); if (!x && !banco.um('SELECT 1 FROM pombo_contatos WHERE email = ?', email)) return; const s = c.segredos; let la = await c.achar(s, email, o); if (!x && !la) return;
    if (!la) la = await c.criar(s, { name: x.nome || undefined, email, phone: x.telefone || undefined, tags: x.tags, value_cents: x.gastou }, o);
    else {
      // Pediu para sair lá: sai daqui também. Só volta se a própria pessoa, dentro da conta dela, marcar que quer.
      if (la.unsubscribed && !quis && x?.quer) { banco.junto(() => { banco.faz('DELETE FROM inscritos WHERE email = ?', email); banco.faz('INSERT INTO silencio (email, quando) VALUES (?,?) ON CONFLICT DO NOTHING', email, agora()); }); x.quer = false; x.tags = x.tags.filter((t) => t !== 'novidades'); }
      const era = la.tags.includes('loja'); const tags = [...new Set([...la.tags.filter((t) => !MINHAS.includes(t)), ...(x?.tags ?? ['loja'])])];
      // O que a pessoa escreveu lá fica: a loja só completa o que está vazio e cuida das etiquetas dela.
      la = await c.mudar(s, la.id, { tags, ...(x && !la.phone && x.telefone ? { phone: x.telefone } : {}), ...(x && (era || !la.value_cents) ? { value_cents: x.gastou } : {}), ...(quis && x?.quer ? { unsubscribed: false } : {}) }, o);
    }
    if (x?.calado && !x.quer && !la.unsubscribed) await c.mudar(s, la.id, { unsubscribed: true }, o);
    banco.faz('INSERT INTO pombo_contatos (email, la, quando) VALUES (?,?,?) ON CONFLICT (email) DO UPDATE SET la = excluded.la, quando = excluded.quando', email, String(la.id), agora());
  }
  tarefas.ensinar('pombo-contato', async ({ email, quis }) => { const c = pombo(); if (c) await mandarContato(c, email, { quis }); });
  const contato = (email, d = {}) => { if (email && pombo()) naFila('pombo-contato', { email, ...d }); };

  // ---- quem já existia antes de conectar
  const PENDENTES = {
    zapflow: { liga: zap, faltam: (depois, n) => banco.todos("SELECT p.id AS k FROM pedidos p WHERE p.id > ? AND p.teste = 0 AND p.telefone <> '' AND p.etapa <> 'cancelado' AND (p.pago_em IS NOT NULL OR p.pagamento IN ('entrega', 'whatsapp')) AND NOT EXISTS (SELECT 1 FROM zap_pedidos z WHERE z.pedido_id = p.id) ORDER BY p.id LIMIT ?", depois || 0, n), manda: mandarPedido },
    pomboflow: { liga: pombo, faltam: (depois, n) => banco.todos("SELECT DISTINCT e.email AS k FROM (SELECT email FROM pedidos WHERE teste = 0 AND pago_em IS NOT NULL AND etapa <> 'cancelado' UNION SELECT email FROM inscritos) e WHERE e.email > ? AND NOT EXISTS (SELECT 1 FROM pombo_contatos c WHERE c.email = e.email) ORDER BY e.email LIMIT ?", depois || '', n), manda: mandarContato },
  };
  const qual = (id) => PENDENTES[id] ?? (() => { throw new Aviso('Essa conexão não recebe clientes.', 404); })();
  /** Um punhado por vez, com respiro: o sistema do outro lado continua leve para quem está usando. Quem um dado ruim barrar fica para trás e o resto segue. */
  tarefas.ensinar('levar', async ({ para, depois }) => {
    const x = qual(para); const c = x.liga(); if (!c) return; const l = x.faltam(depois, PORVEZ);
    for (const { k } of l) try { await x.manda(c, k); } catch (e) { if (!e.definitivo || [401, 403].includes(e.status)) throw e; console.error(`Levar ${k} para ${c.nome}: ${e.message}`); }
    if (l.length === PORVEZ) tarefas.por('levar', { para, depois: l.at(-1).k }, { em: 8000 });
  });

  const trocou = banco.aoTrocar;
  banco.aoTrocar = (id, estado) => { trocou?.(id, estado); const n = banco.um('SELECT pedido_id FROM trocas WHERE id = ?', id)?.pedido_id; if (n && zap() && conta(pedido(n))) naFila('zap-pedido', { id: n }); };
  const antes = banco.aoPassar;
  banco.aoPassar = (id, x) => { antes?.(id, x); if (!banco.loja()) return; const p = pedido(id); if (zap() && conta(p)) naFila('zap-pedido', { id }); if (['pago', 'devolvido', 'cancelado', 'reaberto'].includes(x) && p.pago_em && !p.teste) contato(p.email); };
  return {
    ouvir, contato, atenderUmaVez, parar() { parou = true; },
    /** Enquanto a loja está ligada, uma pergunta fica aberta no ZapFlow. */
    async atender() { while (!parou) { let r = null; try { r = await atenderUmaVez(25); } catch (e) { if (!('definitivo' in e)) console.error(`Ordens do ZapFlow: ${e.message}`); } if (r === null && !parou) await new Promise((ok) => setTimeout(ok, 3000).unref()); } }, comZap: () => Boolean(zap()),
    levar(id) { const x = qual(id); if (!x.liga()) throw new Aviso('Ligue a conexão primeiro.', 409); if (!banco.um("SELECT 1 FROM tarefas WHERE tipo = 'levar' AND estado IN ('espera', 'fazendo') AND dados LIKE ?", `%"${id}"%`)) tarefas.por('levar', { para: id }); return this.quantos(id); },
    quantos(id) { const x = qual(id); return { la: banco.um(`SELECT COUNT(*) AS n FROM ${id === 'zapflow' ? 'zap_pedidos' : 'pombo_contatos'}`).n, faltam: x.liga() ? x.faltam(null, 100000).length : 0, indo: Boolean(banco.um("SELECT 1 FROM tarefas WHERE tipo = 'levar' AND estado IN ('espera', 'fazendo') AND dados LIKE ?", `%"${id}"%`)) }; },
    /** Desconectou: se um dia ligar outro, começa do zero. */
    esquecer(id) { if (id === 'zapflow') { banco.faz('DELETE FROM zap_pedidos'); banco.faz('DELETE FROM zap_sacolas'); banco.faz('DELETE FROM zap_produtos'); } if (id === 'pomboflow') banco.faz('DELETE FROM pombo_contatos'); },
    /** Para onde vai o botão de falar com o cliente. ZapFlow fora do ar não deixa ninguém sem resposta: abre o WhatsApp comum. */
    async conversar(telefone, texto) {
      const c = zap(); const fora = `https://wa.me/55${telefone}?text=${encodeURIComponent(texto)}`; if (!c) return fora;
      const p = banco.um("SELECT nome, email FROM pedidos WHERE telefone = ? ORDER BY id DESC LIMIT 1", telefone) ?? banco.um('SELECT nome, email FROM compradores WHERE telefone = ? LIMIT 1', telefone);
      try { return c.conversa(c.segredos, await c.quem(c.segredos, { store: instalacao(), customer: { name: p?.nome ?? '', phone: telefone, email: p?.email ?? '' } }, o), texto); } catch (e) { console.error(`Conversar pelo ZapFlow: ${e.message}`); return fora; }
    },
    /** O que o pedido mostra sobre o ZapFlow. */
    doPedido(id) { const c = zap(); const x = c && laDo(id); return x ? { conversa: c.conversa(c.segredos, x.contato), cancelou: x.etapa === 'cancelado' && pedido(id)?.etapa !== 'cancelado' } : null; },
  };
}
