import { campanhaDe, comCampanha } from './campanhas.mjs';
import { listarColecoes } from './colecoes.mjs';
import { montar } from './produtos.mjs';

const x = (t) => String(t ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const reais = (c) => `${(c / 100).toFixed(2)} BRL`;
const CAMPO = [[/^(cor|cores)$/i, 'color'], [/^(tamanho|numero|número|numeração)$/i, 'size'], [/^(material|tecido)$/i, 'material']];
/** O que Google e Meta podem mostrar. Produto de exemplo, sem foto, sem preço ou ainda fechado no clube não vai. */
export const doCatalogo = (banco, agora = Date.now()) => comCampanha(montar(banco, banco.todos('SELECT * FROM produtos WHERE ativo = 1 AND exemplo = 0 ORDER BY id')), campanhaDe(banco, agora)).filter((p) => !p.clubeAte && p.fotos.some((f) => /\.(jpe?g|png|webp)$/i.test(f.arquivo)));

/** O catálogo no formato que Google Merchant e Meta leem sozinhos, sempre com o preço e o estoque de agora. Cada opção é um item. */
export function catalogo(banco, { base, agora = Date.now() }) {
  const l = banco.loja(); const cols = listarColecoes(banco); const foto = (a) => `${base}/${a.startsWith('exemplos/') ? '' : 'fotos/'}${a}`;
  const itens = doCatalogo(banco, agora).flatMap((p) => p.variantes.filter((v) => (v.preco ?? p.preco) > 0).map((v) => {
    const preco = v.preco ?? p.preco; const antes = (v.preco != null ? v.antes : null) ?? p.precoDe; const boas = p.fotos.filter((f) => /\.(jpe?g|png|webp)$/i.test(f.arquivo)); const fotos = [...boas.filter((f) => f.valor && v.valores.includes(f.valor)), ...boas.filter((f) => !f.valor || !v.valores.includes(f.valor))]; const varias = p.variantes.length > 1;
    const c = [['id', `v${v.id}`], ['title', [p.nome, ...v.valores].join(', ').slice(0, 150)], ['description', (p.descricao || p.nome).slice(0, 5000)], ['link', `${base}/p/${p.slug}${varias ? `?opcao=${v.id}` : ''}`], ['image_link', foto(fotos[0].arquivo)], ...fotos.slice(1, 10).map((f) => ['additional_image_link', foto(f.arquivo)]), ['availability', v.estoque === 0 ? 'out_of_stock' : 'in_stock'], ['condition', 'new'],
      ...(antes > preco ? [['price', reais(antes)], ['sale_price', reais(preco)]] : [['price', reais(preco)]]), ['brand', p.marca || l.nome], ['identifier_exists', 'no'], ...(varias ? [['item_group_id', `p${p.id}`]] : []),
      ...p.opcoes.flatMap((o, i) => { const k = CAMPO.find(([r]) => r.test(o.nome.trim()))?.[1]; return k && v.valores[i] ? [[k, v.valores[i]]] : []; }), ...cols.filter((k) => k.produtos.includes(p.id)).slice(0, 1).map((k) => ['product_type', k.nome]), ...(l.adulto ? [['adult', 'yes']] : [])];
    return `<item>${c.map(([k, t]) => `<g:${k}>${x(t)}</g:${k}>`).join('')}</item>`;
  }));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>${x(l.nome)}</title><link>${x(base)}</link><description>${x(l.recado || l.nome)}</description>${itens.join('')}</channel></rss>`;
}
