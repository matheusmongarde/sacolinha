import { chamar, Fora } from './chamar.mjs';
import { arrumarEndereco } from './endereco.mjs';

async function pedir(s, caminho, { metodo = 'GET', corpo, buscar, cab } = {}) {
  try { return await chamar('O PomboFlow', `${s.endereco}/api/v1${caminho}`, { metodo, buscar, prazo: 20000, cab: { authorization: `Bearer ${s.chave}`, 'content-type': 'application/json', ...cab }, corpo: corpo && JSON.stringify(corpo) }); } catch (e) {
    if (e.corpo?.name === 'restricted_api_key') throw new Fora('Essa chave não faz tudo que a loja precisa. No PomboFlow, crie uma com permissão total.', { definitivo: true });
    if (e.corpo?.message && e.status !== 401 && e.status < 500 && e.status !== 429) throw Object.assign(new Fora(`O PomboFlow recusou: ${String(e.corpo.message).slice(0, 200)}`, { status: e.status, definitivo: true, corpo: e.corpo })); throw e;
  }
}

/** O PomboFlow de quem tem a loja: manda os e-mails e guarda quem comprou como contato. */
export default {
  id: 'pomboflow', tipo: 'aviso', nome: 'PomboFlow', faz: 'Manda os e-mails e guarda quem comprou', ajuda: 'https://github.com/matheusmongarde/pomboflow', ajudaNome: 'Baixar o PomboFlow',
  campos: [
    { id: 'endereco', nome: 'Endereço do PomboFlow', dica: 'https://email.sualoja.com.br', aberto: true },
    { id: 'chave', nome: 'Chave da API', dica: 'Começa com ct_', segredo: true, formato: /^ct_\S{10,}$/, erro: 'A chave do PomboFlow começa com ct_. Copie de novo.' },
    { id: 'remetente', nome: 'E-mail que aparece para o cliente', dica: 'Vazio usa o principal do PomboFlow', aberto: true, opcional: true, formato: /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/, erro: 'Confira o e-mail do remetente.' },
    { id: 'emails', nome: 'Os e-mails da loja', aberto: true, escolhas: [['sim', 'Saem por ele'], ['nao', 'Só guardar os contatos']] },
  ],
  async testar(s, { buscar }) {
    const pronto = { ...s, endereco: arrumarEndereco(s.endereco, 'PomboFlow').origin }; const r = await pedir(pronto, '/senders', { buscar }); if (!Array.isArray(r?.data)) throw new Fora('Nesse endereço não tem um PomboFlow. Confira se é o que aparece no navegador.', { definitivo: true });
    // Um envio vazio nunca sai: serve só para saber se a chave pode enviar.
    try { await pedir(pronto, '/emails', { buscar, metodo: 'POST', corpo: { to: [] } }); } catch (e) { if (!e.status || e.status === 401 || e.status >= 500 || e.corpo?.name === 'restricted_api_key') throw e; }
    const de = pronto.remetente ? r.data.find((x) => x.email.toLowerCase() === pronto.remetente.toLowerCase()) : r.data.find((x) => x.default) ?? r.data[0];
    if (!de && pronto.emails !== 'nao') throw new Fora(pronto.remetente ? `O PomboFlow não tem o remetente ${pronto.remetente}. Crie ele lá em Conexões.` : 'O PomboFlow ainda não tem nenhum remetente. Crie um lá em Conexões.', { definitivo: true });
    return { teste: de?.type === 'practice' && pronto.emails !== 'nao', recado: de?.type === 'practice' ? 'O PomboFlow está no modo treino: nenhum e-mail chega de verdade ao cliente.' : '', segredos: { ...pronto, ...(de ? { remetente: de.email } : {}) } };
  },
  async mandar(s, m, { buscar } = {}) {
    const nome = m.loja.replace(/[<>",;\r\n]/g, ' ').trim();
    try { await pedir(s, '/emails', { buscar, metodo: 'POST', cab: m.id ? { 'idempotency-key': m.id } : {}, corpo: { from: `${nome} <${s.remetente}>`, to: [m.para], ...(m.responder ? { reply_to: m.responder } : {}), subject: m.assunto, html: m.html, text: m.texto } }); } catch (e) { if (e.corpo?.name !== 'invalid_idempotent_request') throw e; } // já tinha saído na primeira tentativa
  },
  achar: async (s, email, o) => (await pedir(s, `/contacts?limit=20&search=${encodeURIComponent(email)}`, o))?.data?.find((c) => c.email?.toLowerCase() === email) ?? null,
  criar: (s, corpo, o) => pedir(s, '/contacts', { ...o, metodo: 'POST', corpo }), mudar: (s, id, corpo, o) => pedir(s, `/contacts/${encodeURIComponent(id)}`, { ...o, metodo: 'PATCH', corpo }),
};
