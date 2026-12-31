import { chamar, Fora } from './chamar.mjs';

const N = 'Melhor Envio'; const REAL = 'https://melhorenvio.com.br'; const TESTE = 'https://sandbox.melhorenvio.com.br';
const cab = (s) => ({ authorization: `Bearer ${s.chave}`, accept: 'application/json', 'content-type': 'application/json', 'user-agent': `Loja (${s.email})` });
const reais = (v) => Math.round(Number(v) * 100);
const primeira = (x) => (typeof x === 'string' ? x : x && typeof x === 'object' ? Object.values(x).map(primeira).find(Boolean) : undefined);
/** O motivo que o Melhor Envio deu, para o dono saber o que arrumar. */
const motivo = (e) => primeira(e.corpo?.errors) ?? primeira(e.corpo?.error) ?? e.corpo?.message;
const ir = async (s, caminho, corpo, { buscar, prazo } = {}) => {
  try { return await chamar(N, `${s.base ?? REAL}/api/v2/me${caminho}`, { metodo: corpo ? 'POST' : 'GET', cab: cab(s), corpo: corpo && JSON.stringify(corpo), buscar, prazo }); } catch (e) {
    const m = e instanceof Fora && e.status !== 401 && motivo(e); throw m ? new Fora(`${N}: ${String(m).slice(0, 220)}`, { status: e.status, definitivo: e.definitivo, corpo: e.corpo }) : e; }
};
const CARRO = { postal_code: '01001000' };
const pessoa = (p) => ({ name: p.nome, phone: p.telefone, email: p.email, ...(p.documento.length === 11 ? { document: p.documento } : { company_document: p.documento, ...(p.ie ? { state_register: p.ie } : {}) }), address: p.rua, number: p.numero, complement: p.complemento, district: p.bairro, city: p.cidade, state_abbr: p.uf, postal_code: p.cep, country_id: 'BR' });

