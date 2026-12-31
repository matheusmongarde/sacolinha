import { Aviso, texto } from '../erro.mjs';
import email from './email.mjs';
import { analytics, google, instagram, meta, tiktok } from './medir.mjs';
import melhorenvio from './melhorenvio.mjs';
import mercadopago from './mercadopago.mjs';
import pomboflow from './pomboflow.mjs';
import resend from './resend.mjs';
import sefazNota from './sefaz.mjs';
import stripe from './stripe.mjs';
import zapflow from './zapflow.mjs';

/** Para criar uma conexão nova: um arquivo aqui do lado, com o mesmo formato, e o nome dele nesta lista. */
export const CONEXOES = [mercadopago, stripe, melhorenvio, sefazNota, email, resend, zapflow, pomboflow, google, instagram, analytics, meta, tiktok];

/** Só um deles manda os e-mails da loja: ligar um desliga o outro. */
const CARTEIROS = ['email', 'resend'];

export function criarConexoes(banco, cofre, { buscar, postar, sefaz, agora, lista = CONEXOES } = {}) {
  const achar = (id) => { const c = lista.find((x) => x.id === id); if (!c) throw new Aviso('Não conheço essa conexão.', 404); return c; };
  const linha = (id) => banco.um('SELECT * FROM conexoes WHERE id = ?', id);
  const segredos = (id) => { const l = linha(id); if (!l) return null; try { return cofre.abrir(l.segredos, id); } catch { return null; } };
  const aberta = (c) => { const s = segredos(c.id); return s ? { ...c, segredos: s, teste: linha(c.id).estado === 'teste' } : null; };
  const ver = (c) => {
    const l = linha(c.id); const s = l && segredos(c.id);
    return {
      id: c.id, tipo: c.tipo, nome: c.nome, faz: c.faz, meios: c.meios, ajuda: c.ajuda, ajudaNome: c.ajudaNome, ligada: Boolean(l?.ligada && s), estado: !l ? 'nova' : s ? l.estado : 'erro', testadaEm: l?.testada_em ?? null,
      recado: l && !s ? 'Não consegui abrir as chaves guardadas. Cole de novo.' : l?.recado ?? '',
      // A chave inteira nunca volta para a tela: só o fim, para a pessoa reconhecer.
      campos: c.campos.map(({ id, nome, dica, segredo, aberto, calado, opcional, arquivo, escolhas }) => ({ arquivo, escolhas, id, nome, dica, segredo: Boolean(segredo), opcional: Boolean(opcional), guardada: Boolean(s?.[id]), valor: aberto ? s?.[id] ?? '' : '', fim: s?.[id] && !calado && !aberto ? s[id].slice(-4) : '' })),
    };
  };
  const soUm = (id) => { if (CARTEIROS.includes(id)) for (const x of CARTEIROS) if (x !== id) banco.faz('UPDATE conexoes SET ligada = 0 WHERE id = ?', x); };
  const provar = async (c, s) => {
    try { const r = await c.testar(s, { buscar, postar, sefaz, agora, loja: banco.loja() }); return { estado: r?.teste ? 'teste' : 'ok', recado: r?.recado ?? '', segredos: r?.segredos }; } catch (e) { if (e?.name !== 'Fora' && !('definitivo' in e)) console.error(e); return { estado: e.definitivo ? 'erro' : 'fora', recado: 'definitivo' in e ? e.message : `${c.nome} deu um erro que eu não esperava.` }; }
  };
  return {
    listar: () => lista.map(ver),
    async salvar(id, d) {
      const c = achar(id); const antes = segredos(id) ?? {}; const s = {};
      // Mudou para onde a chave vai? A guardada não vai junto: quem muda o endereço prova que sabe a senha.
      const igual = (x) => String(x ?? '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '').toLowerCase(); const mudouOnde = ['servidor', 'endereco'].some((k) => antes[k] && d?.[k] !== undefined && igual(d[k]) !== igual(antes[k]));
      for (const f of c.campos) {
        const t = texto(d?.[f.id], f.max ?? 400, f.nome); const v = (f.inteiro ? t : t.replace(/\s/g, '')) || ((f.aberto && d?.[f.id] !== undefined) || (f.segredo && mudouOnde) ? '' : antes[f.id]); if (!v && f.opcional) continue; if (!v) throw new Aviso(f.segredo && mudouOnde ? `O endereço mudou. Escreva de novo: ${f.nome}.` : `Preencha: ${f.nome}.`);
        if (f.formato && !f.formato.test(v)) throw new Aviso(f.erro ?? `${f.nome}: isso não parece uma chave ${c.nome === 'Stripe' ? 'da' : 'do'} ${c.nome}. Copie de novo.`); s[f.id] = v;
      }
      if (d?.prova === true) s.prova = '1'; // o dono disse que estas chaves são de teste
      const r = await provar(c, s);
      if (r.estado === 'erro') throw new Aviso(r.recado);
      // Não deu para testar: guarda, mas desligada. Ligar é só depois que a chave responder.
      banco.faz(`INSERT INTO conexoes (id, ligada, segredos, estado, recado, testada_em, mudou_em) VALUES (?,?,?,?,?,?,?)
        ON CONFLICT (id) DO UPDATE SET ligada = excluded.ligada, segredos = excluded.segredos, estado = excluded.estado, recado = excluded.recado, testada_em = excluded.testada_em, mudou_em = excluded.mudou_em`,
      id, r.estado === 'fora' ? 0 : 1, cofre.fechar(r.segredos ?? s, id), r.estado, r.recado, Date.now(), Date.now()); if (r.estado !== 'fora') soUm(id);
      return ver(c);
    },
    async testar(id) {
      const c = achar(id); const s = segredos(id); if (!s) throw new Aviso('Cole as chaves primeiro.', 409); const mudou = linha(id).mudou_em;
      const r = await provar(c, s);
      // Chave recusada desliga: melhor sumir da loja do que o cliente dar de cara com erro. Fora do ar não desliga.
      banco.faz("UPDATE conexoes SET estado = ?, recado = ?, testada_em = ?, ligada = CASE WHEN ? = 'erro' THEN 0 ELSE ligada END WHERE id = ? AND mudou_em = ?", r.estado, r.recado, Date.now(), r.estado, id, mudou);
      return ver(c);
    },
    ligar(id, sim) {
      const c = achar(id); const l = linha(id); if (!l || !segredos(id)) throw new Aviso('Cole as chaves primeiro.', 409);
      if (sim && !['ok', 'teste'].includes(l.estado)) throw new Aviso('Teste a conexão antes de ligar.', 409);
      banco.faz('UPDATE conexoes SET ligada = ? WHERE id = ?', sim ? 1 : 0, id); if (sim) soUm(id); return ver(c);
    },
    esquecer(id) {
      const c = achar(id); if (banco.um("SELECT 1 FROM pagamentos WHERE conexao = ? AND estado IN ('aberto', 'abrindo')", id)) throw new Aviso(`Tem cliente pagando pelo ${c.nome} agora. Desligue, espere os pedidos abertos terminarem e desconecte.`, 409);
      if (banco.um("SELECT 1 FROM assinaturas WHERE conexao = ? AND estado IN ('abrindo', 'aberta', 'confirmando', 'ativa', 'pausada', 'atrasada')", id)) throw new Aviso(`O ${c.nome} está cobrando o clube de alguém. Cancele essas assinaturas antes de desconectar.`, 409);
      banco.faz('DELETE FROM conexoes WHERE id = ?', id); },
    /** Para o resto da loja usar: as ligadas de um tipo, já com as chaves abertas. */
    ligadas: (tipo) => lista.filter((c) => c.tipo === tipo && linha(c.id)?.ligada).flatMap((c) => aberta(c) ?? []),
    /** Mesmo desligada: um pedido antigo ainda precisa ser conferido e devolvido por quem cobrou. */
    pegar: (id) => { const c = lista.find((x) => x.id === id); return c ? aberta(c) : null; },
    guardadas: () => banco.todos('SELECT id FROM conexoes').map((x) => x.id).filter((id) => lista.some((c) => c.id === id)),
  };
}
