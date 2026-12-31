import { corValida } from '../compartilhado/cores.mjs';
import { tipoDe } from '../compartilhado/tipos.mjs';
import { Aviso, centavos, texto } from './erro.mjs';
import { vendidos } from './analises.mjs';
import { fotoVale, limparFoto } from './fotos.mjs';

export const slugDe = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'produto';
export const combinar = (opcoes) => opcoes.reduce((l, o) => l.flatMap((c) => o.valores.map((v) => [...c, v.nome])), [[]]);

function lerOpcoes(entrada) {
  if (!Array.isArray(entrada)) return [];
  if (entrada.length > 3) throw new Aviso('Use até 3 escolhas por produto.');
  const nomes = new Set();
  const opcoes = entrada.map((o) => {
    const nome = texto(o?.nome, 30, 'Nome da escolha', true);
    if (nomes.has(nome.toLowerCase())) throw new Aviso(`A escolha "${nome}" está repetida.`);
    nomes.add(nome.toLowerCase());
    const vistos = new Set();
    const valores = (Array.isArray(o.valores) ? o.valores : []).map((x) => {
      const n = texto(x?.nome, 40, nome, true);
      if (vistos.has(n.toLowerCase())) throw new Aviso(`"${n}" está repetido em ${nome}.`);
      vistos.add(n.toLowerCase());
      return corValida(x.cor) ? { nome: n, cor: x.cor.toLowerCase() } : { nome: n };
    });
    if (!valores.length) throw new Aviso(`Coloque pelo menos uma opção em ${nome}.`);
    return { nome, valores };
  });
  if (combinar(opcoes).length > 120) throw new Aviso('São combinações demais. Use menos opções neste produto.');
  return opcoes;
}

export function montar(banco, linhas, { painel = false } = {}) {
  if (!linhas.length) return [];
  const marcas = linhas.map(() => '?').join(','); const ids = linhas.map((l) => l.id);
  const fotos = banco.todos(`SELECT * FROM fotos WHERE produto_id IN (${marcas}) ORDER BY ordem, id`, ...ids);
  const variantes = banco.todos(`SELECT * FROM variantes WHERE produto_id IN (${marcas}) ORDER BY ordem, id`, ...ids);
  const novos = new Set(banco.todos("SELECT id FROM produtos WHERE situacao = 'ativo' ORDER BY criado_em DESC, id DESC LIMIT 3").map((x) => x.id));
  return linhas.map((p) => ({
    id: p.id, slug: p.slug, nome: p.nome, descricao: p.descricao, categoria: p.categoria, sub: p.sub, ficha: JSON.parse(p.ficha), preco: p.preco, precoDe: p.preco_de,
    opcoes: JSON.parse(p.opcoes), vitrine: Boolean(p.vitrine), marca: p.marca, pontos: JSON.parse(p.pontos), medidas: JSON.parse(p.medidas), guia: p.guia ? JSON.parse(p.guia) : null, cuidados: p.cuidados, clube: p.clube, preparo: p.preparo, clubeAte: p.clube_ate > Date.now() ? p.clube_ate : null, novo: p.criado_em > Date.now() - 30 * 864e5 && novos.has(p.id),
    fotos: fotos.filter((f) => f.produto_id === p.id).map((f) => ({ arquivo: f.arquivo, recortada: Boolean(f.recortada), fundo: f.fundo, valor: f.valor })),
    // A loja só precisa saber quanto dá para comprar, não o estoque inteiro.
    variantes: variantes.filter((v) => v.produto_id === p.id).map((v) => ({ id: v.id, valores: JSON.parse(v.valores), preco: v.preco, estoque: painel || v.estoque === null ? v.estoque : Math.min(v.estoque, 20), ...(painel ? { sku: v.sku } : {}) })),
    ...(painel ? { peso: p.peso, caixa: p.caixa ? JSON.parse(p.caixa) : null, ncm: p.ncm, origem: p.origem, situacao: p.situacao, custo: p.custo, criadoEm: p.criado_em, exemplo: Boolean(p.exemplo) } : {}),
  }));
}

