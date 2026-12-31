import { chamar } from './chamar.mjs';

export const VERSAO = '2026-12-16.endive';
const API = 'https://api.stripe.com/v1';
const cab = (s, chave) => ({ authorization: `Bearer ${s.chave}`, 'stripe-version': VERSAO, ...(chave ? { 'idempotency-key': chave } : {}) });
const mandar = (s, url, campos, chave, buscar) => chamar('Stripe', `${API}${url}`, { metodo: 'POST', cab: { ...cab(s, chave), 'content-type': 'application/x-www-form-urlencoded' }, corpo: new URLSearchParams(campos).toString(), prazo: 25000, buscar });
function ler(x) {
  const pi = x.payment_intent && typeof x.payment_intent === 'object' ? x.payment_intent : null; const c = pi?.latest_charge && typeof pi.latest_charge === 'object' ? pi.latest_charge : null;
  const falhou = x.status === 'complete' && x.payment_status === 'unpaid' && ['canceled', 'requires_payment_method'].includes(pi?.status);
  const estado = c?.disputed ? 'contestado' : x.payment_status === 'paid' ? 'pago' : x.status === 'expired' ? 'cancelado' : falhou ? 'recusado' : 'aberto';
  return { externo: x.id, intencao: pi?.id ?? (typeof x.payment_intent === 'string' ? x.payment_intent : null), estado, valor: x.amount_total, referencia: x.client_reference_id ?? '', devolvido: c?.amount_refunded ?? 0, url: x.url ?? null, taxa: c?.balance_transaction?.currency === 'brl' ? c.balance_transaction.fee ?? null : null, teste: x.livemode === false, recado: falhou ? 'O pagamento não foi concluído. Tente de novo ou escolha outro jeito.' : '' };
}

const ver = (s, url, buscar) => chamar('Stripe', `${API}${url}`, { cab: cab(s), buscar }); const daSub = (a) => `/subscriptions/${encodeURIComponent(a.externo)}`;
const ESTADO = { trialing: 'ativa', active: 'ativa', past_due: 'atrasada', unpaid: 'atrasada', incomplete: 'aberta', paused: 'pausada' };

