import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { Aviso, texto } from './erro.mjs';

const scrypt = promisify(crypto.scrypt);
const DIAS = 30;
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

export async function embaralhar(senha) {
  if (typeof senha !== 'string' || senha.length < 8) throw new Aviso('A senha precisa de 8 letras ou mais.');
  if (senha.length > 200) throw new Aviso('A senha é longa demais.');
  const sal = crypto.randomBytes(16);
  return `${sal.toString('hex')}:${(await scrypt(senha, sal, 64)).toString('hex')}`;
}
// Quando o e-mail não existe, confere contra esta: o tempo de resposta não entrega quais e-mails têm conta.
const NINGUEM = `${'00'.repeat(16)}:${'00'.repeat(64)}`;
async function confere(senha, guardada) {
  const [sal, h] = (guardada || NINGUEM).split(':').map((x) => Buffer.from(x, 'hex'));
  const igual = crypto.timingSafeEqual(await scrypt(String(senha).slice(0, 200), sal, 64), h);
  return Boolean(guardada) && igual;
}

export const emailDeConta = (v) => {
  const e = texto(v, 160, 'E-mail', true).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Aviso('Esse e-mail não parece certo.');
  return e;
};

export function contas(banco) {
  // Código que só aparece no terminal de quem instalou. Sem ele, o primeiro que achasse o endereço viraria dono da loja.
  const temConta = () => Boolean(banco.um('SELECT 1 FROM contas LIMIT 1'));
  const codigo = temConta() ? null : crypto.randomBytes(5).toString('hex');
  const abrir = (id) => {
    const segredo = crypto.randomBytes(32).toString('base64url');
    banco.faz('DELETE FROM sessoes WHERE expira < ?', Date.now());
    banco.faz('INSERT INTO sessoes (hash, conta_id, expira) VALUES (?, ?, ?)', sha(segredo), id, Date.now() + DIAS * 864e5);
    return segredo;
  };
  return {
    temConta, codigo, dias: DIAS,
    codigoConfere: (c) => !temConta() && typeof c === 'string' && crypto.timingSafeEqual(Buffer.from(sha(c.trim())), Buffer.from(sha(codigo || ''))),
    async criar({ nome, email: e, senha }) {
      const n = texto(nome, 80, 'Seu nome', true); const m = emailDeConta(e); const s = await embaralhar(senha);
      return banco.junto(() => {
        if (temConta()) throw new Aviso('Esta loja já tem dono. Entre com a sua conta.', 409);
        return abrir(banco.faz('INSERT INTO contas (nome, email, senha, criada_em) VALUES (?, ?, ?, ?)', n, m, s, Date.now()).lastInsertRowid);
      });
    },
    async entrar(e, senha) {
      const c = banco.um('SELECT id, senha FROM contas WHERE email = ? AND ativa = 1', String(e || '').trim().toLowerCase());
      if (!(await confere(senha ?? '', c?.senha))) throw new Aviso('E-mail ou senha errados.', 401);
      return abrir(c.id);
    },
    /** `cargo`: null é o dono, que pode tudo. */
    quem(segredo) {
      const c = segredo && banco.um('SELECT c.id, c.nome, c.email, c.cargo_id, g.nome AS cargo, g.cor, g.pode FROM sessoes s JOIN contas c ON c.id = s.conta_id LEFT JOIN cargos g ON g.id = c.cargo_id WHERE s.hash = ? AND s.expira > ? AND c.ativa = 1', sha(segredo), Date.now()); if (!c || (c.cargo_id !== null && !c.pode)) return undefined;
      return { id: c.id, nome: c.nome, email: c.email, cargo: c.cargo_id === null ? null : { id: c.cargo_id, nome: c.cargo, cor: c.cor, ...JSON.parse(c.pode) } };
    },
    /** Só a loja de teste usa: quem tem o código do terminal entra como dono, sem senha. */
    entrarComoDono: () => abrir(banco.um('SELECT id FROM contas WHERE cargo_id IS NULL ORDER BY id LIMIT 1').id),
    sair: (segredo) => banco.faz('DELETE FROM sessoes WHERE hash = ?', sha(segredo)),
    /** Existe conta ativa com este e-mail? Só quem manda o código usa: a tela nunca fica sabendo. */
    tem: (e) => Boolean(banco.um('SELECT 1 FROM contas WHERE email = ? AND ativa = 1', e)),
    /** Esqueceu a senha e provou que o e-mail é dela: troca, derruba quem estava dentro e já entra. `provar` só roda com a senha nova aceita, para uma senha curta não gastar o código. */
    async senhaPeloEmail(e, nova, provar) {
      const s = await embaralhar(nova); provar(); const c = banco.um('SELECT id FROM contas WHERE email = ? AND ativa = 1', e); if (!c) throw new Aviso('Esse código não vale. Confira ou peça outro.', 401);
      return banco.junto(() => { banco.faz('UPDATE contas SET senha = ? WHERE id = ?', s, c.id); banco.faz('DELETE FROM sessoes WHERE conta_id = ?', c.id); return abrir(c.id); });
    },
    async trocarSenha(id, atual, nova, segredo) {
      const c = banco.um('SELECT senha FROM contas WHERE id = ?', id);
      if (!(await confere(atual ?? '', c?.senha))) throw new Aviso('A senha atual está errada.');
      const s = await embaralhar(nova);
      banco.junto(() => {
        banco.faz('UPDATE contas SET senha = ? WHERE id = ?', s, id);
        banco.faz('DELETE FROM sessoes WHERE conta_id = ? AND hash <> ?', id, sha(segredo));
      });
    },
  };
}
