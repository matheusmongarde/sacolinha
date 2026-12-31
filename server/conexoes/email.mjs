import nodemailer from 'nodemailer';
import { Fora } from './chamar.mjs';

const CONHECIDOS = { 'gmail.com': 'smtp.gmail.com', 'googlemail.com': 'smtp.gmail.com', 'yahoo.com': 'smtp.mail.yahoo.com', 'yahoo.com.br': 'smtp.mail.yahoo.com', 'icloud.com': 'smtp.mail.me.com', 'me.com': 'smtp.mail.me.com' };
const daqui = (h) => ['localhost', '127.0.0.1', '::1'].includes(h);
/** Sempre com a conexão protegida: a senha do e-mail não sai em aberto. Só dispensa quando o servidor é este mesmo computador. */
const abrir = (s, criar = nodemailer.createTransport) => criar({ host: s.servidor, port: Number(s.porta), secure: Number(s.porta) === 465, requireTLS: !daqui(s.servidor), auth: { user: s.usuario || s.endereco, pass: s.senha }, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000 });
function erro(e, servidor) {
  if (e.code === 'EAUTH') return new Fora(/gmail|yahoo|mail\.me/.test(servidor) ? 'O e-mail não aceitou a senha. Aqui vai a senha de app, não a senha normal.' : 'O e-mail não aceitou o usuário ou a senha.', { definitivo: true });
  if (e.code === 'EENVELOPE' && e.responseCode >= 500) return new Fora('O endereço de quem ia receber não existe ou foi recusado.', { definitivo: true });
  if (e.responseCode >= 500) return new Fora('O servidor de e-mail recusou a mensagem.', { definitivo: true });
  if (e.code === 'EDNS' || e.code === 'ENOTFOUND') return new Fora(`Não achei o servidor ${servidor}. Confira o nome.`, { definitivo: true });
  return new Fora('O servidor de e-mail não respondeu.');
}

export default {
  id: 'email', tipo: 'aviso', nome: 'E-mail da loja', faz: 'Avisa o cliente e abre a área dele', ajuda: 'https://myaccount.google.com/apppasswords', ajudaNome: 'Criar senha de app no Gmail',
  campos: [
    { id: 'endereco', nome: 'E-mail', dica: 'loja@gmail.com', aberto: true, formato: /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/, erro: 'Confira o e-mail.' },
    { id: 'senha', nome: 'Senha', dica: 'No Gmail, é a senha de app', segredo: true, calado: true, inteiro: true },
    { id: 'servidor', nome: 'Servidor de envio (SMTP)', dica: 'Gmail, Yahoo e iCloud eu acho sozinho', aberto: true, opcional: true, formato: /^[\w.-]+$/, erro: 'O servidor é um endereço como smtp.hostinger.com.' },
    { id: 'porta', nome: 'Porta', dica: 'Acho sozinho', aberto: true, opcional: true, formato: /^\d{2,5}$/, erro: 'A porta é um número, como 465.' },
    { id: 'usuario', nome: 'Usuário', dica: 'Só se for diferente do e-mail', aberto: true, opcional: true },
  ],
  /** Descobre servidor e porta que a pessoa não disse, e devolve o que funcionou. */
  async testar(s, { postar } = {}) {
    const servidor = s.servidor || CONHECIDOS[s.endereco.split('@')[1].toLowerCase()]; if (!servidor) throw new Fora('Escreva o servidor de envio. Quem hospeda o seu e-mail informa, e costuma ser smtp e o nome da empresa.', { definitivo: true });
    const senha = CONHECIDOS[s.endereco.split('@')[1].toLowerCase()] ? s.senha.replace(/\s/g, '') : s.senha; let ultimo;
    for (const porta of s.porta ? [s.porta] : ['465', '587']) {
      const pronto = { ...s, senha, servidor, porta }; const t = abrir(pronto, postar);
      try { await t.verify(); return { teste: false, segredos: pronto }; } catch (e) { ultimo = erro(e, servidor); if (e.code === 'EAUTH') break; } finally { t.close(); }
    }
    throw ultimo;
  },
  async mandar(s, m, { postar } = {}) {
    const t = abrir(s, postar);
    try { await t.sendMail({ from: { name: m.loja, address: s.endereco }, to: m.para, replyTo: m.responder || undefined, subject: m.assunto, html: m.html, text: m.texto, messageId: m.id ? `<${m.id}@${s.endereco.split('@')[1]}>` : undefined, disableFileAccess: true, disableUrlAccess: true }); } catch (e) { throw erro(e, s.servidor); } finally { t.close(); }
  },
};
