import { somaMeses } from '../../compartilhado/clube.mjs';
import { chamar } from './chamar.mjs';

const API = 'https://api.mercadopago.com/v1';
const cab = (s, chave) => ({ authorization: `Bearer ${s.chave}`, 'content-type': 'application/json', ...(chave ? { 'x-idempotency-key': chave } : {}) });
const POR_QUE = {
  cc_rejected_insufficient_amount: 'O cartão não tem limite para esta compra.', cc_rejected_bad_filled_security_code: 'O código de segurança não confere.', cc_rejected_bad_filled_date: 'A validade do cartão não confere.',
  cc_rejected_bad_filled_card_number: 'O número do cartão não confere.', cc_rejected_bad_filled_other: 'Algum dado do cartão não confere.', cc_rejected_call_for_authorize: 'O banco quer que você autorize esta compra. Ligue para ele e tente de novo.',
  cc_rejected_card_disabled: 'Este cartão está bloqueado. Fale com o banco ou use outro.', cc_rejected_max_attempts: 'Foram muitas tentativas com este cartão. Use outro.', cc_rejected_duplicated_payment: 'Você já fez um pagamento igual agora há pouco.',
};
const ESTADO = { approved: 'pago', refunded: 'pago', charged_back: 'contestado', in_mediation: 'contestado', rejected: 'recusado', cancelled: 'cancelado' };
/** Quanto o Mercado Pago ficou desta venda. Só o que sai do bolso da loja: juros de parcelamento pagos pelo cliente não entram. Se ele não disser, a loja não inventa. */
function taxaDe(p) {
  if (p.status !== 'approved') return null; const l = p.fee_details; if (Array.isArray(l) && l.length) return Math.round(l.filter((x) => x.fee_payer !== 'payer').reduce((s, x) => s + Number(x.amount || 0), 0) * 100);
  const n = Number(p.transaction_details?.net_received_amount); return n > 0 && n <= p.transaction_amount ? Math.round((p.transaction_amount - n) * 100) : null;
}
/** Fala a língua da loja: centavos e poucos estados. */
function ler(p) {
  const estado = p.status === 'charged_back' && p.status_detail === 'reimbursed' ? 'pago' : ESTADO[p.status] ?? 'aberto'; const t = p.point_of_interaction?.transaction_data; const valor = Math.round(p.transaction_amount * 100);
  return { externo: String(p.id), estado, valor, referencia: p.external_reference ?? '', devolvido: p.status === 'refunded' ? valor : Math.round((p.transaction_amount_refunded || 0) * 100), copia: t?.qr_code ?? null, taxa: taxaDe(p), pagou: p.transaction_details?.total_paid_amount ? cents(p.transaction_details.total_paid_amount) : null, sobrou: p.status === 'approved' && Number(p.transaction_details?.net_received_amount) > 0 ? cents(p.transaction_details.net_received_amount) : null, teste: p.live_mode === false, recado: estado === 'recusado' ? POR_QUE[p.status_detail] ?? 'O banco não aprovou. Tente outro cartão ou pague no Pix.' : '' };
}

const CLUBE = 'https://api.mercadopago.com'; const RECUSOU = 'O banco não aprovou a cobrança. Confira o cartão ou use outro.';
const mudar = (s, a, corpo, buscar) => chamar('Mercado Pago', `${CLUBE}/preapproval/${encodeURIComponent(a.externo)}`, { metodo: 'PUT', cab: cab(s), corpo: JSON.stringify(corpo), prazo: 25000, buscar });
const lerClube = (x) => ({ externo: String(x.id), referencia: x.external_reference ?? '', estado: { authorized: 'ativa', paused: 'pausada', cancelled: 'cancelada' }[x.status] ?? 'aberta', proxima: Date.parse(x.next_payment_date) || null });
/** Uma mensalidade. "processed" não quer dizer paga: só o pagamento aprovado quer. */
function lerMes(x) {
  const p = x.payment?.status; const em = Date.parse(x.debit_date) || 0;
  return { externo: String(x.id), valor: Math.round(Number(x.transaction_amount) * 100), em, ate: somaMeses(em), pagamento: x.payment?.id ? String(x.payment.id) : '', estado: p === 'approved' ? 'paga' : p === 'refunded' ? 'devolvida' : p === 'charged_back' ? 'contestada' : p === 'rejected' || x.status === 'recycling' || x.status === 'cancelled' ? 'falhou' : 'esperando', recado: POR_QUE[x.payment?.status_detail] ?? (p === 'rejected' || x.status === 'recycling' ? RECUSOU : '') };
}

