import { escrever } from '../compartilhado/recado.mjs';
import { montarDaLoja } from './avisos.mjs';
import { cupomVale } from './cupons.mjs';
import { Aviso, texto } from './erro.mjs';

const DIA = 864e5; const MOTIVO = { hora: 'Hora de voltar', sumiu: 'Sumiu', primeira: 'Primeira compra', ritmo: 'Agradecimento' };
/** Uma mensagem para um grupo de clientes, com o nome e o produto de cada um. */
export function criarRecados(banco, avisos, tarefas, busca, clube, { agora = Date.now } = {}) {
  const calado = (email) => Boolean(banco.um('SELECT 1 FROM silencio WHERE email = ?', email)); const recente = (tel) => Boolean(banco.um('SELECT 1 FROM conversas WHERE telefone = ? AND quando > ?', tel, agora() - 14 * DIA));
  /** Quem recebe: fica de fora quem não tem e-mail, quem pediu para parar e quem já foi chamado há menos de 14 dias. */
  function separar(filtro) {
    if (!Object.hasOwn(MOTIVO, filtro ?? '')) throw new Aviso('Escolha para quem escrever.'); const l = busca.clientes({ filtro, ordem: 'chamar' }, { por: 50000 }).clientes; const vistos = new Set(); const vai = []; const fora = { semEmail: 0, parou: 0, chamados: 0 };
    for (const c of l) { const e = c.email.toLowerCase(); if (recente(c.telefone)) fora.chamados += 1; else if (!e) fora.semEmail += 1; else if (calado(e)) fora.parou += 1; else if (!vistos.has(e)) { vistos.add(e); vai.push(c); } }
    return { total: l.length, vai, fora };
  }
  const doDia = (codigo) => { if (!codigo) return null; const c = cupomVale(banco, codigo, 1e9); if (!c) throw new Aviso('Esse cupom não vale mais. Escolha outro.', 409); return c; };
  /** O e-mail de uma pessoa, montado na hora de sair: preço, estoque e cupom são os de agora. */
  function carta(r, tel) {
    const p = banco.um("SELECT nome, email, codigo FROM pedidos WHERE telefone = ? AND telefone <> '' AND email <> '' ORDER BY pago_em IS NULL, id DESC LIMIT 1", tel); if (!p || calado(p.email)) return null; const cupom = r.cupom ? cupomVale(banco, r.cupom, 1e9) : null; if (r.cupom && !cupom) return null;
    const i = busca.daLeva(tel); const [primeiro, ...resto] = escrever(r.texto, { nome: p.nome, produto: i?.nome, cupom }).split('\n'); const caminho = `${i ? `/p/${i.slug}` : '/'}${cupom ? `?cupom=${cupom.codigo}` : ''}`;
    return { para: p.email, ...montarDaLoja(banco.loja(), '', { itens: i ? [{ ...i, opcao: '', quantidade: 1 }] : [], caminho, parar: `/parar/${p.codigo}` }, { base: avisos.base(), recado: resto.join('\n').trim(), modo: { titulo: () => escrever(r.assunto, { nome: p.nome, produto: i?.nome }), texto: () => primeiro, botao: i ? 'Ver o produto' : 'Ver a loja' } }) };
  }
  tarefas.ensinar('email-recado', async ({ recado, telefone }, { id }) => { const r = banco.um('SELECT * FROM recados WHERE id = ?', recado); const c = r && carta(r, telefone); if (c) await avisos.mandar({ id: `recado-${id}`, ...c }); });
  /** O convite do clube leva a conta da própria pessoa: quanto ela teria economizado por mês. */
  const reais = (v) => (v / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  tarefas.ensinar('email-convite', async ({ email, poupa }, { id }) => {
    const l = banco.loja(); const p = banco.um('SELECT nome, codigo FROM pedidos WHERE email = ? ORDER BY pago_em IS NULL, id DESC LIMIT 1', email); if (!p || !l.clube.liga || calado(email) || clube.convidar().lista.every((x) => x.email !== email)) return;
    await avisos.mandar({ id: `convite-${id}`, para: email, ...montarDaLoja(l, '', { itens: [], caminho: '/clube', parar: `/parar/${p.codigo}` }, { base: avisos.base(), recado: `O ${l.clube.nome} custa ${reais(l.clube.preco)} por mês, e você pula ou cancela quando quiser.`, modo: { titulo: () => `${p.nome.split(' ')[0]}, você já podia ter economizado`, texto: () => `Pelas suas compras dos últimos 3 meses, você teria economizado cerca de ${reais(poupa)} por mês no nosso clube.`, botao: 'Ver o clube' } }) });
  });
  return {
    convidar(por) {
      if (!avisos.pronto()) throw new Aviso('A loja ainda não conectou o e-mail dela.', 409); const l = clube.convidar().lista.filter((x) => !x.parou && !x.chamado); if (!l.length) throw new Aviso('Não sobrou ninguém para convidar.', 409);
      return banco.junto(() => { l.forEach((x, i) => { if (x.telefone) banco.faz("INSERT INTO conversas (telefone, por, motivo, quando, como) VALUES (?,?,'Convite do clube',?,'email')", x.telefone, por, agora()); tarefas.por('email-convite', { email: x.email, poupa: x.poupa }, { unica: `convite-${x.email}-${agora()}`, em: i * 3000 }); }); return { foram: l.length }; });
    },
    conta(filtro) { const { total, vai, fora } = separar(filtro); return { total, vai: vai.length, ...fora }; },
    enviar(d, por) {
      if (!avisos.pronto()) throw new Aviso('A loja ainda não conectou o e-mail dela.', 409); const assunto = texto(d.assunto, 90, 'Assunto', true); const t = texto(d.texto, 1500, 'Mensagem', true); const cupom = doDia(d.cupom);
      return banco.junto(() => {
        const { vai } = separar(d.filtro); if (!vai.length) throw new Aviso('Não sobrou ninguém para receber: todos já foram chamados, pararam os e-mails ou não têm e-mail.', 409);
        const id = Number(banco.faz('INSERT INTO recados (filtro, assunto, texto, cupom, por, quando) VALUES (?,?,?,?,?,?)', d.filtro, assunto, t, cupom?.codigo ?? '', por, agora()).lastInsertRowid);
        // Sai aos poucos: muito e-mail no mesmo segundo é o que faz o provedor barrar a loja.
        vai.forEach((c, i) => { banco.faz("INSERT INTO conversas (telefone, por, motivo, quando, como) VALUES (?,?,?,?,'email')", c.telefone, por, MOTIVO[d.filtro], agora()); tarefas.por('email-recado', { recado: id, telefone: c.telefone }, { unica: `recado-${id}-${c.telefone}`, em: i * 3000 }); });
        return { foram: vai.length };
      });
    },
  };
}
