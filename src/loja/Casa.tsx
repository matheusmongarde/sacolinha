import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { categoriasDe, emOferta, enderecoDe, type Categoria as Cat } from '../../compartilhado/catalogo.mjs';
import { daAbertura, naOrdem } from '../../compartilhado/partes.mjs';
import type { Colecao, Loja, Produto } from '../modelo';
import { antesDa, dinheiro, fotoDa, menorPreco, para, precoDa, primeira, temEstoque, fotoDe, gratisDesde } from '../util';
import { Abertura, nomeCurto } from './Abertura';
import { Cartao, comprarOuVer, Entra, FotoProduto, Icone, naoEscondida, type Comprar } from './comum';
import { Escolhas } from './Escolhas';
import { letra } from './letra';
import { useTom } from './tom';

/** A frase grande que escurece palavra por palavra conforme a página desce. */
function Frase({ texto }: { texto: string }) {
  const r = useRef<HTMLParagraphElement>(null); const palavras = texto.split(/\s+/).filter(Boolean); const [ate, setAte] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setAte(999); return undefined; }
    let q = 0; const f = () => { q = 0; const b = r.current!.getBoundingClientRect(); const h = window.innerHeight; setAte(Math.ceil(Math.min(1, Math.max(0, (h * 0.86 - b.top) / (h * 0.42 + b.height * 0.5))) * palavras.length)); };
    const s = () => { q ||= requestAnimationFrame(f); }; f(); window.addEventListener('scroll', s, { passive: true }); window.addEventListener('resize', s);
    return () => { cancelAnimationFrame(q); window.removeEventListener('scroll', s); window.removeEventListener('resize', s); };
  }, [palavras.length]);
  return <section className="frase" data-edita="frase"><p ref={r}>{palavras.map((x, i) => <Fragment key={i}><span className={i < ate ? 'ja' : ''}>{x}</span>{' '}</Fragment>)}</p></section>;
}

function Carrossel({ produtos, comprar, vendidos }: { produtos: Produto[]; comprar: Comprar; vendidos: number[] }) {
  const r = useRef<HTMLUListElement>(null); const [p, setP] = useState({ ini: true, fim: false });
  const ver = () => { const e = r.current!; setP({ ini: e.scrollLeft < 8, fim: e.scrollLeft + e.clientWidth > e.scrollWidth - 8 }); };
  useEffect(() => { ver(); const o = new ResizeObserver(ver); o.observe(r.current!); return () => o.disconnect(); }, [produtos.length]);
  const anda = (d: number) => r.current!.scrollBy({ left: d * (r.current!.firstElementChild!.clientWidth + 16), behavior: 'smooth' });
  return <><ul className="trilho" ref={r} onScroll={ver}>{produtos.map((x) => <li key={x.id}><Cartao capsula produto={x} comprar={comprar} vendido={vendidos.includes(x.id)} /></li>)}</ul>
    {!(p.ini && p.fim) && <div className="setas" data-livre><button type="button" disabled={p.ini} onClick={() => anda(-1)} aria-label="Voltar"><Icone n="antes" /></button><button type="button" disabled={p.fim} onClick={() => anda(1)} aria-label="Ver mais"><Icone n="depois" /></button></div>}</>;
}

function Detalhe({ loja, produto: p, comprar }: { loja: Loja; produto: Produto; comprar: Comprar }) {
  const [valores, setValores] = useState(() => primeira(p)?.valores ?? []); const v = p.variantes.find((x) => x.valores.join('|') === valores.join('|')) ?? primeira(p); const foto = fotoDa(p, valores); const tom = useTom(foto);
  const gratis = gratisDesde(loja);
  return <div className="d-cartao" style={tom}>
    <ol className="d-pontos">{p.pontos.map((x) => <li key={x.titulo}><b>{x.titulo}</b><p>{x.texto}</p></li>)}</ol>
    <a className="d-foto" {...para(`/p/${p.slug}`)} aria-label={`Ver ${p.nome}`}><i /><span key={foto?.arquivo} className="troca"><FotoProduto foto={foto} nome={p.nome} /></span></a>
    <div className="d-lado"><h3 style={letra(loja.visual.fonte)}>{p.nome}</h3>
      {p.medidas.length > 0 && <dl>{p.medidas.map((m) => <div key={m.valor + m.nome}><dt>{m.valor}</dt><dd>{m.nome}</dd></div>)}</dl>}
      <div data-livre><Escolhas produto={p} valores={valores} rotulos muda={setValores} /></div>
      <button type="button" className="botao d-bt" disabled={!v || !temEstoque(v)} onClick={() => v && comprar(p, v)}>{v && temEstoque(v) ? 'Comprar' : 'Acabou'}{(antesDa(p, v) ?? 0) > precoDa(p, v) && <s>{dinheiro(antesDa(p, v)!)}</s>}<b>{dinheiro(precoDa(p, v))}</b></button>
      <p className="d-frete">{gratis ? `Frete grátis a partir de ${dinheiro(gratis)}. ` : ''}Você tem 7 dias para desistir depois de receber.</p>
    </div>
  </div>;
}