const cents = (n) => Math.round(Number(n) * 100);
/** Quanto o cliente paga em cada número de parcelas, segundo o próprio Mercado Pago. */
async function parcelasDe(s, valor, quem, buscar) {
  const l = await chamar('Mercado Pago', `${API}/payment_methods/installments?public_key=${encodeURIComponent(s.publica)}&amount=${valor / 100}&${quem}`, { buscar }); return Array.isArray(l) ? l : [];
}
export default {
  id: 'mercadopago', tipo: 'pagamento', nome: 'Mercado Pago', faz: 'Pix e cartão parcelado', ajuda: 'https://www.mercadopago.com.br/developers/panel/app',
  campos: [
    { id: 'publica', nome: 'Public Key', dica: 'APP_USR-…', formato: /^(APP_USR|TEST)-[\w-]{10,200}$/ },
    { id: 'chave', nome: 'Access Token', dica: 'APP_USR-…', segredo: true, formato: /^(APP_USR|TEST)-[\w-]{10,300}$/ },
  ],
  // Como o cliente paga: "direto" é na página do pedido, "formulario" tem os campos do cartão na loja, "pagina" leva para fora.
  meios: { pix: 'direto', cartao: 'formulario' },
  publico: (s) => ({ publica: s.publica }),
  async testar(s, { buscar } = {}) {
    await chamar('Mercado Pago', `${API}/payment_methods`, { cab: cab(s), buscar });
    // A chave da conta de teste também começa com APP_USR. Quem conta é a própria conta, ou o dono, que escolheu "Testar sem gastar".
    let eu = null; try { eu = await chamar('Mercado Pago', `${CLUBE}/users/me`, { cab: cab(s), buscar }); } catch (e) { if (!e.definitivo) throw e; } // não respondeu: melhor testar de novo do que chamar de verdade uma chave de teste
    const teste = s.chave.startsWith('TEST-') || Boolean(s.prova) || Boolean(eu?.tags?.includes?.('test_user')) || /@testuser\.com$/i.test(eu?.email ?? '') || /^TEST(USER)?\d/i.test(eu?.nickname ?? '');
    return { teste, recado: teste ? 'Modo de teste: só você, logado aqui, consegue pagar, e só com cartão de teste. Seus clientes não veem. Para vender, escolha “Usar de verdade” aqui embaixo e cole as chaves de produção.' : '' };
  },
  /** Sem juros de verdade: ele sempre soma o juro ao valor da cobrança. Aqui sai a cobrança que, com o juro dele, dá o preço da loja; a diferença é a loja que paga. */
  async semJuros(s, valor, cartao, { buscar } = {}) {
    const nao = (recado) => { throw Object.assign(new Error('Sem juros não coube neste cartão.'), { definitivo: true, recado }); }; const n = cartao.parcelas;
    const t = await chamar('Mercado Pago', `${API}/card_tokens/${encodeURIComponent(cartao.token)}?public_key=${encodeURIComponent(s.publica)}`, { buscar }); if (!/^\d{6,8}$/.test(t?.first_six_digits ?? '')) nao('Confira os dados do cartão.');
    const paga = async (v) => { const l = await parcelasDe(s, v, `bin=${t.first_six_digits}`, buscar); const x = (l.find((y) => String(y.issuer?.id) === String(cartao.emissor)) ?? l[0])?.payer_costs?.find((y) => y.installments === n); return x ? cents(x.total_amount) : nao(`Este cartão não paga em ${n} vezes. Escolha outra parcela.`); };
    let v = valor; let melhor = null;
    for (let i = 0; i < 6; i += 1) { const da = await paga(v); if (da <= valor && (!melhor || da > melhor.da)) melhor = { v, da }; if (da === valor) break; v += Math.round(((valor - da) * v) / da) || Math.sign(valor - da); }
    if (!melhor || valor - melhor.da > n) nao('Não deu para garantir sem juros agora. Tente de novo ou escolha outra parcela.'); return melhor.v;
  },
  /** O que sobra para a loja em cada parcelamento sem juros, antes da taxa do cartão. */
  async custos(s, valor, { buscar } = {}) { const l = await parcelasDe(s, valor, 'payment_method_id=visa', buscar); return (l[0]?.payer_costs ?? []).filter((x) => x.installments <= 12).map((x) => ({ n: x.installments, sobra: Math.round((valor * valor) / cents(x.total_amount)) })); },
  async cobrar(s, c, { buscar } = {}) {
    const [primeiro, ...resto] = c.cliente.nome.split(/\s+/); const doc = c.cliente.documento;
    const corpo = {
      transaction_amount: (c.base ?? c.valor) / 100, description: c.descricao, external_reference: c.referencia, ...(c.aviso ? { notification_url: c.aviso } : {}),
      payer: { email: c.cliente.email, first_name: primeiro, last_name: resto.join(' ') || primeiro, identification: { type: doc.length === 11 ? 'CPF' : 'CNPJ', number: doc } },
      ...(c.meio === 'pix' ? { payment_method_id: 'pix', date_of_expiration: new Date(c.vence).toISOString().replace('Z', '+00:00') }
        : { token: c.cartao.token, installments: c.cartao.parcelas, payment_method_id: c.cartao.bandeira, ...(c.cartao.emissor ? { issuer_id: c.cartao.emissor } : {}) }),
    };
    try { return ler(await chamar('Mercado Pago', `${API}/payments`, { metodo: 'POST', cab: cab(s, c.chave), corpo: JSON.stringify(corpo), prazo: 25000, buscar })); } catch (e) {
      // Ele oferece até 18 vezes na lista e recusa as mais longas na hora de cobrar. Quem compra precisa saber que é a parcela, não o cartão.
      const n = c.cartao?.parcelas ?? 1; const por = (k) => e.corpo?.cause?.some?.((x) => x?.code === k);
      if (n > 1 && por(10113)) { e.teto = n > 12 ? 12 : n - 1; e.recado = `O Mercado Pago não aceitou ${n} vezes neste cartão. Escolha até ${e.teto}.`; }
      if (n > 1 && por(10114)) { e.teto = 1; e.recado = 'Cartão de fora do Brasil só paga em 1 vez.'; }
      throw e;
    }
  },
  consultar: async (s, p, { buscar } = {}) => ler(await chamar('Mercado Pago', `${API}/payments/${encodeURIComponent(p.externo)}`, { cab: cab(s), buscar })),
  cancelar: (s, p, { buscar } = {}) => chamar('Mercado Pago', `${API}/payments/${encodeURIComponent(p.externo)}`, { metodo: 'PUT', cab: cab(s), corpo: '{"status":"cancelled"}', buscar }),
  /** valor null: devolve tudo que resta. */
  devolver: (s, p, { valor, chave }, { buscar } = {}) => chamar('Mercado Pago', `${API}/payments/${encodeURIComponent(p.externo)}/refunds`, { metodo: 'POST', cab: { ...cab(s, chave), 'x-render-in-process-refunds': 'true' }, corpo: valor === null ? undefined : JSON.stringify({ amount: valor / 100 }), buscar }),
  /** A mensalidade do clube. O cartão é digitado na loja, em campos do Mercado Pago, e ele cobra sozinho todo mês. */
  clube: {
    como: 'formulario',
    async abrir(s, c, { buscar } = {}) {
      return lerClube(await chamar('Mercado Pago', `${CLUBE}/preapproval`, { metodo: 'POST', cab: cab(s), prazo: 25000, buscar, corpo: JSON.stringify({ reason: c.nome, external_reference: c.referencia, payer_email: c.pagador, card_token_id: c.cartao, back_url: c.volta, status: 'authorized', auto_recurring: { frequency: 1, frequency_type: 'months', transaction_amount: c.valor / 100, currency_id: 'BRL' } }) }));
    },
    async achar(s, a, { buscar } = {}) { const r = await chamar('Mercado Pago', `${CLUBE}/preapproval/search?payer_email=${encodeURIComponent(a.dados.pagador)}&status=authorized,pending,paused&limit=50`, { cab: cab(s), buscar }); const x = r?.results?.find((y) => y.external_reference === a.codigo); return x ? lerClube(x) : null; },
    async consultar(s, a, { buscar } = {}) {
      const id = encodeURIComponent(a.externo); const x = await chamar('Mercado Pago', `${CLUBE}/preapproval/${id}`, { cab: cab(s), buscar }); const l = [];
      for (let n = 0; n < 300; n += 15) { const r = await chamar('Mercado Pago', `${CLUBE}/authorized_payments/search?preapproval_id=${id}&limit=15&offset=${n}`, { cab: cab(s), buscar }); l.push(...(r?.results ?? [])); if ((r?.results?.length ?? 0) < 15) break; }
      return { ...lerClube(x), cobrancas: l.map(lerMes) };
    },
    pausar: (s, a, o, { buscar } = {}) => mudar(s, a, { status: 'paused' }, buscar), voltar: (s, a, { buscar } = {}) => mudar(s, a, { status: 'authorized' }, buscar), cancelar: (s, a, o, { buscar } = {}) => mudar(s, a, { status: 'cancelled' }, buscar),
    async cartao(s, a, { token }, { buscar } = {}) { const x = await mudar(s, a, { card_token_id: token }, buscar); if (x?.status === 'paused' && !a.volta_em) await mudar(s, a, { status: 'authorized' }, buscar); return {}; },
    devolver: (s, a, x, { chave }, { buscar } = {}) => chamar('Mercado Pago', `${API}/payments/${encodeURIComponent(x.pagamento)}/refunds`, { metodo: 'POST', cab: { ...cab(s, chave), 'x-render-in-process-refunds': 'true' }, buscar }),
  },
};
