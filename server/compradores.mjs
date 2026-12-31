import crypto from 'node:crypto';
import { assinaturaViva } from './clube.mjs';
import { Aviso, texto } from './erro.mjs';
import { valesDe } from './vales.mjs';
import { documentoLimpo, emailLimpo, enderecoLimpo, telefoneLimpo, verPedido } from './pedidos.mjs';

const DIAS = 90; const MINUTOS = 10; const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

/** A conta de quem compra. Não tem senha: provar que o e-mail é seu abre tudo que foi comprado com ele. */
export function criarCompradores(banco, { agora = Date.now } = {}) {
  const enderecos = (e) => banco.todos('SELECT id, dados FROM enderecos WHERE email = ? ORDER BY usado_em DESC, id DESC', e).map((x) => ({ id: x.id, ...JSON.parse(x.dados) }));
  const marca = (d) => [d.cep, d.numero, d.complemento].join('|').toLowerCase();
  function guardarEndereco(email, bruto, id = null) {
    const d = enderecoLimpo(bruto); const outro = enderecos(email).find((x) => marca(x) === marca(d) && x.id !== id);
    if (outro) { if (id) throw new Aviso('Você já tem esse endereço.', 409); banco.faz('UPDATE enderecos SET dados = ?, usado_em = ? WHERE id = ?', JSON.stringify(d), agora(), outro.id); return; }
    if (id) { if (!banco.faz('UPDATE enderecos SET dados = ? WHERE id = ? AND email = ?', JSON.stringify(d), id, email).changes) throw new Aviso('Esse endereço não existe.', 404); return; }
    if (enderecos(email).length >= 20) throw new Aviso('São endereços demais. Apague algum.', 409);
    banco.faz('INSERT INTO enderecos (email, dados, usado_em) VALUES (?,?,?)', email, JSON.stringify(d), agora());
  }
  /** O código de seis números serve para mais de uma coisa. `chave` separa: o que abre as compras não troca a senha do painel. */
  const gerar = (chave) => {
    banco.faz('DELETE FROM codigos WHERE expira < ?', agora());
    const codigo = String(crypto.randomInt(1e6)).padStart(6, '0'); const sal = crypto.randomBytes(12).toString('hex');
    banco.faz('INSERT INTO codigos (email, sal, hash, vezes, expira) VALUES (?,?,?,0,?) ON CONFLICT (email) DO UPDATE SET sal = excluded.sal, hash = excluded.hash, vezes = 0, expira = excluded.expira', chave, sal, sha(sal + codigo), agora() + MINUTOS * 6e4); return codigo;
  };
  const conferir = (chave, digitado) => {
    const c = String(digitado || '').replace(/\D/g, '');
    const ok = banco.junto(() => {
      const g = banco.um('SELECT * FROM codigos WHERE email = ?', chave); if (!g || g.expira < agora() || g.vezes >= 5) return false;
      banco.faz('UPDATE codigos SET vezes = vezes + 1 WHERE email = ?', chave); // a tentativa conta mesmo errada
      if (!crypto.timingSafeEqual(Buffer.from(sha(g.sal + c)), Buffer.from(g.hash))) return false;
      banco.faz('DELETE FROM codigos WHERE email = ?', chave); return true;
    });
    if (!ok) throw new Aviso('Esse código não vale. Confira ou peça outro.', 401);
  };
  // O que muda para quem comprou. O trabalho de dentro da loja (separar, embalar) não acende emblema.
  const MUDA = "'enviado', 'chegando', 'entregue', 'devolvido', 'cancelado', 'reaberto', 'esperando', 'prazo', 'faltou', 'outro'";
  /** 'novo': comprou há pouco e ainda não abriu. 'mudou': a loja mexeu depois da última vez que a pessoa olhou. */
  function seloDe(codigo) {
    const p = banco.um('SELECT id, criado_em, visto_em FROM pedidos WHERE codigo = ?', codigo); const t = agora();
    const mudou = Math.max(banco.um(`SELECT MAX(quando) AS t FROM pedido_passos WHERE pedido_id = ? AND (passo IN (${MUDA}) OR (passo = 'pago' AND ?))`, p.id, p.visto_em ? 1 : 0).t ?? 0, banco.um('SELECT MAX(x.quando) AS t FROM troca_passos x JOIN trocas y ON y.id = x.troca_id WHERE y.pedido_id = ?', p.id).t ?? 0);
    if (mudou > (p.visto_em ?? 0) && mudou > t - 7 * 864e5) return 'mudou';
    return !p.visto_em && p.criado_em > t - 3 * 864e5 ? 'novo' : null;
  }
  return {
    dias: DIAS, gerar, conferir,
    quem: (s) => (s ? banco.um('SELECT email FROM sessoes_compra WHERE hash = ? AND expira > ?', sha(s), agora())?.email ?? null : null),
    /** Um código novo mata o anterior. Quem chama é que manda por e-mail. */
    pedir(bruto, bilhete = '-') {
      const email = emailLimpo(bruto); const codigo = gerar(`${bilhete}|${email}`);
      return { email, codigo };
    },
    entrar(bruto, digitado, bilhete = '-') {
      const email = emailLimpo(bruto); conferir(`${bilhete}|${email}`, digitado);
      const segredo = crypto.randomBytes(32).toString('base64url');
      banco.junto(() => {
        banco.faz('DELETE FROM sessoes_compra WHERE expira < ?', agora()); banco.faz('INSERT INTO sessoes_compra (hash, email, expira) VALUES (?,?,?)', sha(segredo), email, agora() + DIAS * 864e5);
        if (banco.um('SELECT 1 FROM compradores WHERE email = ?', email)) return;
        // Primeira vez: a conta já nasce com o que a pessoa usou nas compras pagas. Pedido sem pagar qualquer um abre com o e-mail de outro.
        const u = banco.um('SELECT nome, telefone, documento FROM pedidos WHERE email = ? AND pago_em IS NOT NULL ORDER BY id DESC LIMIT 1', email);
        banco.faz('INSERT INTO compradores (email, nome, telefone, documento, criado_em) VALUES (?,?,?,?,?)', email, u?.nome ?? '', u?.telefone ?? '', u?.documento ?? '', agora());
        for (const p of banco.todos('SELECT endereco FROM pedidos WHERE email = ? AND endereco IS NOT NULL AND pago_em IS NOT NULL ORDER BY id DESC LIMIT 15', email).reverse()) guardarEndereco(email, JSON.parse(p.endereco));
      });
      return segredo;
    },
    sair: (s) => banco.faz('DELETE FROM sessoes_compra WHERE hash = ?', sha(s)),
    conta(email) {
      const c = banco.um('SELECT nome, telefone, documento FROM compradores WHERE email = ?', email); if (!c) return null;
      return { email, ...c, novidades: Boolean(banco.um('SELECT 1 FROM inscritos WHERE email = ?', email)), enderecos: enderecos(email), creditos: valesDe(banco, email), pedidos: banco.todos('SELECT codigo FROM pedidos WHERE email = ? ORDER BY id DESC LIMIT 60', email).map((x) => ({ ...verPedido(banco, x.codigo), selo: seloDe(x.codigo) })) };
    },
    /** A pessoa abriu o pedido dentro da conta: o emblema sai, até ele mudar de novo. */
    viu: (email, codigo) => banco.faz('UPDATE pedidos SET visto_em = ? WHERE codigo = ? AND email = ?', agora(), codigo, email),
    salvar(email, d) {
      banco.faz('UPDATE compradores SET nome = ?, telefone = ?, documento = ? WHERE email = ?', texto(d.nome, 90, 'Seu nome', true), d.telefone ? telefoneLimpo(d.telefone) : '', documentoLimpo(d.documento), email);
      // Marcou de novo, dentro da conta dela: vale mais que o pedido antigo para parar.
      if (d.novidades && !banco.um('SELECT 1 FROM inscritos WHERE email = ?', email)) banco.faz('DELETE FROM silencio WHERE email = ?', email);
      if (d.novidades) banco.faz('INSERT INTO inscritos (email, quando) VALUES (?, ?) ON CONFLICT DO NOTHING', email, agora()); else banco.faz('DELETE FROM inscritos WHERE email = ?', email);
    },
    guardarEndereco, tirarEndereco(email, id) { banco.faz('DELETE FROM enderecos WHERE id = ? AND email = ?', id, email); },
    /** Comprou logado: o endereço e os dados desta compra já ficam para a próxima. */
    comprou(email, d, endereco) { if (endereco) guardarEndereco(email, endereco); banco.faz("UPDATE compradores SET nome = CASE nome WHEN '' THEN ? ELSE nome END, telefone = CASE telefone WHEN '' THEN ? ELSE telefone END, documento = CASE documento WHEN '' THEN ? ELSE documento END WHERE email = ?", d.nome, d.telefone, d.documento, email); },
    apagar: (email) => banco.junto(() => esquecer(banco, email)),
  };
}
/** Some a conta. Os pedidos ficam: são o registro da venda. */
export function esquecer(banco, email) { if (assinaturaViva(banco, email)) throw new Aviso('O clube ainda está cobrando. Cancele a assinatura antes de apagar.', 409); banco.faz("UPDATE assinaturas SET email = '', nome = '', dados = '{}' WHERE email = ?", email); for (const t of ['compradores', 'enderecos', 'sessoes_compra', 'inscritos', 'sacolas', 'esperas']) banco.faz(`DELETE FROM ${t} WHERE email = ?`, email); banco.faz("DELETE FROM codigos WHERE substr(email, instr(email, '|') + 1) = ?", email); }