/** O cartão grande: o produto sai por cima da borda e as fotos da loja ficam enfileiradas embaixo do texto. */
function Solta({ arquivo }: { arquivo: string }) { const f = fotoDe(arquivo); const tom = useTom(f); return <li style={tom}><FotoProduto foto={f} nome="" /></li>; }
function Lado({ p }: { p: Produto }) { const f = p.fotos[0]; const tom = useTom(f); return <li style={tom}><a {...para(`/p/${p.slug}`)} aria-label={p.nome}><FotoProduto foto={f} nome="" /></a></li>; }
function Chamada({ loja, produto: p, fotos, outros, comprar }: { loja: Loja; produto: Produto; fotos: string[]; outros: Produto[]; comprar: Comprar }) {
  const g = loja.pagina; const fonte = letra(loja.visual.fonte); const m = menorPreco(p); const f = p.fotos[0];
  return <div className={`ch ${f?.recortada ? 'solto' : ''}`}><i className="ch-faixa" />
    <div className="ch-texto"><h2 style={fonte}>{g.chamadaTitulo}</h2><p>{g.chamadaTexto}</p><p className="ch-qual"><b>{p.nome}</b>{p.descricao.split('\n')[0]}</p><button type="button" className="botao" onClick={comprarOuVer(p, comprar)}>Comprar {nomeCurto(p.nome)}<b>{dinheiro(m.valor)}</b></button>
      {fotos.length + outros.length > 0 && <ul>{fotos.map((x) => <Solta key={x} arquivo={x} />)}{outros.slice(0, Math.max(0, 4 - fotos.length)).map((x) => <Lado key={x.id} p={x} />)}</ul>}</div>
    <a className="ch-foto" {...para(`/p/${p.slug}`)} aria-label={`Ver ${p.nome}`}><FotoProduto foto={f} nome={p.nome} /></a></div>;
}

function Categoria({ c }: { c: Cat<Produto> }) { const f = c.foto ? fotoDe(c.foto) : c.produtos.flatMap((p) => p.fotos)[0]; const tom = useTom(f); const n = c.produtos.length; return <a className="cg" style={tom} {...para(`/categoria/${c.slug}`)}><b>{c.nome}</b><small>{n} {n === 1 ? 'produto' : 'produtos'}</small><FotoProduto foto={f} nome="" /></a>; }

function Leque({ c }: { c: Colecao & { itens: Produto[] } }) {
  const f = c.foto ? fotoDe(c.foto) : c.itens.flatMap((p) => p.fotos)[0]; const tom = useTom(f);
  return <a className="lq" style={tom} {...para(`/c/${c.slug}`)}><span className="lq-foto"><FotoProduto foto={f} nome="" /></span><b>{c.nome}</b><small>{c.descricao || `${c.itens.length} ${c.itens.length === 1 ? 'produto' : 'produtos'}`}</small></a>;
}