export const daLoja = (banco) => montar(banco, banco.todos('SELECT * FROM produtos WHERE ativo = 1 ORDER BY vitrine DESC, criado_em DESC, id DESC'));
export function doPainel(banco) {
  const semana = vendidos(banco, 7); const mes = vendidos(banco, 30);
  return montar(banco, banco.todos('SELECT * FROM produtos ORDER BY criado_em DESC, id DESC'), { painel: true }).map((p) => ({ ...p, vendidos7: semana.produto.get(p.id) || 0, variantes: p.variantes.map((v) => ({ ...v, vendidos30: mes.variante.get(v.id) || 0 })) }));
}
/** Só entra quem vendeu mesmo: loja nova não tem "mais vendido" inventado. */
export const maisVendidos = (banco) => { const na = new Set(banco.todos('SELECT id FROM produtos WHERE ativo = 1').map((p) => p.id)); return [...vendidos(banco, 90).produto].filter(([id]) => na.has(id)).sort((a, b) => b[1] - a[1]).map(([id]) => id).slice(0, 8); };

const pares = (l, max, a, b, na, nb) => (Array.isArray(l) ? l : []).slice(0, max).map((x) => ({ [a]: texto(x?.[a], na, 'Destaque do produto'), [b]: texto(x?.[b], nb, 'Destaque do produto') })).filter((x) => x[a]);

/** Guia de medidas: a primeira coluna é o tamanho, as outras são as medidas dele. Linha e coluna sem nada escrito não entram. */
function lerGuia(d) {
  if (!d) return null; if (!Array.isArray(d.colunas) || !Array.isArray(d.linhas) || d.colunas.length > 7 || d.linhas.length > 40) throw new Aviso('Guia de medidas: use até 7 colunas e 40 linhas.');
  const cols = d.colunas.map((x) => texto(x, 24, 'Coluna do guia')); const l = d.linhas.map((x) => cols.map((_, i) => texto(Array.isArray(x) ? x[i] : '', 24, 'Medida do guia')));
  const fica = cols.map((c, i) => i === 0 || Boolean(c && l.some((x) => x[i]))); const so = (x) => x.filter((_, i) => fica[i]); const linhas = l.filter((x) => x[0] && x.slice(1).some((v, i) => v && fica[i + 1])).map(so); if (!linhas.length) return null;
  return JSON.stringify({ colunas: so(cols).map((c, i) => c || (i ? c : 'Tamanho')), linhas, dica: texto(d.dica, 240, 'Como medir') });
}
/** O que serve para filtrar na loja: gênero, idade, material, o que o dono quiser. */
function lerFicha(entrada) {
  const l = entrada && typeof entrada === 'object' && !Array.isArray(entrada) ? Object.entries(entrada) : []; if (l.length > 8) throw new Aviso('Use até 8 filtros por produto.');
  const m = new Map();
  for (const [k, v] of l) { const nome = texto(k, 30, 'Nome do filtro', true); if (nome in {}) throw new Aviso(`Use outro nome no lugar de "${nome}".`); const valores = [...new Map((Array.isArray(v) ? v : []).map((x) => texto(x, 40, nome)).filter(Boolean).map((x) => [x.toLowerCase(), x])).values()].slice(0, 12); if (valores.length) m.set(nome, valores); }
  return JSON.stringify(Object.fromEntries(m));
}

