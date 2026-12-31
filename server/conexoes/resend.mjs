import { chamar, Fora } from './chamar.mjs';

const RAIZ = 'https://api.resend.com'; const TESTE = 'resend.dev';
async function pedir(s, caminho, { metodo = 'GET', corpo, buscar, cab } = {}) {
  try { return await chamar('O Resend', `${RAIZ}${caminho}`, { metodo, buscar, prazo: 20000, cab: { authorization: `Bearer ${s.chave}`, 'content-type': 'application/json', 'user-agent': 'loja/1.0', ...cab }, corpo: corpo && JSON.stringify(corpo) }); } catch (e) {
    const { name, message } = e.corpo ?? {}; const erro = (t, definitivo = true) => Object.assign(new Fora(t, { status: e.status, definitivo, corpo: e.corpo }));
    if (/quota_exceeded$/.test(name ?? '')) throw erro('O limite de e-mails do seu plano no Resend acabou. Vou tentar de novo mais tarde.', false);
    if (name === 'concurrent_idempotent_requests') throw erro('O Resend ainda está mandando este e-mail.', false);
    if (/not verified/i.test(message ?? '')) throw erro('O domínio deste e-mail ainda não foi confirmado no Resend.');
    if (/testing emails/i.test(message ?? '')) throw erro('Com o endereço de teste, o Resend só entrega no seu próprio e-mail. Confirme o domínio da loja lá e troque o remetente.');
    if (message && e.status >= 400 && e.status < 500 && ![401, 429].includes(e.status) && !/api key/i.test(message)) throw erro(`O Resend recusou: ${String(message).slice(0, 200)}`); throw e;
  }
}
/** Os domínios da conta. Chave que só envia não pode ver esta lista: aí devolve null. */
async function dominios(s, buscar) {
  try { const r = await pedir(s, '/domains?limit=100', { buscar }); if (!Array.isArray(r?.data)) throw new Fora('Não entendi a resposta do Resend. Tente de novo.'); return r.data; } catch (e) { if (e.status === 401 && e.corpo?.name === 'restricted_api_key') return null; throw e; }
}

export default {
  id: 'resend', tipo: 'aviso', nome: 'Resend', faz: 'Manda os e-mails da loja', ajuda: 'https://resend.com/api-keys', ajudaNome: 'Criar a chave no Resend',
  campos: [
    { id: 'chave', nome: 'Chave da API', dica: 'Começa com re_', segredo: true, formato: /^re_\S{8,}$/, erro: 'A chave do Resend começa com re_. Copie de novo.' },
    { id: 'remetente', nome: 'E-mail que aparece para o cliente', dica: 'oi@sualoja.com.br', aberto: true, formato: /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/, erro: 'Confira o e-mail do remetente.' },
  ],
  async testar(s, { buscar }) {
    const l = await dominios(s, buscar); const meu = s.remetente.split('@')[1].toLowerCase();
    if (meu === TESTE) return { teste: true, recado: 'Este é o endereço de teste do Resend: os e-mails só chegam para você.' };
    if (!l) return { recado: 'Esta chave só envia, então não deu para conferir o domínio. Mande um aviso de teste para você em Avisos.' };
    const d = l.find((x) => x.name?.toLowerCase() === meu); if (!d) throw new Fora(`O domínio ${meu} não está no seu Resend. Adicione ele lá em Domains.`, { definitivo: true });
    if (!['verified', 'partially_verified'].includes(d.status)) throw new Fora(`O domínio ${meu} ainda não foi confirmado no Resend. Termine os passos lá em Domains e tente de novo.`, { definitivo: true });
    return {};
  },
  async mandar(s, m, { buscar } = {}) {
    const nome = m.loja.replace(/[<>",;\r\n]/g, ' ').trim();
    try { await pedir(s, '/emails', { buscar, metodo: 'POST', cab: m.id ? { 'idempotency-key': m.id } : {}, corpo: { from: `${nome} <${s.remetente}>`, to: [m.para], ...(m.responder ? { reply_to: m.responder } : {}), subject: m.assunto, html: m.html, text: m.texto } }); } catch (e) { if (e.corpo?.name !== 'invalid_idempotent_request') throw e; } // já tinha saído na primeira tentativa
  },
};
