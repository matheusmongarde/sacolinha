import { corValida } from '../compartilhado/cores.mjs';
import { precoClube } from '../compartilhado/clube.mjs';
import { precoDoSocio, precoNaCampanha } from '../compartilhado/campanha.mjs';
import { Aviso, centavos, texto } from './erro.mjs';

const VALE = "p.pago_em IS NOT NULL AND p.etapa <> 'cancelado' AND p.teste = 0";
const ler = (c) => c && ({ id: c.id, nome: c.nome, frase: c.frase, comeca: c.comeca, acaba: c.acaba, desconto: c.desconto, itens: JSON.parse(c.itens), cores: c.cores ? JSON.parse(c.cores) : null, conta: Boolean(c.conta), clube: Boolean(c.clube), cupom: Boolean(c.cupom), frete: Boolean(c.frete), freteMinimo: c.frete_minimo, ativa: Boolean(c.ativa) });
const situacao = (c, agora) => (!c.ativa ? 'desligada' : c.comeca > agora ? 'agendada' : c.acaba <= agora ? 'encerrada' : 'valendo');
/** A campanha que vale neste instante. Começa e termina pelo relógio: ninguém precisa ligar nem desligar. */
export const campanhaDe = (banco, agora = Date.now()) => ler(banco.um('SELECT * FROM campanhas WHERE ativa = 1 AND comeca <= ? AND acaba > ? ORDER BY comeca DESC LIMIT 1', agora, agora)) ?? null;
/** Para quem está com a loja aberta: quando os preços mudam de novo. */
export const proximaMudanca = (banco, agora = Date.now()) => banco.um('SELECT MIN(t) AS t FROM (SELECT comeca AS t FROM campanhas WHERE ativa = 1 AND comeca > ? UNION ALL SELECT acaba FROM campanhas WHERE ativa = 1 AND acaba > ?)', agora, agora).t ?? null;

/** Quanto uma opção custa para esta pessoa agora. `cheio` é o preço de quem não é do clube. */
export function precoDe(v, { campanha = null, socio = null } = {}) {
  const antes = v.preco ?? v.preco_produto; const cheio = precoNaCampanha(campanha, v.produto_id, antes, v.preco_produto); if (!socio) return { antes, cheio, preco: cheio };
  return { antes, cheio, preco: campanha && cheio < antes ? precoDoSocio({ antes, agora: cheio, doClube: socio.desconto, doProduto: v.clube, soma: campanha.clube }) : precoClube(cheio, socio.desconto, v.clube) };
}
/** A loja vestida de campanha: as cores dela e o frete grátis, se tiver. */
export const vestir = (loja, c) => (loja && c ? { ...loja, visual: { ...loja.visual, ...c.cores }, gratis: c.frete ? [...loja.gratis, { id: 'campanha', liga: true, nome: c.nome, minimo: c.freteMinimo, ufs: [], produtos: [], primeira: false, teto: null, vale: 'barata' }] : loja.gratis } : loja);
/** Os produtos com o preço da campanha. O preço de antes vira o riscado: é o que a loja cobrava de verdade até ontem. */
export const comCampanha = (l, c) => (c ? l.map((p) => { const preco = precoNaCampanha(c, p.id, p.preco, p.preco); if (preco === p.preco) return p; return { ...p, campanha: true, antes: p.preco, preco, precoDe: p.preco, variantes: p.variantes.map((v) => (v.preco === null ? v : { ...v, antes: v.preco, preco: precoNaCampanha(c, p.id, v.preco, p.preco) })) }; }) : l);
export const campanhaPublica = (c) => c && ({ id: c.id, nome: c.nome, frase: c.frase, acaba: c.acaba, conta: c.conta, clube: c.clube, cupom: c.cupom, frete: c.frete ? c.freteMinimo : null, tudo: !c.itens.length });

/** Quanto a loja vendeu por dia na campanha, e quanto vendia por dia no mesmo tanto de dias logo antes. */
function ritmo(banco, c, agora) {
  const fim = Math.min(agora, c.acaba); const dias = (fim - c.comeca) / 864e5; if (dias < 1) return null; const soma = (de, ate) => banco.um(`SELECT COALESCE(SUM(p.total - p.devolvido), 0) AS n FROM pedidos p WHERE ${VALE} AND p.pago_em >= ? AND p.pago_em < ?`, de, ate).n;
  const antes = soma(c.comeca - (fim - c.comeca), c.comeca); return antes ? { durante: Math.round(soma(c.comeca, fim) / dias), antes: Math.round(antes / dias) } : null;
}
export const listarCampanhas = (banco, agora = Date.now()) => banco.todos(`SELECT c.*, (SELECT COUNT(*) FROM pedidos p WHERE p.campanha_id = c.id AND ${VALE}) AS pedidos, (SELECT COALESCE(SUM(p.total - p.devolvido), 0) FROM pedidos p WHERE p.campanha_id = c.id AND ${VALE}) AS vendeu, (SELECT COALESCE(SUM(p.campanha_deu), 0) FROM pedidos p WHERE p.campanha_id = c.id AND ${VALE}) AS deu FROM campanhas c ORDER BY c.acaba DESC, c.id DESC`).map((c) => ({ ...ler(c), pedidos: c.pedidos, vendeu: c.vendeu, deu: c.deu, ritmo: ritmo(banco, c, agora), situacao: situacao(ler(c), agora) }));