export function Casa({ loja, produtos, colecoes, maisVendidos, comprar }: { loja: Loja; produtos: Produto[]; colecoes: Colecao[]; maisVendidos: number[]; comprar: Comprar }) {
  const g = loja.pagina; const fonte = letra(loja.visual.fonte); const tem = (x: string) => naoEscondida(loja, x);
  const cats = useMemo(() => categoriasDe(produtos, g.categorias), [produtos, g.categorias]);
  const comFoto = useMemo(() => produtos.filter((p) => p.fotos.length), [produtos]);
  const abertura = useMemo(() => daAbertura(produtos, g.vitrine), [produtos, g.vitrine]);
  const novos = useMemo(() => [...produtos].sort((a, b) => Number(b.novo) - Number(a.novo) || b.id - a.id).slice(0, 10), [produtos]);
  // Com campanha valendo, as ofertas são as dela.
  const daCampanha = loja.campanha && produtos.some((p) => p.campanha) ? loja.campanha : null; const ofertas = useMemo(() => produtos.filter((p) => (daCampanha ? p.campanha : emOferta(p))).slice(0, 10), [produtos, daCampanha]);
  const campeoes = maisVendidos.flatMap((id) => produtos.find((p) => p.id === id) ?? []); const vendidos = [...campeoes, ...produtos.filter((p) => !campeoes.includes(p))].slice(0, 10);
  // Coleção com o nome de uma categoria já está em cima, com todos os produtos dela.
  const cols = colecoes.filter((c) => !cats.some((x) => x.slug === enderecoDe(c.nome))).map((c) => ({ ...c, itens: c.produtos.flatMap((id) => produtos.find((p) => p.id === id) ?? []) })).filter((c) => c.foto || c.itens.some((p) => p.fotos.length)).slice(0, 5);
  const chamada = produtos.find((p) => p.id === g.chamadaProduto) ?? comFoto.find((p) => p.precoDe) ?? comFoto[1] ?? comFoto[0];
  const detalhe = produtos.find((p) => p.id === g.detalheProduto) ?? comFoto.find((p) => p.pontos.length && p !== chamada) ?? comFoto.find((p) => p.pontos.length);
  if (!produtos.length) return <main className="so-aviso"><h1>{loja.nome}</h1><p>{loja.recado || 'Os produtos chegam em breve.'}</p></main>;
  const topo = (t: string, url = '/produtos') => <header className="pontas fina"><h2 style={fonte}>{t}</h2><a {...para(url)}>Ver todos</a></header>;
  const partes: Record<string, ReactNode> = {
    categorias: tem('categorias') && cats.length > 1 && <section className={`parte cgs n${cats.length}`} data-edita="categorias" aria-label="Categorias">{cats.slice(0, 12).map((c) => <Categoria key={c.slug} c={c} />)}</section>,
    ofertas: tem('ofertas') && ofertas.length > 0 && <Entra className="parte" data-edita="ofertas">{topo(daCampanha?.nome ?? g.ofertasTitulo, daCampanha ? '/ofertas' : '/produtos?oferta=1')}<ul className="grade">{ofertas.slice(0, ofertas.length < 10 ? 5 : 10).map((p) => <li key={p.id}><Cartao produto={p} comprar={comprar} vendido={maisVendidos.includes(p.id)} /></li>)}</ul></Entra>,
    prateleiras: tem('prateleiras') && cats.length > 1 && cats.filter((c) => c.produtos.length > 3).slice(0, 3).map((c) => <Entra key={c.slug} className="parte" data-edita="prateleiras">{topo(c.nome, `/categoria/${c.slug}`)}<Carrossel produtos={c.produtos.slice(0, 10)} comprar={comprar} vendidos={maisVendidos} /></Entra>),
    frase: tem('frase') && g.frase && <Frase texto={g.frase} />,
    novidades: tem('novidades') && <Entra className="parte novidades" data-edita="novidades">{topo(g.novidadesTitulo)}<Carrossel produtos={novos} comprar={comprar} vendidos={maisVendidos} /></Entra>,
    colecoes: tem('colecoes') && cols.length > 0 && <Entra className="parte" data-edita="colecoes"><header className="meio"><h2 style={fonte}>{g.colecoesTitulo}</h2><p>{g.colecoesTexto}</p></header>
      <div className={`leque n${cols.length}`}>{cols.map((c) => <Leque key={c.id} c={c} />)}</div>
    </Entra>,
    chamada: tem('chamada') && chamada && <Entra className="parte" data-edita="chamada"><Chamada loja={loja} produto={chamada} fotos={g.mosaico.slice(0, 4)} outros={comFoto.filter((x) => x !== chamada)} comprar={comprar} /></Entra>,
    detalhe: tem('detalhe') && detalhe && <Entra className="parte" data-edita="detalhe"><header className="meio"><h2 style={fonte}>{g.detalheTitulo}</h2><p>{g.detalheTexto}</p></header><Detalhe key={detalhe.id} loja={loja} produto={detalhe} comprar={comprar} /></Entra>,
    vendidos: tem('vendidos') && <Entra className="parte" data-edita="vendidos">{topo(campeoes.length ? g.vendidosTitulo : 'Tudo da loja')}<ul className="grade">{vendidos.map((p) => <li key={p.id}><Cartao produto={p} comprar={comprar} vendido={maisVendidos.includes(p.id)} /></li>)}</ul></Entra>,
  };
  return <main>
    {abertura.length > 0 && <Abertura loja={loja} produtos={abertura} comprar={comprar} />}
    {naOrdem(g.ordem).map((k) => <Fragment key={k}>{partes[k]}</Fragment>)}
  </main>;
}