export function salvarProduto(banco, id, d) {
  const nome = texto(d.nome, 90, 'Nome do produto', true);
  const descricao = texto(d.descricao, 3000, 'Descrição'); const categoria = texto(d.categoria, 40, 'Categoria'); const sub = categoria ? texto(d.sub, 40, 'Subcategoria') : ''; const ficha = lerFicha(d.ficha);
  const preco = centavos(d.preco, 'Preço', { min: 1 }); const precoDe = centavos(d.precoDe, 'Preço antigo', { vazio: true });
  if (precoDe !== null && precoDe <= preco) throw new Aviso('O preço antigo precisa ser maior que o preço de hoje.');
  const custo = centavos(d.custo, 'Custo', { vazio: true }); const marca = texto(d.marca, 40, 'Marca');
  const situacao = d.situacao ?? 'ativo'; if (!['ativo', 'rascunho', 'arquivado'].includes(situacao)) throw new Aviso('Escolha a situação do produto.');
  const pontos = JSON.stringify(pares(d.pontos, 3, 'titulo', 'texto', 50, 140)); const medidas = JSON.stringify(pares(d.medidas, 3, 'valor', 'nome', 14, 30));
  const guia = lerGuia(d.guia); const cuidados = texto(d.cuidados, 600, 'Material e cuidados');
  // Embalado, em gramas e centímetros: é o que a transportadora cobra.
  const medida = (v, n, max) => { if (v === null || v === undefined || v === '') return null; if (!Number.isInteger(v) || v < 1 || v > max) throw new Aviso(`${n}: use um número inteiro até ${max}.`); return v; };
  const peso = medida(d.peso, 'Peso', 300_000); const lados = ['altura', 'largura', 'comprimento'].map((k) => medida(d.caixa?.[k], 'Medidas da caixa', 300));
  if (lados.some((x) => x) && !lados.every((x) => x)) throw new Aviso('Preencha as três medidas da caixa.');
  const caixa = lados[0] ? JSON.stringify({ altura: lados[0], largura: lados[1], comprimento: lados[2] }) : null;
  const ncm = texto(d.ncm, 12, 'NCM').replace(/\D/g, ''); if (ncm && ncm.length !== 8) throw new Aviso('O NCM tem 8 números.');
  const origem = d.origem ?? 0; if (!Number.isInteger(origem) || origem < 0 || origem > 8) throw new Aviso('Escolha a origem do produto.');
  const clube = d.clube ?? null; if (clube !== null && (!Number.isInteger(clube) || clube < 0 || clube > 90)) throw new Aviso('Desconto do clube: use um número inteiro de 0 a 90.');
  const clubeAte = d.clubeAte ?? null; if (clubeAte !== null && (!Number.isInteger(clubeAte) || clubeAte > Date.now() + 366 * 864e5)) throw new Aviso('Confira o dia em que o produto abre para todos.');
  const preparo = d.preparo ?? null; if (preparo !== null && (!Number.isInteger(preparo) || preparo < 0 || preparo > 90)) throw new Aviso('Dias para preparar: use um número inteiro de 0 a 90.');
  const opcoes = lerOpcoes(d.opcoes);
  const valores = new Set(opcoes.flatMap((o) => o.valores.map((x) => x.nome)));
  if (!Array.isArray(d.fotos) || d.fotos.length > 12) throw new Aviso('Use até 12 fotos.');
  const fotos = d.fotos.map((f) => {
    if (!fotoVale(f?.arquivo, true)) throw new Aviso('Uma das fotos não foi enviada direito. Mande de novo.');
    return { arquivo: f.arquivo, recortada: f.recortada ? 1 : 0, fundo: corValida(f.fundo) ? f.fundo.toLowerCase() : null, valor: valores.has(f.valor) ? f.valor : null };
  });
  const recebidas = new Map((Array.isArray(d.variantes) ? d.variantes : []).map((x) => [JSON.stringify(x?.valores), x]));
  const variantes = combinar(opcoes).map((c) => {
    const x = recebidas.get(JSON.stringify(c)) || {};
    const estoque = x.estoque === null || x.estoque === undefined || x.estoque === '' ? null : x.estoque;
    if (estoque !== null && (!Number.isInteger(estoque) || estoque < 0 || estoque > 1_000_000)) throw new Aviso('Estoque: use um número inteiro.');
    return { chave: JSON.stringify(c), estoque, visto: x.estoqueVisto, sku: texto(x.sku, 40, 'Código da opção'), preco: centavos(x.preco, 'Preço da opção', { vazio: true, min: 1 }) };
  });
  const antigas = id ? banco.todos('SELECT arquivo FROM fotos WHERE produto_id = ?', id).map((f) => f.arquivo) : [];
  const novo = banco.junto(() => {
    if (id && !banco.um('SELECT 1 FROM produtos WHERE id = ?', id)) throw new Aviso('Esse produto não existe mais.', 404);
    let pid = id;
    if (pid) {
      banco.faz('UPDATE produtos SET nome=?, descricao=?, categoria=?, preco=?, preco_de=?, opcoes=?, vitrine=?, exemplo = CASE WHEN ? THEN exemplo ELSE 0 END WHERE id=?', nome, descricao, categoria, preco, precoDe, JSON.stringify(opcoes), d.vitrine ? 1 : 0, d.soSituacao ? 1 : 0, pid);
    } else {
      const base = slugDe(nome); let slug = base;
      for (let n = 2; banco.um('SELECT 1 FROM produtos WHERE slug = ?', slug); n += 1) slug = `${base}-${n}`;
      pid = Number(banco.faz('INSERT INTO produtos (slug, nome, descricao, categoria, preco, preco_de, opcoes, vitrine, ativo, exemplo, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?)', slug, nome, descricao, categoria, preco, precoDe, JSON.stringify(opcoes), d.vitrine ? 1 : 0, 1, d.exemplo ? 1 : 0, Date.now()).lastInsertRowid);
    }
    banco.faz('UPDATE produtos SET sub=?, ficha=?, custo=?, marca=?, situacao=?, ativo=?, pontos=?, medidas=?, peso=?, caixa=?, ncm=?, origem=?, clube=?, clube_ate=?, preparo=?, guia=?, cuidados=? WHERE id=?', sub, ficha, custo, marca, situacao, situacao === 'ativo' ? 1 : 0, pontos, medidas, peso, caixa, ncm, origem, clube, clubeAte, preparo, guia, cuidados, pid);
    banco.faz('DELETE FROM fotos WHERE produto_id = ?', pid);
    fotos.forEach((f, i) => banco.faz('INSERT INTO fotos (produto_id, arquivo, recortada, fundo, valor, ordem) VALUES (?,?,?,?,?,?)', pid, f.arquivo, f.recortada, f.fundo, f.valor, i));
    const atuais = new Map(banco.todos('SELECT * FROM variantes WHERE produto_id = ?', pid).map((x) => [x.valores, x]));
    variantes.forEach((x, i) => {
      const a = atuais.get(x.chave); atuais.delete(x.chave);
      if (!a) { banco.faz('INSERT INTO variantes (produto_id, valores, estoque, preco, ordem, sku) VALUES (?,?,?,?,?,?)', pid, x.chave, x.estoque, x.preco, i, x.sku); return; }
      // Vendeu enquanto a tela estava aberta: soma a diferença que a pessoa digitou, sem devolver o que já saiu.
      let e = x.estoque;
      if (e !== null && a.estoque !== null && Number.isInteger(x.visto)) e = Math.max(0, a.estoque + (e - x.visto));
      banco.faz('UPDATE variantes SET estoque=?, preco=?, ordem=?, sku=? WHERE id=?', e, x.preco, i, x.sku, a.id);
    });
    for (const a of atuais.values()) banco.faz('DELETE FROM variantes WHERE id = ?', a.id);
    return pid;
  });
  antigas.forEach((a) => limparFoto(banco, a));
  return montar(banco, [banco.um('SELECT * FROM produtos WHERE id = ?', novo)], { painel: true })[0];
}

