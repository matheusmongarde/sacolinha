import crypto from 'node:crypto';
import { comBonus, daLoja, diasDe, MOTIVOS, valorDaTroca } from '../compartilhado/troca.mjs';
import { diaDe } from './analises.mjs';
import { Aviso, texto } from './erro.mjs';
import { fotoVale } from './fotos.mjs';
import { demonstracao } from './fretes.mjs';
import { andarPedido, passo } from './pedidos.mjs';
import { criarVale, recolherVales, valeBonito } from './vales.mjs';

const VALEM = "t.estado NOT IN ('recusada', 'desistiu')"; const VIVAS = ['pedida', 'aprovada', 'voltando', 'chegou'];
const fora = async (f) => { try { return await f(); } catch (e) { throw 'definitivo' in e ? new Aviso(e.message, 502) : e; } };
const itensDe = (banco, id) => banco.todos('SELECT x.*, i.nome, i.opcao AS era, i.foto, i.fundo, i.preco, i.produto_id, i.variante_id AS antiga, i.tirou_estoque, i.custo, i.ncm, i.origem FROM troca_itens x JOIN pedido_itens i ON i.id = x.item_id WHERE x.troca_id = ? ORDER BY x.id', id);

function ver(banco, t, painel) {
  const vale = t.vale_id && banco.um('SELECT codigo, valor FROM vales WHERE id = ?', t.vale_id); const novo = t.novo_id && banco.um('SELECT id, codigo FROM pedidos WHERE id = ?', t.novo_id);
  return {
    id: t.id, estado: t.estado, motivo: t.motivo, texto: t.texto, fotos: JSON.parse(t.fotos), quer: t.quer, valor: t.valor, frete: t.frete, bonus: t.bonus, como: t.como, recado: t.recado, codigo: t.codigo, transporte: t.como === 'etiqueta' ? (t.conexao === 'demonstracao' ? 'Demonstração' : 'Correios') : '', resposta: t.resposta, devolvido: t.devolvido,
    credito: vale ? { codigo: valeBonito(vale.codigo), valor: vale.valor } : null, novo: novo ? { numero: novo.id, codigo: novo.codigo } : null, quando: t.criada_em,
    itens: itensDe(banco, t.id).map((i) => ({ id: i.id, nome: i.nome, opcao: i.era, foto: i.foto, fundo: i.fundo, preco: i.preco, quantidade: i.quantidade, nova: t.quer === 'troca' ? i.opcao : '', voltou: i.voltou })), passos: banco.todos('SELECT passo, quando FROM troca_passos WHERE troca_id = ? ORDER BY id', t.id),
    ...(painel ? { devolverPara: t.devolver_para, etiqueta: t.etiqueta, preco: t.preco, erro: t.erro, demo: t.conexao === 'demonstracao' } : {}),
  };
}
export const trocasDe = (banco, pedido, painel) => banco.todos('SELECT * FROM trocas WHERE pedido_id = ? ORDER BY id DESC', pedido).map((t) => ver(banco, t, painel));

/** Uma troca em andamento, ou já resolvida, no pedido. */
export const temTroca = (banco, pedido, resolvida = false) => Boolean(banco.um(`SELECT 1 FROM trocas WHERE pedido_id = ? AND estado IN (${[...VIVAS, ...(resolvida ? ['feita'] : [])].map((e) => `'${e}'`).join(',')})`, pedido));
/** Quanto do que a pessoa pagou já voltou para ela como crédito ou como produto. O que veio numa troca e voltou em dinheiro sai desta conta. */
export function dadoEmTroca(banco, pedido) {
  const doNovo = (id) => banco.todos("SELECT devolvido, novo_id FROM trocas WHERE pedido_id = ? AND estado = 'feita'", id).reduce((s, t) => s + t.devolvido + (t.novo_id ? doNovo(t.novo_id) : 0), 0);
  return banco.todos("SELECT valor, frete, devolvido, novo_id FROM trocas WHERE pedido_id = ? AND estado = 'feita'", pedido).reduce((s, t) => s + t.valor + t.frete - t.devolvido - (t.novo_id ? doNovo(t.novo_id) : 0), 0);
}

