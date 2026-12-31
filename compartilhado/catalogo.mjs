/** Categoria, subcategoria e filtros. Nada disso é cadastrado à parte: tudo nasce do que está escrito em cada produto. */
export const enderecoDe = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'outros';
const menor = (p) => { const l = p.variantes.map((v) => v.preco ?? p.preco); return l.length ? Math.min(...l) : p.preco; };
export const emOferta = (p) => p.precoDe !== null && p.precoDe > menor(p);
const POR_NOME = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true });

/** As categorias que têm produto. `escolha`: a ordem e a foto que o dono definiu; quem ele não ordenou entra depois, da maior para a menor. */
export function categoriasDe(produtos, escolha = []) {
  const m = new Map();
  for (const p of produtos) {
    if (!p.categoria) continue; const k = enderecoDe(p.categoria); let c = m.get(k); if (!c) { c = { nome: p.categoria, slug: k, foto: null, produtos: [], subs: new Map() }; m.set(k, c); } c.produtos.push(p);
    if (p.sub) { const s = enderecoDe(p.sub); const x = c.subs.get(s) ?? { nome: p.sub, slug: s, quantos: 0 }; x.quantos += 1; c.subs.set(s, x); }
  }
  const onde = new Map(escolha.map((x, i) => [enderecoDe(x.nome), { i, foto: x.foto }]));
  return [...m.values()].map((c) => ({ ...c, foto: onde.get(c.slug)?.foto ?? null, subs: [...c.subs.values()].sort(POR_NOME) }))
    .sort((a, b) => (onde.get(a.slug)?.i ?? 1e6) - (onde.get(b.slug)?.i ?? 1e6) || b.produtos.length - a.produtos.length || POR_NOME(a, b));
}

// Nomes que o endereço já usa para outra coisa.
const RESERVADOS = ['q', 'preco', 'oferta', 'ordem', 'pg'];
const chaveDe = (nome) => { const k = enderecoDe(nome); return RESERVADOS.includes(k) ? `${k}-` : k; };
/** Tudo que descreve um produto e serve para filtrar: a ficha, o que o cliente escolhe e a marca. */
const tracos = (p) => [...Object.entries(p.ficha ?? {}).map(([nome, l]) => [nome, l.map((v) => ({ nome: v }))]), ...p.opcoes.map((o) => [o.nome, o.valores]), ...(p.marca ? [['Marca', [{ nome: p.marca }]]] : [])];

/** @param params URLSearchParams com o que está marcado. */
export function lerFiltros(params) {
  const marcados = new Map(); for (const [k, v] of params) if (!RESERVADOS.includes(k) && /^[a-z0-9-]{1,61}$/.test(k)) { const l = v.split(',').filter((x) => /^[a-z0-9-]+$/.test(x)); if (l.length) marcados.set(k, l); }
  const [de, ate] = (params.get('preco') ?? '').split('-').map((x) => (/^\d{1,8}$/.test(x) ? Number(x) * 100 : null));
  return { marcados, de: de ?? null, ate: ate ?? null, oferta: params.get('oferta') === '1' };
}
const passa = (p, f, menos) => {
  const m = menor(p); if (menos !== 'preco' && ((f.de !== null && m < f.de) || (f.ate !== null && m > f.ate))) return false; if (menos !== 'oferta' && f.oferta && !emOferta(p)) return false;
  if (![...f.marcados.keys()].some((k) => k !== menos)) return true;
  const t = new Map(); for (const [nome, l] of tracos(p)) { const k = chaveDe(nome); t.set(k, [...(t.get(k) ?? []), ...l.map((v) => enderecoDe(v.nome))]); }
  return [...f.marcados].every(([k, l]) => k === menos || l.some((x) => t.get(k)?.includes(x)));
};
export const filtrar = (produtos, f) => produtos.filter((p) => passa(p, f));

/** Os filtros que fazem sentido nesta lista, cada opção com quantos produtos sobram se for marcada. Filtro de uma opção só não ajuda ninguém e não aparece. */
export function filtrosDe(produtos, f) {
  const m = new Map();
  for (const p of produtos) for (const [nome, l] of tracos(p)) { const k = chaveDe(nome); const g = m.get(k) ?? { nome, chave: k, valores: new Map() }; m.set(k, g); for (const v of l) { const s = enderecoDe(v.nome); if (!g.valores.has(s) || (v.cor && !g.valores.get(s).cor)) g.valores.set(s, { nome: v.nome, slug: s, cor: v.cor ?? null, quantos: 0 }); } }
  for (const g of m.values()) for (const p of produtos) { if (!passa(p, f, g.chave)) continue; const seus = new Set(); for (const [nome, l] of tracos(p)) if (chaveDe(nome) === g.chave) for (const v of l) seus.add(enderecoDe(v.nome)); for (const s of seus) g.valores.get(s).quantos += 1; }
  const precos = produtos.map(menor); const ordem = ['PP', 'P', 'M', 'G', 'GG', 'XG', 'XGG']; const lugar = (x) => { const i = ordem.indexOf(x.nome.toUpperCase()); return i < 0 ? 99 : i; };
  return { grupos: [...m.values()].map((g) => ({ ...g, valores: [...g.valores.values()].sort((a, b) => lugar(a) - lugar(b) || POR_NOME(a, b)) })).filter((g) => g.valores.length > 1 || f.marcados.has(g.chave)), menor: precos.length ? Math.min(...precos) : 0, maior: precos.length ? Math.max(...precos) : 0, ofertas: produtos.filter((p) => emOferta(p) && passa(p, f, 'oferta')).length };
}
