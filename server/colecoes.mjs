import { Aviso, texto } from './erro.mjs';
import { fotoVale, limparFoto } from './fotos.mjs';
import { slugDe } from './produtos.mjs';

export const listarColecoes = (banco) => banco.todos('SELECT * FROM colecoes ORDER BY ordem, id').map((c) => ({
  id: c.id, nome: c.nome, slug: c.slug, descricao: c.descricao, foto: c.foto,
  produtos: banco.todos('SELECT produto_id FROM colecao_produtos WHERE colecao_id = ? ORDER BY ordem', c.id).map((x) => x.produto_id),
}));

export function salvarColecao(banco, id, d) {
  const nome = texto(d.nome, 40, 'Nome da coleção', true); const descricao = texto(d.descricao, 160, 'Descrição');
  const foto = d.foto || null; if (foto && !fotoVale(foto, true)) throw new Aviso('A foto não foi enviada direito. Mande de novo.');
  const produtos = [...new Set(Array.isArray(d.produtos) ? d.produtos : [])].filter((p) => Number.isInteger(p) && banco.um('SELECT 1 FROM produtos WHERE id = ?', p));
  const antes = id ? banco.um('SELECT * FROM colecoes WHERE id = ?', id) : null; if (id && !antes) throw new Aviso('Essa coleção não existe mais.', 404);
  const novo = banco.junto(() => {
    let cid = id;
    if (cid) banco.faz('UPDATE colecoes SET nome = ?, descricao = ?, foto = ?, exemplo = 0 WHERE id = ?', nome, descricao, foto, cid);
    else {
      const base = slugDe(nome); let slug = base; for (let n = 2; banco.um('SELECT 1 FROM colecoes WHERE slug = ?', slug); n += 1) slug = `${base}-${n}`;
      cid = Number(banco.faz('INSERT INTO colecoes (nome, slug, descricao, foto, ordem, criado_em) VALUES (?,?,?,?,(SELECT COALESCE(MAX(ordem), 0) + 1 FROM colecoes),?)', nome, slug, descricao, foto, Date.now()).lastInsertRowid);
    }
    banco.faz('DELETE FROM colecao_produtos WHERE colecao_id = ?', cid);
    produtos.forEach((p, i) => banco.faz('INSERT INTO colecao_produtos (colecao_id, produto_id, ordem) VALUES (?,?,?)', cid, p, i));
    return cid;
  });
  if (antes?.foto && antes.foto !== foto) limparFoto(banco, antes.foto);
  return listarColecoes(banco).find((c) => c.id === novo);
}

export function apagarColecao(banco, id) {
  const c = banco.um('SELECT foto FROM colecoes WHERE id = ?', id); if (!c) throw new Aviso('Essa coleção não existe mais.', 404);
  banco.faz('DELETE FROM colecoes WHERE id = ?', id); if (c.foto) limparFoto(banco, c.foto);
}