/** Troca e devolução. O cliente pede, a loja aprova, o produto volta, a loja confere e a pessoa recebe o que escolheu: outro, dinheiro ou crédito. */
export function criarTrocas(banco, conexoes, fretes, pagamentos, tarefas, { buscar, agora = Date.now } = {}) {
  const uma = (id) => { const t = banco.um('SELECT * FROM trocas WHERE id = ?', id); if (!t) throw new Aviso('Essa troca não existe.', 404); return t; };
  const pedido = (id) => banco.um('SELECT * FROM pedidos WHERE id = ?', id); const muda = (id, d) => { const k = Object.keys(d); banco.faz(`UPDATE trocas SET ${k.map((x) => `${x} = ?`).join(', ')} WHERE id = ?`, ...Object.values(d), id); };
  const anda = (id, estado, d = {}) => { muda(id, { estado, ...d }); banco.faz('INSERT INTO troca_passos (troca_id, passo, quando) VALUES (?,?,?)', id, estado, agora()); banco.aoTrocar?.(id, estado); };
  const exige = (t, ...estados) => { if (!estados.includes(t.estado)) throw new Aviso('Esta troca já mudou. Atualize a página.', 409); };
  /** O frete só volta quando volta tudo. Desistiram de uma parte, ou a loja recusou: a outra devolução deixa de levar o frete. */
  const acertarFrete = (pid) => {
    const abertas = banco.todos(`SELECT * FROM trocas t WHERE t.pedido_id = ? AND t.frete > 0 AND t.estado IN (${VIVAS.map((x) => `'${x}'`).join(',')})`, pid); if (!abertas.length) return; const q = pedido(pid);
    if (banco.todos('SELECT id, preco FROM pedido_itens WHERE pedido_id = ?', pid).reduce((s, i) => s + i.preco * jaPedidas(i.id), 0) >= q.subtotal) return;
    for (const t of abertas) muda(t.id, { frete: 0, bonus: t.quer === 'credito' ? comBonus(t.valor, bonusDe(raiz(q))) - t.valor : 0 });
  };
  const ocupadas = new Set(); const travar = async (id, f) => { if (ocupadas.has(id)) throw new Aviso('Já estou cuidando desta troca. Espere um instante.', 409); ocupadas.add(id); try { return await f(); } finally { ocupadas.delete(id); } };
  const jaPedidas = (item) => banco.um(`SELECT COALESCE(SUM(x.quantidade), 0) AS n FROM troca_itens x JOIN trocas t ON t.id = x.troca_id WHERE x.item_id = ? AND ${VALEM}`, item).n;
  const entregueEm = (q) => (q.etapa === 'entregue' ? banco.um("SELECT quando FROM pedido_passos WHERE pedido_id = ? AND passo = 'entregue' ORDER BY id DESC LIMIT 1", q.id)?.quando ?? q.criado_em : null);
  const noPrazo = (desde, dias) => desde === null || diaDe(agora()) <= diaDe(desde + dias * 864e5);
  /** O pagamento de verdade é do primeiro pedido: o que saiu numa troca não foi pago de novo. */
  const raiz = (q) => { let r = q; for (let i = 0; r.troca_de && i < 50; i += 1) r = pedido(r.troca_de); return r; };
  /** O que ainda pode voltar para a pessoa, somando dinheiro e crédito. Conta também o que o dono já devolveu direto no pedido. */
  const cabe = (r) => { let x; try { x = pagamentos.resta(r.id).valor; } catch (e) { if (e instanceof Aviso) return Infinity; throw e; } return Math.max(0, x + r.credito - dadoEmTroca(banco, r.id)); };
  const preco = (v) => v.preco ?? banco.um('SELECT preco FROM produtos WHERE id = ?', v.produto_id)?.preco;
  /** Pelo que dá para trocar: outra opção do mesmo produto, com o mesmo preço de hoje. */
  function opcoes(i) {
    const l = banco.todos('SELECT v.* FROM variantes v JOIN produtos p ON p.id = v.produto_id WHERE v.produto_id = ? ORDER BY v.ordem', i.produto_id); const era = l.find((v) => v.id === i.variante_id); const base = era ? preco(era) : i.preco;
    return l.filter((v) => preco(v) === base).map((v) => { const valores = JSON.parse(v.valores); const f = banco.todos('SELECT arquivo, valor FROM fotos WHERE produto_id = ? ORDER BY ordem', v.produto_id); return { id: v.id, nome: valores.join(', '), restam: v.estoque === null ? null : Math.min(v.estoque, Math.max(20, i.quantidade ?? 0)), mesma: v.id === i.variante_id, foto: (f.find((x) => x.valor && valores.includes(x.valor)) ?? f[0])?.arquivo ?? null }; });
  }
  const regras = () => banco.loja().trocas;
  /** O bônus é só sobre o que a pessoa pagou em dinheiro: em cima de crédito, cada troca faria o crédito crescer sozinho. */
  const bonusDe = (r) => (r.credito > 0 ? Math.floor((regras().bonus * r.total) / (r.total + r.credito)) : regras().bonus);

  /** O que a página de troca precisa saber. */
  function abrir(q) {
    if (!q.pago_em) throw new Aviso('Este pedido ainda não foi pago.', 409); if (!['enviado', 'entregue'].includes(q.etapa)) throw new Aviso(q.etapa === 'cancelado' ? 'Este pedido foi cancelado.' : 'Seu pedido ainda não saiu. Dá para cancelar na página dele.', 409);
    const l = regras(); const desde = entregueEm(q); const crus = banco.todos('SELECT * FROM pedido_itens WHERE pedido_id = ? ORDER BY id', q.id);
    const itens = crus.map((i) => ({ id: i.id, nome: i.nome, opcao: i.opcao, foto: i.foto, fundo: i.fundo, preco: i.preco, quantidade: i.quantidade, restam: i.quantidade - i.faltou - jaPedidas(i.id), opcoes: opcoes(i) }));
    const r = raiz(q); return {
      itens, subtotal: q.subtotal, desconto: q.desconto, frete: q.frete, antes: crus.reduce((s, i) => s + i.preco * jaPedidas(i.id), 0), bonus: bonusDe(r), chegou: desde, porFora: !banco.um('SELECT 1 FROM pagamentos WHERE pedido_id = ?', r.id) && r.total > 0,
      motivos: MOTIVOS.map((m) => ({ ...m, dias: diasDe(m.id, l), vale: noPrazo(desde, diasDe(m.id, l)) })), arrependeu: noPrazo(desde, 7),
      // Se um item já foi trocado por outro, a pessoa ficou com alguma coisa: o frete da compra não volta mais.
      freteVolta: !banco.um(`SELECT 1 FROM trocas t WHERE t.pedido_id = ? AND t.quer = 'troca' AND ${VALEM}`, q.id),
    };
  }

  function pedir(q0, d, { dono = false } = {}) {
    const l = regras(); const motivo = MOTIVOS.find((m) => m.id === d.motivo); if (!motivo) throw new Aviso('Diga o que aconteceu.'); if (!['dinheiro', 'credito', 'troca'].includes(d.quer)) throw new Aviso('Escolha o que você quer.');
    const relato = texto(d.texto, 1000, 'O que aconteceu', daLoja(motivo.id)); const fotos = (Array.isArray(d.fotos) ? d.fotos : []).slice(0, 6); if (!fotos.every((f) => fotoVale(f))) throw new Aviso('Uma das fotos não chegou. Mande de novo.'); if (motivo.foto && !fotos.length && !dono) throw new Aviso('Mande uma foto para a loja ver.');
    if (!Array.isArray(d.itens) || !d.itens.length || d.itens.length > 60) throw new Aviso('Escolha o que vai voltar.');
    const id = banco.junto(() => {
      const q = pedido(q0.id); const a = abrir(q); if (cabe(raiz(q)) <= 0) throw new Aviso('O dinheiro deste pedido já foi devolvido.', 409); if (!dono && !a.motivos.find((m) => m.id === motivo.id).vale) throw new Aviso(`O prazo para isso era de ${diasDe(motivo.id, l)} dias depois da entrega. Fale com a loja.`, 409);
      const vistos = new Set(); let volta = 0;
      const itens = d.itens.map((x) => {
        const i = a.itens.find((y) => y.id === x?.id); if (!i || vistos.has(i.id) || !Number.isInteger(x.quantidade) || x.quantidade < 1) throw new Aviso('Tem um item estranho no pedido de troca.'); vistos.add(i.id); if (x.quantidade > i.restam) throw new Aviso(`Você já pediu a troca de ${i.nome}.`, 409); volta += i.preco * x.quantidade;
        const v = d.quer === 'troca' ? i.opcoes.find((o) => o.id === x.variante) : null; if (d.quer === 'troca' && !v) throw new Aviso(`Escolha pelo que trocar: ${i.nome}.`); if (v && v.restam !== null && v.restam < x.quantidade) throw new Aviso(`${i.nome} ${v.nome} acabou. Escolha outra opção.`, 409); return { ...x, v };
      });
      // Voltou tudo dentro dos 7 dias, ou a culpa foi da loja: o frete que a pessoa pagou volta junto.
      const tudo = a.antes + volta === q.subtotal && a.freteVolta && d.quer !== 'troca' && !banco.um(`SELECT 1 FROM trocas t WHERE t.pedido_id = ? AND t.frete > 0 AND ${VALEM}`, q.id); // o frete volta uma vez só
      const v = valorDaTroca({ subtotal: q.subtotal, desconto: q.desconto, frete: q.frete, antes: a.antes, agora: volta, comFrete: tudo && (a.arrependeu || daLoja(motivo.id)) });
      // A pessoa está com o produto na mão: o pedido chegou, mesmo que ninguém tenha marcado.
      if (q.etapa === 'enviado') { banco.faz("UPDATE pedidos SET etapa = 'entregue' WHERE id = ?", q.id); banco.faz("INSERT INTO pedido_passos (pedido_id, passo, quando) VALUES (?, 'entregue', ?)", q.id, agora()); }
      const n = Number(banco.faz('INSERT INTO trocas (pedido_id, estado, motivo, texto, fotos, quer, valor, frete, bonus, devolver_para, criada_em) VALUES (?,?,?,?,?,?,?,?,?,?,?)', q.id, 'pedida', motivo.id, relato, JSON.stringify(fotos), d.quer, v.itens, v.frete, d.quer === 'credito' ? comBonus(v.total, a.bonus) - v.total : 0, d.quer === 'dinheiro' && a.porFora ? texto(d.devolverPara, 200, 'Sua chave Pix') : '', agora()).lastInsertRowid);
      for (const x of itens) banco.faz('INSERT INTO troca_itens (troca_id, item_id, quantidade, variante_id, opcao) VALUES (?,?,?,?,?)', n, x.id, x.quantidade, x.v?.id ?? null, x.v?.nome ?? '');
      anda(n, 'pedida'); return n;
    });
    if (l.sozinha && !motivo.foto) tarefas.por('aprovar-troca', { id }, { unica: `aprovar-troca-${id}` });
    return id;
  }

  /** Separa no estoque o que vai no lugar. Chamar duas vezes não separa em dobro. */
  function reservar(id) {
    const t = uma(id); if (t.quer !== 'troca') return;
    for (const i of itensDe(banco, id).filter((x) => !x.reservou)) {
      const v = banco.um('SELECT estoque FROM variantes WHERE id = ?', i.variante_id); if (!v || (v.estoque !== null && v.estoque < i.quantidade)) throw new Aviso(`${i.nome}${i.opcao ? ` (${i.opcao})` : ''} acabou. O cliente pode mudar para dinheiro ou crédito na página do pedido.`, 409);
      if (v.estoque !== null) { banco.faz('UPDATE variantes SET estoque = estoque - ? WHERE id = ?', i.quantidade, i.variante_id); banco.faz('UPDATE troca_itens SET reservou = 1 WHERE id = ?', i.id); }
    }
  }
  const soltar = (id) => { for (const i of itensDe(banco, id).filter((x) => x.reservou)) { banco.faz('UPDATE variantes SET estoque = estoque + ? WHERE id = ? AND estoque IS NOT NULL', i.quantidade, i.variante_id); banco.faz('UPDATE troca_itens SET reservou = 0 WHERE id = ?', i.id); } };

  // ---- a etiqueta de volta
  const transporte = (t) => { const c = conexoes.pegar(t.conexao); if (!c) throw new Aviso('A transportadora desta etiqueta foi desconectada. Conecte de novo.', 409); return c; };
  async function cotar(t) {
    const q = pedido(t.pedido_id); if (!q.endereco) return { q, c: null, lista: [], motivo: 'O cliente buscou este pedido na loja.' }; const real = conexoes.ligadas('frete').find((x) => x.volta); const c = (q.teste || (banco.teste && !real)) && (!real || JSON.parse(q.entrega).servico?.conexao !== real.id) ? { ...demonstracao, segredos: null } : real; // pedido de teste nunca gasta a carteira de verdade
    if (!c) return { q, c: null, lista: [], motivo: 'Conecte o Melhor Envio para mandar a etiqueta de volta por aqui.' };
    const o = banco.loja().frete.origem; const cep = o.cep || (c.id === 'demonstracao' ? '01001000' : ''); if (!cep) return { q, c: null, lista: [], motivo: 'Diga de onde você envia em Configurações, Entrega.' };
    const itens = fretes.pesar(itensDe(banco, t.id).map((i) => ({ id: i.id, produto: i.produto_id, quantidade: i.quantidade, preco: i.preco }))); const l = await fora(() => c.cotar(c.segredos, { de: JSON.parse(q.endereco).cep, para: cep, itens }, { buscar })); const lista = l.filter((x) => (!c.volta || c.volta.includes(x.id)) && x.pacotes.length === 1); return { q, c, lista, motivo: lista.length ? '' : 'Os Correios não fazem essa volta numa caixa só. Combine com o cliente.' };
  }
  async function comprar(id, { servico, visto }) {
    let t = uma(id); if (t.etiqueta === 'pronta') return;
    if (t.externo && t.etiqueta) { // parou no meio: ela chegou a ser paga?
      const c = transporte(t); const s = (await fora(() => c.situacao(c.segredos, [t.externo], { buscar })))[t.externo]; if (s?.pago && !s.cancelado) muda(id, { etiqueta: 'paga' }); else muda(id, { etiqueta: '', externo: null }); t = uma(id);
    }
    if (!t.etiqueta) {
      const { q, c, lista, motivo } = await cotar(t); const x = lista.find((y) => y.id === String(servico)); if (!x) throw new Aviso(motivo || 'Essa entrega não faz a volta. Escolha outra.', 409); if (!Number.isInteger(visto) || x.preco > visto) throw new Aviso('O preço da etiqueta mudou. Confira e aprove de novo.', 409, { mudou: true });
      if (c.id === 'demonstracao') { muda(id, { conexao: c.id, servico: x.id, externo: `DEMO${id}`, etiqueta: 'pronta', preco: x.preco, codigo: `DEMO-${String(id).padStart(6, '0')}`, erro: '' }); return; }
      const l = banco.loja(); const o = l.frete.origem; const doc = l.contato.documento.toUpperCase().replace(/[^0-9A-Z]/g, ''); const falta = [[doc, 'CPF ou CNPJ'], [l.contato.whatsapp, 'WhatsApp']].filter(([v]) => !v).map(([, k]) => k); if (falta.length) throw new Aviso(`Falta para a etiqueta: ${falta.join(', ')}. Preencha em Dados da loja.`, 409); if (!q.documento) throw new Aviso('Os Correios pedem o CPF do cliente, e este pedido está sem.', 409);
      const itens = itensDe(banco, id); const r = await fora(() => c.reservarVolta(c.segredos, { servico: x.id, de: { nome: q.nome, telefone: q.telefone, email: q.email, documento: q.documento, ...JSON.parse(q.endereco) }, para: { nome: l.contato.responsavel || l.nome, telefone: l.contato.whatsapp, email: l.contato.email || c.segredos.email, documento: doc, ie: l.frete.ie, ...o }, pacote: x.pacotes[0], valor: itens.reduce((s, i) => s + i.preco * i.quantidade, 0), itens: itens.map((i) => ({ nome: i.nome, preco: i.preco, quantidade: i.quantidade, peso: fretes.pesar([{ id: 0, produto: i.produto_id, quantidade: 1, preco: i.preco }])[0].peso })) }, { buscar }));
      const p = r.preco || x.preco; if (p > visto) throw new Aviso('O preço da etiqueta mudou. Confira e aprove de novo.', 409, { mudou: true }); muda(id, { conexao: c.id, servico: x.id, externo: r.externo, etiqueta: 'carrinho', preco: p, codigo: r.codigo, erro: '' }); t = uma(id);
    }
    const c = transporte(t); const anota = async (f) => { try { await fora(f); } catch (e) { muda(id, { erro: String(e.message).slice(0, 300) }); throw e; } };
    if (t.etiqueta === 'carrinho') { await anota(() => c.pagar(c.segredos, [t.externo], { buscar })); muda(id, { etiqueta: 'paga' }); }
    await anota(() => c.gerar(c.segredos, [t.externo], { buscar })); muda(id, { etiqueta: 'pronta', erro: '' });
    try { const s = (await c.situacao(c.segredos, [t.externo], { buscar }))[t.externo]; if (s?.codigo || s?.rastreio) muda(id, { codigo: s.codigo || s.rastreio }); } catch (e) { if (!('definitivo' in e)) throw e; }
  }

  /** O fim: volta o estoque que serve e a pessoa recebe o que escolheu. Tudo junto, ou nada. */
  async function terminar(id, { estoque = {}, porFora = false } = {}) {
    const t = uma(id); const q = pedido(t.pedido_id); const r = raiz(q); const pg = banco.todos('SELECT estado FROM pagamentos WHERE pedido_id = ?', r.id).map((x) => x.estado); if (pg.includes('contestado') && !pg.includes('pago')) throw new Aviso('O cliente contestou este pagamento no banco. Espere o banco decidir: se você terminar agora, a pessoa pode receber duas vezes.', 409);
    const total = Math.min(t.valor + t.frete, cabe(r)); const itens = itensDe(banco, id);
    // Parte já voltou por outro caminho? O bônus e o que esta troca vale são só sobre o que ainda estava pago.
    const cheia = t.valor + t.frete; const bonus = cheia ? Math.floor((t.bonus * total) / cheia) : 0; const vale_ = Math.min(t.valor, total);
    const guarda = () => { for (const i of itens) { const n = estoque[i.id] ?? 0; if (!Number.isInteger(n) || n < 0 || n > i.quantidade) throw new Aviso('Confira quantos voltam para o estoque.'); if (!n) continue; banco.faz('UPDATE variantes SET estoque = estoque + ? WHERE id = ? AND estoque IS NOT NULL', n, i.antiga); banco.faz('UPDATE troca_itens SET voltou = ? WHERE id = ?', n, i.id); } };
    const vale = (valor) => criarVale(banco, { email: q.email, valor, motivo: `Troca do pedido ${q.id}`, teste: q.teste }).id; const livre = () => { exige(uma(id), 'pedida', 'chegou'); /* devolveu a compra inteira: o crédito da foto que ainda não foi usado vai junto */ if (t.quer !== 'troca' && banco.todos('SELECT id, preco FROM pedido_itens WHERE pedido_id = ?', q.id).reduce((s, i) => s + i.preco * jaPedidas(i.id), 0) >= q.subtotal) recolherVales(banco, q.id, 'foto'); };
    if (t.quer === 'credito') return banco.junto(() => { livre(); guarda(); anda(id, 'feita', { vale_id: total > 0 ? vale(total + bonus) : null }); });
    if (t.quer === 'troca') return banco.junto(() => {
      livre(); guarda(); reservar(id); const cheio = itens.reduce((s, i) => s + i.preco * i.quantidade, 0);
      const n = Number(banco.faz("INSERT INTO pedidos (codigo, repeticao, nome, telefone, entrega, endereco, observacao, subtotal, frete, total, pagamento, pago_em, criado_em) VALUES (?,?,?,?,?,?,'',?,0,0,'troca',?,?)", crypto.randomBytes(12).toString('base64url'), `troca-${id}-${crypto.randomUUID()}`, q.nome, q.telefone, q.entrega, q.endereco, cheio, agora(), agora()).lastInsertRowid);
      banco.faz('UPDATE pedidos SET desconto = ?, credito = ?, email = ?, documento = ?, teste = ?, troca_de = ? WHERE id = ?', cheio - vale_, vale_, q.email, q.documento, q.teste, q.id, n);
      for (const i of itensDe(banco, id)) { const f = opcoes({ ...i, variante_id: i.variante_id }).find((o) => o.id === i.variante_id)?.foto; banco.faz('INSERT INTO pedido_itens (pedido_id, produto_id, variante_id, nome, opcao, foto, fundo, preco, quantidade, tirou_estoque, custo, ncm, origem) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', n, i.produto_id, i.variante_id, i.nome, i.opcao, f ?? i.foto, i.fundo, i.preco, i.quantidade, i.reservou, i.custo, i.ncm, i.origem); banco.faz('UPDATE troca_itens SET reservou = 0 WHERE id = ?', i.id); }
      passo(banco, n, 'novo'); passo(banco, n, 'pago'); anda(id, 'feita', { novo_id: n });
    });
    // Parte da compra pode ter sido paga com crédito: o dinheiro volta até onde foi dinheiro, e o resto volta como crédito.
    const resta = pagamentos.resta(r.id); const grana = Math.min(total, resta.valor); const sobra = total - grana; const fecha = () => { livre(); guarda(); anda(id, 'feita', { devolvido: grana, vale_id: sobra ? vale(sobra) : null }); };
    if (grana && !resta.fora) return pagamentos.devolver(r.id, grana, { motivo: `Troca do pedido ${q.id}`, junto: fecha });
    if (grana && !porFora) throw new Aviso('Este pedido foi pago direto para você. Devolva o dinheiro e confirme.', 409, { porFora: true });
    return banco.junto(() => { fecha(); if (grana) { banco.faz('UPDATE pedidos SET devolvido_fora = devolvido_fora + ?, devolvido = devolvido + ? WHERE id = ?', grana, grana, r.id); passo(banco, r.id, 'devolvido'); } });
  }

  const api = {
    abrir, pedir, raiz, ver: (id, painel) => ver(banco, uma(id), painel),
    /** Só o dono do link do pedido mexe na troca dele. */
    doCliente(codigo, id) { const t = uma(id); if (pedido(t.pedido_id).codigo !== codigo) throw new Aviso('Essa troca não existe.', 404); return t; },
    /** `vivas`: as que ainda pedem alguma coisa, ou só as que já terminaram. */
    listar: ({ vivas = null, id = null } = {}) => banco.todos(`SELECT t.*, p.codigo AS pc, p.nome, p.telefone, p.teste, p.etapa FROM trocas t JOIN pedidos p ON p.id = t.pedido_id WHERE ${id !== null ? 't.id = ?' : vivas === null ? '? IS NULL' : `t.estado ${vivas ? '' : 'NOT '}IN (${VIVAS.map((x) => `'${x}'`).join(',')}) AND ? IS NULL`} ORDER BY t.id DESC LIMIT 5000`, id).map((t) => ({ ...ver(banco, t, true), pedido: t.pedido_id, codigoPedido: t.pc, nome: t.nome, telefone: t.telefone, teste: Boolean(t.teste) })),
    /** Quanto custa trazer de volta, por onde o dinheiro volta e se a lei garante esta devolução. */
    async opcoes(id) { const t = uma(id); const { c, lista, motivo } = await cotar(t); const q = pedido(t.pedido_id); let r = null; if (t.quer === 'dinheiro') try { const x = pagamentos.resta(raiz(q).id); r = { dinheiro: Math.min(x.valor, t.valor + t.frete), fora: x.fora }; } catch (e) { r = { dinheiro: 0, fora: false, erro: e.message }; } const pediu = noPrazoEm(q, t);
      return { conexao: c?.id === 'demonstracao' ? 'demonstracao' : c?.id ?? null, motivo, lista: lista.map((x) => ({ id: x.id, nome: fretes.nomeDe(x), preco: x.preco, dias: x.dias })), volta: r, lei: pediu }; },
    aprovar: (id, d) => travar(id, async () => {
      const t = uma(id); exige(t, 'pedida'); if (!['etiqueta', 'fora', 'loja', 'nada'].includes(d.como)) throw new Aviso('Escolha como o produto volta.'); const recado = texto(d.recado, 600, 'Como devolver', d.como === 'fora');
      if (d.como === 'nada') { muda(id, { como: 'nada', recado }); await terminar(id, d); return; }
      banco.junto(() => reservar(id)); if (d.como === 'etiqueta') await comprar(id, d);
      banco.junto(() => { exige(uma(id), 'pedida'); anda(id, 'aprovada', { como: d.como, recado, ...(d.como === 'fora' ? { codigo: texto(d.codigo, 60, 'Código') } : {}) }); });
    }),
    recusar: (id, resposta) => travar(id, async () => { const r = texto(resposta, 600, 'Por que não', true); banco.junto(() => { exige(uma(id), 'pedida', 'chegou'); const { pedido_id } = uma(id); soltar(id); anda(id, 'recusada', { resposta: r }); acertarFrete(pedido_id); }); api.largar(id); }),
    codigo(id, v) { exige(uma(id), 'aprovada', 'voltando'); muda(id, { codigo: texto(v, 60, 'Código') }); },
    chegou(id) { banco.junto(() => { exige(uma(id), 'aprovada', 'voltando'); anda(id, 'chegou'); }); },
    terminar: (id, d) => travar(id, async () => { exige(uma(id), 'chegou'); await terminar(id, d); }),
    desistir: (id) => travar(id, async () => { banco.junto(() => { exige(uma(id), 'pedida', 'aprovada'); const { pedido_id } = uma(id); soltar(id); anda(id, 'desistiu'); acertarFrete(pedido_id); }); api.largar(id); }),
    /** Mudou de ideia entre dinheiro e crédito, ou o tamanho novo acabou. */
    mudar: (id, quer) => travar(id, async () => banco.junto(() => { const t = uma(id); exige(t, 'pedida', 'aprovada', 'voltando', 'chegou'); if (!['dinheiro', 'credito'].includes(quer)) throw new Aviso('Escolha dinheiro ou crédito.'); if (t.quer === 'troca') soltar(id); const total = t.valor + t.frete; muda(id, { quer, bonus: quer === 'credito' ? comBonus(total, bonusDe(raiz(pedido(t.pedido_id)))) - total : 0 }); })),
    /** Etiqueta comprada e não usada volta para a carteira. */
    largar(id) { const t = uma(id); if (t.externo && t.conexao !== 'demonstracao' && ['paga', 'pronta'].includes(t.etiqueta)) tarefas.por('cancelar-volta', { id }, { unica: `volta-${id}` }); },
    simular(id) { const t = uma(id); if (t.conexao !== 'demonstracao') throw new Aviso('Só dá para simular numa troca de demonstração.', 409); exige(t, 'aprovada', 'voltando'); banco.junto(() => anda(id, t.estado === 'aprovada' ? 'voltando' : 'chegou')); },
    async acompanhar() {
      const l = banco.todos("SELECT * FROM trocas WHERE estado IN ('aprovada', 'voltando') AND etiqueta = 'pronta' AND conexao <> 'demonstracao' AND conferido_em < ? AND criada_em > ? ORDER BY conferido_em LIMIT 60", agora() - 18e5, agora() - 120 * 864e5);
      for (const con of new Set(l.map((t) => t.conexao))) try {
        const c = conexoes.pegar(con); if (!c) continue; const meus = l.filter((t) => t.conexao === con); for (const t of meus) muda(t.id, { conferido_em: agora() }); const s = await c.situacao(c.segredos, meus.map((t) => t.externo), { buscar });
        for (const t of meus) { const x = s[t.externo]; if (!x) continue; if (!t.codigo && (x.codigo || x.rastreio)) muda(t.id, { codigo: x.codigo || x.rastreio }); if (x.cancelado && !x.postado) { muda(t.id, { etiqueta: '', externo: null, erro: 'A etiqueta de volta venceu ou foi cancelada na transportadora.' }); continue; } banco.junto(() => { const e = uma(t.id).estado; if (x.entregue && ['aprovada', 'voltando'].includes(e)) anda(t.id, 'chegou'); else if (x.postado && e === 'aprovada') anda(t.id, 'voltando'); }); }
      } catch (e) { if (!('definitivo' in e) && !(e instanceof Aviso)) throw e; console.error(`Troca: ${e.message}`); }
    },
  };
  /** Pedida nos 7 dias da entrega: a lei garante, com ou sem motivo. */
  function noPrazoEm(q, t) { const d = entregueEm(q); return d === null || diaDe(t.criada_em) <= diaDe(d + 7 * 864e5); }

  tarefas.ensinar('aprovar-troca', async ({ id }) => {
    const t = uma(id); if (t.estado !== 'pedida') return; const { lista } = await cotar(t); const x = lista.sort((a, b) => a.preco - b.preco)[0]; if (!x) return; // sem etiqueta para mandar, espera o dono
    try { await api.aprovar(id, { como: 'etiqueta', servico: x.id, visto: x.preco }); } catch (e) { if (e instanceof Aviso) { muda(id, { erro: e.message.slice(0, 300) }); return; } throw e; }
  });
  tarefas.ensinar('cancelar-volta', async ({ id }) => { const t = uma(id); if (t.etiqueta === '' || !t.externo) return; const c = transporte(t); await c.cancelar(c.segredos, t.externo, { buscar }); muda(id, { etiqueta: '' }); });
  return api;
}