export default {
  id: 'melhorenvio', tipo: 'frete', nome: N, volta: ['1', '2'], // só os Correios fazem a volta: PAC e SEDEX
  faz: 'Correios, Jadlog, Loggi e outras: preço na hora e etiqueta', ajuda: 'https://app.melhorenvio.com.br/integracoes', ajudaNome: 'Gerar o token no Melhor Envio',
  campos: [
    { id: 'email', nome: 'E-mail da sua conta lá', dica: 'voce@email.com', aberto: true, formato: /^[^\s@()]+@[^\s@()]+\.[^\s@()]+$/, erro: 'Confira o e-mail.' },
    { id: 'chave', nome: 'Token', dica: 'eyJ…', segredo: true, formato: /^(?=.{60})[\w-]+(\.[\w-]+)+$/, max: 4000, erro: 'Isso não é o token. O Secret da Área dev não serve aqui: o token fica em Permissões de acesso, começa com eyJ e é bem mais comprido.' },
  ],
  /** O token não diz de qual ambiente é: tenta o de verdade e, se ele recusar, o de teste. */
  async testar(s, { buscar } = {}) {
    const prova = { from: CARRO, to: { postal_code: '20040002' }, products: [{ id: '1', width: 15, height: 10, length: 20, weight: 0.5, insurance_value: 50, quantity: 1 }] };
    try { await ir({ ...s, base: REAL }, '/shipment/calculate', prova, { buscar }); return { segredos: { ...s, base: REAL } }; } catch (e) { if (e.status !== 401 && e.status !== 403) throw e; }
    try { await ir({ ...s, base: TESTE }, '/shipment/calculate', prova, { buscar }); } catch (e) { throw e.status === 401 || e.status === 403 ? new Fora(`${N} não reconheceu esse token. Gere outro em Permissões de acesso, com todas as permissões marcadas, e copie inteiro.`, { status: e.status, definitivo: true }) : e; }
    return { teste: true, recado: 'Ambiente de teste: nada é cobrado e só você vê este frete. Depois da etiqueta, o pacote sai em uns 15 minutos e chega uns 15 depois.', segredos: { ...s, base: TESTE } };
  },
  async cotar(s, { de, para, itens }, { buscar } = {}) {
    const l = await ir(s, '/shipment/calculate', { from: { postal_code: de }, to: { postal_code: para }, products: itens.map((i) => ({ id: String(i.id), width: i.largura, height: i.altura, length: i.comprimento, weight: i.peso / 1000, insurance_value: i.valor / 100, quantity: i.quantidade })) }, { buscar, prazo: 9000 });
    return (Array.isArray(l) ? l : []).flatMap((x) => { const preco = reais(x.custom_price ?? x.price); if (x.error || !(preco > 0)) return []; return [{ id: String(x.id), nome: x.name, empresa: x.company?.name ?? '', preco, dias: Number(x.custom_delivery_time ?? x.delivery_time) || null,
      pacotes: (x.packages ?? []).map((p) => ({ altura: Number(p.dimensions?.height), largura: Number(p.dimensions?.width), comprimento: Number(p.dimensions?.length), peso: Math.round(Number(p.weight) * 1000), valor: reais(p.insurance_value), itens: (p.products ?? []).map((i) => ({ id: String(i.id), quantidade: Number(i.quantity) })) })) }]; });
  },
  /** Põe no carrinho de lá. Ainda não cobra nada. */
  async reservar(s, { servico, de, para, pacote, itens, nota, numero }, { buscar } = {}) {
    const r = await ir(s, '/cart', { service: Number(servico), from: pessoa(de), to: pessoa(para), products: itens.map((i) => ({ name: i.nome.slice(0, 90), quantity: String(i.quantidade), unitary_value: (i.preco / 100).toFixed(2) })),
      volumes: [{ height: pacote.altura, width: pacote.largura, length: pacote.comprimento, weight: pacote.peso / 1000 }],
      options: { insurance_value: pacote.valor / 100, receipt: false, own_hand: false, reverse: false, non_commercial: !nota, ...(nota ? { invoice: { key: nota } } : {}), reminder: numero } }, { buscar, prazo: 20000 });
    if (!r?.id) throw new Fora(`${N} não devolveu o número da etiqueta.`); return { externo: String(r.id), preco: reais(r.price) };
  },
  /** A volta: o cliente posta sem pagar, com um código. Lá é uma caixa por pedido, e o seguro é obrigatório. */
  async reservarVolta(s, { servico, de, para, pacote, valor, itens }, { buscar } = {}) {
    const r = await ir(s, '/cart/reverse', { service: Number(servico), new_sender_mail: de.email, new_sender_phone: de.telefone, from: pessoa(de), to: pessoa(para), insurance_value: valor / 100, package: { height: pacote.altura, width: pacote.largura, length: pacote.comprimento, weight: pacote.peso / 1000 },
      products: itens.map((i) => ({ name: i.nome.slice(0, 90), weight: i.peso / 1000, quantity: i.quantidade, unitary_value: i.preco / 100 })), options: { own_hand: false, receipt: false } }, { buscar, prazo: 20000 });
    if (!r?.id) throw new Fora(`${N} não devolveu o número da etiqueta.`); return { externo: String(r.id), preco: reais(r.price), codigo: String(r.authorization_code ?? '') };
  },
  /** Aqui o dinheiro sai da carteira. Se a resposta se perdeu, repetir não paga de novo: lá ele avisa que já foi pago. */
  async pagar(s, ids, { buscar } = {}) { try { await ir(s, '/shipment/checkout', { orders: ids }, { buscar, prazo: 30000 }); } catch (e) { if (!/já foram pagas|já foi paga/i.test(e.message)) throw e; } },
  async gerar(s, ids, { buscar } = {}) { const r = await ir(s, '/shipment/generate', { orders: ids }, { buscar, prazo: 30000 }); const ruim = Object.entries(r ?? {}).find(([k, v]) => ids.includes(k) && v?.status === false); if (ruim && !/já|gerad/i.test(ruim[1].message ?? '')) throw new Fora(`${N}: ${ruim[1].message}`); },
  async imprimir(s, ids, { buscar } = {}) { const r = await ir(s, '/shipment/print', { mode: 'private', orders: ids }, { buscar, prazo: 20000 }); if (!/^https:\/\/([\w-]+\.)*melhorenvio\.com\.br\//.test(r?.url ?? '')) throw new Fora(`${N} não devolveu a etiqueta.`); return r.url; },
  async cancelar(s, id, { buscar } = {}) { const r = await ir(s, '/shipment/cancel', { order: { id, reason_id: '2', description: 'Cancelado pela loja' } }, { buscar }); if (!r?.[id]?.canceled) throw new Fora(`${N} não cancelou: o pacote já foi postado ou a coleta já foi pedida.`, { definitivo: true }); },
  async situacao(s, ids, { buscar } = {}) { const r = await ir(s, '/shipment/tracking', { orders: ids }, { buscar }); return Object.fromEntries(ids.flatMap((id) => { const x = r?.[id]; return x ? [[id, { pago: Boolean(x.paid_at), gerado: Boolean(x.generated_at), postado: Boolean(x.posted_at), entregue: Boolean(x.delivered_at), cancelado: Boolean(x.canceled_at || x.expired_at), rastreio: x.tracking || '', codigo: String(x.authorization_code ?? '') }]] : []; })); },
};