export function apagarProduto(banco, id) {
  const fotos = banco.todos('SELECT arquivo FROM fotos WHERE produto_id = ?', id);
  if (!banco.faz('DELETE FROM produtos WHERE id = ?', id).changes) throw new Aviso('Esse produto não existe mais.', 404);
  fotos.forEach((f) => limparFoto(banco, f.arquivo));
}

/** Chegou mercadoria, quebrou, contou de novo: soma ou tira e deixa anotado. */
export function mexerNoEstoque(banco, linhas) {
  if (!Array.isArray(linhas) || !linhas.length || linhas.length > 2000) throw new Aviso('Diga quantos chegaram em pelo menos uma opção.');
  return banco.junto(() => {
    for (const l of linhas) {
      if (!Number.isInteger(l?.variante) || !Number.isInteger(l?.quantidade) || !l.quantidade || Math.abs(l.quantidade) > 1_000_000) throw new Aviso('Use números inteiros no estoque.');
      const v = banco.um('SELECT estoque FROM variantes WHERE id = ?', l.variante); if (!v) throw new Aviso('Uma das opções não existe mais.', 404);
      const novo = (v.estoque ?? 0) + l.quantidade; if (novo < 0) throw new Aviso('Não dá para tirar mais do que tem no estoque.', 409);
      banco.faz('UPDATE variantes SET estoque = ? WHERE id = ?', novo, l.variante); banco.faz('INSERT INTO movimentos (variante_id, quantidade, motivo, quando) VALUES (?,?,?,?)', l.variante, l.quantidade, l.quantidade > 0 ? 'entrada' : 'ajuste', Date.now());
    }
    return linhas.length;
  });
}

