import { Aviso, texto } from './erro.mjs';
import { fotoVale, limparFoto } from './fotos.mjs';
import { temTroca } from './trocas.mjs';
import { criarVale, valeBonito } from './vales.mjs';

/** O crédito por foto só vale numa compra que o pague. Sem valor escolhido, a compra precisa ser de 5 vezes o prêmio. O que foi pago com crédito e o frete não contam. */
export const premioDe = (l, p) => (p.total - (p.devolvido ?? 0) - p.frete >= (l.avaliar.minimo ?? l.avaliar.premio * 5) ? l.avaliar.premio : 0);

/** "Ana Lima" vira "Ana L.": quem lê sabe que é gente, e ninguém fica exposto. */
const curto = (n) => { const p = n.trim().split(/\s+/); return p.length > 1 ? `${p[0]} ${p.at(-1)[0].toUpperCase()}.` : p[0]; };
const publica = (a) => ({ id: a.id, nota: a.nota, texto: a.texto, fotos: JSON.parse(a.fotos).filter((f) => typeof f === 'string'), nome: a.nome, opcao: a.opcao, resposta: a.resposta, quando: a.criada });
/** Só avalia quem comprou e recebeu. É o pedido que prova, não o que a pessoa escreve. */
export function criarAvaliacoes(banco, avisos, tarefas, { agora = Date.now } = {}) {
  const doPedido = (p) => (p.etapa !== 'entregue' || p.pagamento === 'troca' ? [] : banco.todos('SELECT MIN(i.id) AS id, i.produto_id AS produto, i.nome, i.opcao, i.foto, i.fundo FROM pedido_itens i JOIN produtos x ON x.id = i.produto_id WHERE i.pedido_id = ? GROUP BY i.produto_id ORDER BY 1', p.id).map((i) => { const a = banco.um('SELECT * FROM avaliacoes WHERE pedido_id = ? AND produto_id = ?', p.id, i.produto); return { ...i, dada: a ? { nota: a.nota, texto: a.texto, fotos: JSON.parse(a.fotos) } : null }; }));
  /** Quem recebeu nos últimos 45 dias e não contou o que achou: um pedido por pessoa, o mais novo. */
  const calados = () => { const l = banco.loja(); const t = agora(); return banco.todos(`SELECT p.id, p.codigo, p.nome, p.telefone, p.email, MAX(s.quando) AS chegou, (SELECT MAX(v.quando) FROM conversas v WHERE v.telefone = p.telefone AND v.motivo = 'Pediu avaliação') AS pediu, EXISTS (SELECT 1 FROM silencio z WHERE z.email = p.email) AS parou, (SELECT foto FROM pedido_itens i WHERE i.pedido_id = p.id ORDER BY i.id LIMIT 1) AS foto, (SELECT fundo FROM pedido_itens i WHERE i.pedido_id = p.id ORDER BY i.id LIMIT 1) AS fundo, (SELECT nome FROM pedido_itens i WHERE i.pedido_id = p.id ORDER BY i.id LIMIT 1) AS produto
    FROM pedidos p JOIN pedido_passos s ON s.pedido_id = p.id AND s.passo = 'entregue' WHERE p.etapa = 'entregue' AND p.teste = 0 AND p.pagamento <> 'troca' AND p.telefone <> '' AND s.quando BETWEEN ? AND ? AND NOT EXISTS (SELECT 1 FROM avaliacoes a JOIN pedidos q ON q.id = a.pedido_id WHERE q.telefone = p.telefone AND a.criada > ?) AND NOT EXISTS (SELECT 1 FROM trocas t WHERE t.pedido_id = p.id) GROUP BY p.telefone ORDER BY pediu IS NOT NULL, chegou DESC`, t - 45 * 864e5, t - Math.min(l.avaliar.dias, 15) * 864e5, t - 45 * 864e5).map((x) => ({ ...x, parou: Boolean(x.parou) })); };
  const vai = (x) => x.email && !x.parou && !x.pediu;
  return {
    calados: () => { const l = calados(); return { total: l.length, vai: l.filter(vai).length, lista: l }; },
    /** Pede a opinião por e-mail a quem ainda não contou. Cada pedido é pedido assim uma vez só. */
    pedir(por) {
      if (!banco.loja().avaliar.liga) throw new Aviso('A loja não está recebendo avaliações agora.', 409); if (!avisos.pronto()) throw new Aviso('A loja ainda não conectou o e-mail dela.', 409); const l = calados().filter(vai); if (!l.length) throw new Aviso('Não sobrou ninguém para pedir.', 409);
      return banco.junto(() => { let foram = 0; for (const x of l) if (tarefas.por('email', { id: x.id, tipo: 'avaliar' }, { unica: `pedir-avaliar-${x.id}`, em: foram * 3000 })) { foram += 1; banco.faz("INSERT INTO conversas (telefone, por, motivo, quando, como) VALUES (?,?,'Pediu avaliação',?,'email')", x.telefone, por, agora()); } return { foram }; });
    },
    doPedido,
    /** Devolve o crédito, se a loja dá um por foto. Ele não depende da nota: comprar elogio engana quem lê. */
    dar(p, d) {
      const l = banco.loja(); if (!l.avaliar.liga) throw new Aviso('A loja não está recebendo avaliações agora.', 409); const i = doPedido(p).find((x) => x.produto === d.produto); if (!i) throw new Aviso('Dá para avaliar depois que o pedido chegar.', 409);
      const nota = d.nota; if (!Number.isInteger(nota) || nota < 1 || nota > 5) throw new Aviso('Escolha de 1 a 5 estrelas.'); const escrito = texto(d.texto, 1000, 'O que você achou'); const fotos = [...new Set(Array.isArray(d.fotos) ? d.fotos : [])]; if (fotos.length > 5) throw new Aviso('Mande até 5 fotos.'); if (!fotos.every((f) => fotoVale(f))) throw new Aviso('Uma das fotos não chegou. Mande de novo.');
      const antes = banco.um('SELECT * FROM avaliacoes WHERE pedido_id = ? AND produto_id = ?', p.id, i.produto); const estado = l.avaliar.sozinha && !p.teste && antes?.estado !== 'escondida' ? 'publicada' : 'nova'; // a loja tirou: quem escreveu pode mudar, e a loja lê antes de voltar
      const vale = banco.junto(() => {
        banco.faz('INSERT INTO avaliacoes (pedido_id, produto_id, nota, texto, fotos, nome, opcao, estado, criada) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT (pedido_id, produto_id) DO UPDATE SET nota = excluded.nota, texto = excluded.texto, fotos = excluded.fotos, estado = excluded.estado, criada = excluded.criada', p.id, i.produto, nota, escrito, JSON.stringify(fotos), curto(p.nome), i.opcao, estado, agora());
        if (!fotos.length || !premioDe(l, p) || temTroca(banco, p.id, true) || banco.um('SELECT 1 FROM avaliacoes WHERE pedido_id = ? AND premio = 1', p.id)) return null; banco.faz('UPDATE avaliacoes SET premio = 1 WHERE pedido_id = ? AND produto_id = ?', p.id, i.produto); return criarVale(banco, { email: p.email, valor: l.avaliar.premio, motivo: `Avaliação do pedido ${p.id}`, teste: p.teste, pedido: p.id, porque: 'foto' });
      });
      for (const f of antes ? JSON.parse(antes.fotos) : []) limparFoto(banco, f); return { credito: vale ? { codigo: valeBonito(vale.codigo), valor: l.avaliar.premio } : null };
    },
    resumo: () => new Map(banco.todos("SELECT produto_id AS p, AVG(nota) AS media, COUNT(*) AS total, SUM(nota = 1) AS n1, SUM(nota = 2) AS n2, SUM(nota = 3) AS n3, SUM(nota = 4) AS n4, SUM(nota = 5) AS n5 FROM avaliacoes WHERE estado = 'publicada' GROUP BY produto_id").map((x) => [x.p, { media: Math.round(x.media * 10) / 10, total: x.total, notas: [x.n1, x.n2, x.n3, x.n4, x.n5] }])),
    doProduto: (id) => banco.todos("SELECT * FROM avaliacoes WHERE produto_id = ? AND estado = 'publicada' ORDER BY fotos <> '[]' DESC, criada DESC LIMIT 100", id).map(publica),
    listar: () => banco.todos('SELECT a.*, p.nome AS produto_nome, d.nome AS cliente, d.telefone, d.teste, (SELECT arquivo FROM fotos f WHERE f.produto_id = a.produto_id ORDER BY ordem LIMIT 1) AS foto, (SELECT fundo FROM fotos f WHERE f.produto_id = a.produto_id ORDER BY ordem LIMIT 1) AS fundo FROM avaliacoes a JOIN produtos p ON p.id = a.produto_id JOIN pedidos d ON d.id = a.pedido_id ORDER BY a.criada DESC LIMIT 500').map((a) => ({ ...publica(a), estado: a.estado, pedido: a.pedido_id, produto: a.produto_id, produtoNome: a.produto_nome, foto: a.foto, fundo: a.fundo, cliente: a.cliente, telefone: a.telefone, teste: Boolean(a.teste) })),
    mudar(id, d) {
      const a = banco.um('SELECT a.*, p.teste FROM avaliacoes a JOIN pedidos p ON p.id = a.pedido_id WHERE a.id = ?', id); if (!a) throw new Aviso('Essa avaliação não existe.', 404); const estado = d.estado ?? a.estado; if (!['nova', 'publicada', 'escondida'].includes(estado)) throw new Aviso('Não conheço essa situação.'); if (d.vista !== undefined && d.vista !== a.criada) throw new Aviso('O cliente mudou esta avaliação agora. Leia de novo antes de publicar.', 409); if (estado === 'publicada' && a.teste) throw new Aviso('Esta veio de um pedido de teste e não pode aparecer na loja.', 409);
      banco.faz('UPDATE avaliacoes SET estado = ?, resposta = ? WHERE id = ?', estado, d.resposta === undefined ? a.resposta : texto(d.resposta, 600, 'Resposta'), id);
    },
  };
}
