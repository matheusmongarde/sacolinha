import { chamar, Fora } from './chamar.mjs';
import { arrumarEndereco } from './endereco.mjs';

const ANTIGO = 'Esse ZapFlow ainda não conversa com a loja. Atualize ele para a versão mais nova e tente de novo.';
async function pedir(s, caminho, { metodo = 'GET', corpo, buscar, prazo = 12000 } = {}) {
  try { return await chamar('O ZapFlow', `${s.endereco.split('?')[0]}/api/v1/store${caminho}`, { metodo, buscar, prazo, cab: { authorization: `Bearer ${s.chave}`, 'content-type': 'application/json', ...(s.unidade ? { 'x-zapflow-unidade': s.unidade } : {}) }, corpo: corpo && JSON.stringify(corpo) }); } catch (e) {
    if (e.corpo?.code === 'KEY_SCOPE') throw new Fora('Essa chave só lê. No ZapFlow, crie uma chave do tipo Loja online.', { definitivo: true });
    if (e.status === 404 && !e.corpo?.error) throw new Fora(ANTIGO, { definitivo: true });
    if (e.status === 400 && e.corpo?.error) throw new Fora(`O ZapFlow recusou: ${String(e.corpo.error).slice(0, 200)}`, { definitivo: true }); throw e;
  }
}

/** O ZapFlow de quem tem a loja. A loja manda o pedido e os avisos, e pergunta o que a equipe mexeu por lá. */
export default {
  id: 'zapflow', tipo: 'atender', nome: 'ZapFlow', faz: 'Leva cliente e pedido para o seu WhatsApp', ajuda: 'https://github.com/matheusmongarde/zapflow', ajudaNome: 'Baixar o ZapFlow',
  campos: [
    { id: 'endereco', nome: 'Endereço do ZapFlow', dica: 'http://localhost:4180', aberto: true },
    { id: 'chave', nome: 'Chave da loja', dica: 'Começa com zf_', segredo: true, formato: /^zf_[0-9a-f]{20,}$/i, erro: 'A chave do ZapFlow começa com zf_. Copie de novo.' },
  ],
  async testar(s, { buscar }) {
    const u = arrumarEndereco(s.endereco, 'ZapFlow'); const unidade = u.searchParams.get('u') ?? ''; const pronto = { ...s, endereco: u.origin + (unidade ? `?u=${encodeURIComponent(unidade)}` : ''), unidade };
    const r = await pedir(pronto, '', { buscar }); if (r?.store !== true) throw new Fora(ANTIGO, { definitivo: true });
    return { segredos: pronto, recado: r.whatsapp ? '' : 'O WhatsApp do ZapFlow está desligado. Os pedidos chegam, e os avisos esperam ele voltar.' };
  },
  pedido: (s, n, corpo, o) => pedir(s, `/orders/${n}`, { ...o, metodo: 'PUT', corpo }),
  sacola: (s, n, corpo, o) => pedir(s, `/carts/${n}`, { ...o, metodo: 'PUT', corpo }),
  produtos: (s, corpo, o) => pedir(s, '/catalog', { ...o, metodo: 'PUT', corpo, prazo: 30000 }),
  /** Fica com a pergunta aberta: o que venderem lá chega aqui na hora, sem a loja abrir porta nenhuma. */
  ordens: (s, { loja, espera }, o) => pedir(s, `/commands?${new URLSearchParams({ store: loja, wait: espera })}`, { ...o, prazo: (espera + 10) * 1000 }).then((r) => r?.commands ?? []),
  responder: (s, id, corpo, o) => pedir(s, `/commands/${id}`, { ...o, metodo: 'POST', corpo }),
  /** De quem é a conversa lá. Quem está esperando é uma pessoa com o botão clicado: não demora. */
  quem: (s, corpo, o) => pedir(s, '/conversations', { ...o, metodo: 'POST', corpo, prazo: 5000 }).then((r) => r?.contact_id ?? ''),
  mudados: (s, { loja, nome, site }, o) => pedir(s, `/orders?${new URLSearchParams({ store: loja, name: nome, url: site })}`, o).then((r) => r?.orders ?? []),
  /** O WhatsApp pode demorar para responder: a mensagem sai com calma, no ritmo do ZapFlow. */
  async avisar(s, corpo, o) { const r = await pedir(s, '/messages', { ...o, metodo: 'POST', corpo, prazo: 60000 }); if (!r?.sent) throw new Fora(`O aviso não saiu pelo WhatsApp. ${String(r?.reason ?? '').slice(0, 160)}`.trim()); return r; },
  conversa: (s, contato = '', texto = '') => { const u = new URL(s.endereco); u.pathname = '/'; u.searchParams.set('tab', 'inbox'); if (contato) u.searchParams.set('conversa', contato); if (texto) u.hash = new URLSearchParams({ texto }).toString(); return u.href; },
};