export function salvarCampanha(banco, id, d, agora = Date.now()) {
  if (id && !banco.um('SELECT 1 FROM campanhas WHERE id = ?', id)) throw new Aviso('Essa campanha não existe mais.', 404);
  const nome = texto(d.nome, 40, 'Nome da campanha', true); const frase = texto(d.frase, 90, 'Frase da campanha'); const { comeca, acaba } = d; const ativa = d.ativa !== false;
  if (!Number.isInteger(comeca) || !Number.isInteger(acaba)) throw new Aviso('Diga quando a campanha começa e quando termina.'); if (acaba <= comeca) throw new Aviso('O fim precisa ser depois do começo.'); if (acaba - comeca > 366 * 864e5) throw new Aviso('A campanha dura no máximo um ano.');
  const desconto = d.desconto ?? 0; if (!Number.isInteger(desconto) || desconto < 0 || desconto > 95) throw new Aviso('Desconto da campanha: use uma porcentagem inteira de 0 a 95.');
  const vistos = new Set(); const itens = (Array.isArray(d.itens) ? d.itens : []).slice(0, 1000).flatMap((i) => {
    const p = Number.isInteger(i?.produto) ? banco.um('SELECT nome, preco FROM produtos WHERE id = ?', i.produto) : null; if (!p || vistos.has(i.produto)) return []; vistos.add(i.produto); const preco = centavos(i.preco, `Preço de ${p.nome}`, { vazio: true, min: 1 });
    if (preco !== null && preco >= p.preco) throw new Aviso(`${p.nome}: o preço da campanha precisa ser menor que ${(p.preco / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.`); return [{ produto: i.produto, preco }];
  });
  if (d.escolhidos && !itens.length) throw new Aviso('Escolha pelo menos um produto.'); if (!desconto && !d.frete && !itens.some((i) => i.preco !== null)) throw new Aviso('Dê um desconto ou o frete grátis.');
  const c = d.cores; let cores = null; if (c) { for (const k of ['fundo', 'tinta', 'botao', 'ponto']) if (!corValida(c[k])) throw new Aviso('Uma das cores está errada.'); cores = JSON.stringify({ fundo: c.fundo, tinta: c.tinta, botao: c.botao, ponto: c.ponto, chao: c.chao === 'escuro' ? 'escuro' : 'claro' }); }
  const outra = ativa && banco.um('SELECT nome FROM campanhas WHERE ativa = 1 AND id <> ? AND acaba > ? AND comeca < ? AND acaba > ?', id ?? 0, agora, acaba, comeca); if (outra) throw new Aviso(`Já tem outra campanha nesses dias: ${outra.nome}. Mude as datas ou desligue uma delas.`, 409);
  const v = [nome, frase, comeca, acaba, desconto, JSON.stringify(itens), cores, d.conta === false ? 0 : 1, d.clube ? 1 : 0, d.cupom ? 1 : 0, d.frete ? 1 : 0, centavos(d.freteMinimo ?? 0, 'Frete grátis a partir de'), ativa ? 1 : 0]; let qual = id;
  if (id) banco.faz('UPDATE campanhas SET nome=?, frase=?, comeca=?, acaba=?, desconto=?, itens=?, cores=?, conta=?, clube=?, cupom=?, frete=?, frete_minimo=?, ativa=? WHERE id=?', ...v, id);
  else qual = Number(banco.faz('INSERT INTO campanhas (nome, frase, comeca, acaba, desconto, itens, cores, conta, clube, cupom, frete, frete_minimo, ativa, criada_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)', ...v, agora).lastInsertRowid);
  return listarCampanhas(banco, agora).find((x) => x.id === qual);
}
export function apagarCampanha(banco, id) { if (!banco.faz('DELETE FROM campanhas WHERE id = ?', id).changes) throw new Aviso('Essa campanha não existe mais.', 404); }
export const umaCampanha = (banco, id) => ler(banco.um('SELECT * FROM campanhas WHERE id = ?', id)) ?? null;