export default {
  id: 'stripe', tipo: 'pagamento', nome: 'Stripe', faz: 'Cartão e Pix, na página segura da Stripe', ajuda: 'https://dashboard.stripe.com/apikeys',
  campos: [{ id: 'chave', nome: 'Chave secreta', dica: 'sk_live_…', segredo: true, formato: /^(sk|rk)_(live|test)_\w{10,300}$/ }],
  meios: { pix: 'pagina', cartao: 'pagina' },
  async testar(s, { buscar } = {}) {
    const r = await chamar('Stripe', `${API}/balance`, { cab: cab(s), buscar });
    return { teste: r?.livemode === false };
  },
  async cobrar(s, c, { buscar } = {}) {
    // A página da Stripe vive de 30 minutos a 24 horas. A hora sai do vencimento, que não muda: a mesma chave leva sempre os mesmos dados.
    const fim = Math.floor(Math.min(c.vence, c.criado + 23.5 * 36e5) / 1000);
    return ler(await mandar(s, '/checkout/sessions', {
      mode: 'payment', 'allowed_payment_method_types[0]': c.meio === 'pix' ? 'pix' : 'card', locale: 'pt-BR', customer_email: c.cliente.email, client_reference_id: c.referencia,
      'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': 'brl', 'line_items[0][price_data][unit_amount]': String(c.valor), 'line_items[0][price_data][product_data][name]': c.descricao,
      success_url: c.volta, cancel_url: c.volta, expires_at: String(fim),
      ...(c.meio === 'pix' ? { 'payment_method_options[pix][expires_after_seconds]': String(Math.floor((fim * 1000 - c.criado) / 1000)) } : {}),
    }, c.chave, buscar));
  },
  consultar: async (s, p, { buscar } = {}) => ler(await chamar('Stripe', `${API}/checkout/sessions/${encodeURIComponent(p.externo)}?expand[]=payment_intent.latest_charge.balance_transaction`, { cab: cab(s), buscar })),
  cancelar: (s, p, { buscar } = {}) => mandar(s, `/checkout/sessions/${encodeURIComponent(p.externo)}/expire`, {}, null, buscar),
  devolver: (s, p, { valor, chave }, { buscar } = {}) => mandar(s, '/refunds', { payment_intent: p.intencao ?? '', ...(valor === null ? {} : { amount: String(valor) }) }, chave, buscar),
  /** A mensalidade do clube, na página da Stripe. */
  clube: {
    como: 'pagina',
    async abrir(s, c, { buscar } = {}) {
      const base = { mode: 'subscription', locale: 'pt-BR', customer_email: c.email, client_reference_id: c.referencia, 'subscription_data[metadata][referencia]': c.referencia, 'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': 'brl', 'line_items[0][price_data][unit_amount]': String(c.valor), 'line_items[0][price_data][recurring][interval]': 'month', 'line_items[0][price_data][product_data][name]': c.nome, success_url: c.volta, cancel_url: c.volta, expires_at: String(Math.floor((c.criado + 23.5 * 36e5) / 1000)) };
      let x; try { x = await mandar(s, '/checkout/sessions', { ...base, 'payment_method_options[pix][mandate_options][amount]': String(c.valor), 'payment_method_options[pix][mandate_options][payment_schedule]': 'monthly' }, c.chave, buscar); } catch (e) {
        // Conta sem Pix Automático: segue só com cartão.
        if (e.status !== 400) throw e; x = await mandar(s, '/checkout/sessions', base, `${c.chave}-cartao`, buscar);
      }
      return { sessao: x.id, referencia: x.client_reference_id, estado: 'aberta', url: x.url };
    },
    async consultar(s, a, { buscar } = {}) {
      let id = a.externo; const r = { sessao: a.sessao };
      if (!id) { const x = await ver(s, `/checkout/sessions/${encodeURIComponent(a.sessao)}`, buscar); if (x.status === 'expired') return { ...r, estado: 'cancelada', referencia: x.client_reference_id }; id = typeof x.subscription === 'string' ? x.subscription : x.subscription?.id; if (!id) return { ...r, estado: 'aberta', url: x.url, referencia: x.client_reference_id }; }
      const x = await ver(s, `/subscriptions/${encodeURIComponent(id)}`, buscar); const cliente = typeof x.customer === 'string' ? x.customer : x.customer?.id; const l = await ver(s, `/invoices?subscription=${encodeURIComponent(id)}&limit=100`, buscar);
      // Contestou no banco, ou a mensalidade foi devolvida pelo painel da Stripe: lá a cobrança continua "paga", mas o dinheiro voltou.
      const voltou = new Set(); try { for (const k of (await ver(s, `/charges?customer=${encodeURIComponent(cliente)}&limit=100`, buscar))?.data ?? []) if ((k.disputed || k.refunded) && k.payment_intent) for (const y of (await ver(s, `/invoice_payments?${new URLSearchParams({ 'payment[type]': 'payment_intent', 'payment[payment_intent]': typeof k.payment_intent === 'string' ? k.payment_intent : k.payment_intent.id })}`, buscar))?.data ?? []) voltou.add(typeof y.invoice === 'string' ? y.invoice : y.invoice?.id); } catch (e) { if (!('definitivo' in e)) throw e; }
      // Voltou da troca de cartão: o cartão novo da pessoa passa a ser o desta assinatura.
      if (a.dados.trocando) { const k = await ver(s, `/customers/${encodeURIComponent(cliente)}`, buscar); const novo = k.invoice_settings?.default_payment_method; const pm = typeof novo === 'string' ? novo : novo?.id; if (pm && pm !== x.default_payment_method) await mandar(s, `/subscriptions/${encodeURIComponent(id)}`, { default_payment_method: pm }, null, buscar); }
      const fim = x.items?.data?.[0]?.current_period_end; const estado = ESTADO[x.status] ?? 'cancelada';
      return { ...r, externo: id, cliente, referencia: x.metadata?.referencia ?? '', estado: estado === 'ativa' && x.pause_collection ? 'pausada' : estado, cancela: Boolean(x.cancel_at_period_end), proxima: fim ? fim * 1000 : null,
        cobrancas: (l?.data ?? []).filter((f) => (f.status === 'paid' && f.amount_paid > 0) || (f.status === 'open' && estado === 'atrasada')).map((f) => ({ externo: f.id, valor: f.status === 'paid' ? f.amount_paid : f.amount_due, estado: voltou.has(f.id) ? 'devolvida' : f.status === 'paid' ? 'paga' : 'falhou', em: (f.status_transitions?.paid_at ?? f.created) * 1000, ate: Math.max(0, ...(f.lines?.data ?? []).map((y) => y.period?.end ?? 0)) * 1000, recado: f.status === 'paid' ? '' : 'O banco não aprovou a cobrança. Confira o cartão ou use outro.' })) };
    },
    pausar: (s, a, { volta }, { buscar } = {}) => mandar(s, daSub(a), { 'pause_collection[behavior]': 'void', 'pause_collection[resumes_at]': String(Math.floor(volta / 1000)) }, null, buscar), voltar: (s, a, { buscar } = {}) => mandar(s, daSub(a), { pause_collection: '' }, null, buscar),
    cancelar: (s, a, { ja }, { buscar } = {}) => (!a.externo ? mandar(s, `/checkout/sessions/${encodeURIComponent(a.sessao)}/expire`, {}, null, buscar) : ja ? chamar('Stripe', `${API}${daSub(a)}`, { metodo: 'DELETE', cab: cab(s), buscar }) : mandar(s, daSub(a), { cancel_at_period_end: 'true' }, null, buscar)),
    desfazer: (s, a, { buscar } = {}) => mandar(s, daSub(a), { cancel_at_period_end: 'false' }, null, buscar),
    async cartao(s, a, { volta }, { buscar } = {}) {
      const pede = { customer: a.cliente, return_url: volta, 'flow_data[type]': 'payment_method_update' };
      // Quem nunca abriu o portal na Stripe não tem o ajuste padrão dele: a loja cria um que só troca o cartão.
      try { return { url: (await mandar(s, '/billing_portal/sessions', pede, null, buscar)).url }; } catch (e) { if (e.status !== 400) throw e; const c = await mandar(s, '/billing_portal/configurations', { 'features[payment_method_update][enabled]': 'true' }, 'loja-portal-cartao', buscar); return { url: (await mandar(s, '/billing_portal/sessions', { ...pede, configuration: c.id }, null, buscar)).url }; }
    },
    async devolver(s, a, x, { chave }, { buscar } = {}) { const l = await ver(s, `/invoice_payments?invoice=${encodeURIComponent(x.externo)}&status=paid`, buscar); const pi = l?.data?.find((y) => y.payment?.payment_intent)?.payment.payment_intent; if (!pi) throw Object.assign(new Error('A Stripe não achou o pagamento desta mensalidade. Devolva por lá.'), { definitivo: true }); return mandar(s, '/refunds', { payment_intent: typeof pi === 'string' ? pi : pi.id }, chave, buscar); },
  },
};