export function porExemplos(banco, tipo) {
  tirarExemplos(banco);
  const feitos = [...tipoDe(tipo).exemplos].reverse().map((e) => salvarProduto(banco, null, {
    ...e, exemplo: true, vitrine: e.vitrine ?? true, fotos: e.fotos.map((f) => ({ ...f, arquivo: `exemplos/${f.arquivo}.webp`, recortada: !f.inteira })),
    variantes: combinar(e.opcoes).map((c) => ({ valores: c, estoque: e.estoque, preco: c.map((x) => e.precos?.[x]).find(Boolean) ?? null })),
  })).reverse();
  // Coleção de exemplo só com foto: sem ela, seria a categoria de novo.
  [...new Set(feitos.map((p) => p.categoria))].slice(0, tipoDe(tipo).fotosColecoes.length).forEach((nome, i) => {
    let slug = slugDe(nome); while (banco.um('SELECT 1 FROM colecoes WHERE slug = ?', slug)) slug += '-2';
    const id = Number(banco.faz('INSERT INTO colecoes (nome, slug, foto, ordem, exemplo, criado_em) VALUES (?,?,?,?,1,?)', nome, slug, tipoDe(tipo).fotosColecoes[i], i, Date.now()).lastInsertRowid);
    feitos.filter((p) => p.categoria === nome).forEach((p, n) => banco.faz('INSERT INTO colecao_produtos (colecao_id, produto_id, ordem) VALUES (?,?,?)', id, p.id, n));
  });
}
export const tirarExemplos = (banco) => { banco.faz('DELETE FROM colecoes WHERE exemplo = 1'); return banco.faz('DELETE FROM produtos WHERE exemplo = 1').changes; };

/** Loja criada na primeira versão: ganha a página nova. Só troca produto se todos ainda forem de exemplo. */
export function atualizarLoja(banco) {
  const l = banco.ler('loja'); if (!l || l.pagina) return;
  banco.guardar('loja', { ...banco.loja(), visual: { ...tipoDe(l.tipo).visual } });
  if (!banco.um('SELECT 1 FROM produtos WHERE exemplo = 0') && !banco.um('SELECT 1 FROM pedidos') && banco.um('SELECT 1 FROM produtos')) porExemplos(banco, l.tipo);
}
