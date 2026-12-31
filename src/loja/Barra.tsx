import { useEffect, useRef, useState } from 'react';
import { categoriasDe, emOferta, enderecoDe } from '../../compartilhado/catalogo.mjs';
import type { Colecao, Loja, Produto } from '../modelo';
import { achado, dinheiro, ir, menorPreco, para, srcFoto, useRota } from '../util';
import { FotoProduto, fundoDa, Icone } from './comum';
import { letra } from './letra';

export const Marca = ({ loja }: { loja: Loja }) => <a className="marca" {...para('/')} style={letra(loja.visual.fonte)}>{loja.pagina.logo ? <img src={srcFoto(loja.pagina.logo)} alt={loja.nome} /> : <>{loja.nome}<i /></>}</a>;

function Janela({ aberta, fechar, nome, classe, children }: { aberta: boolean; fechar: () => void; nome: string; classe: string; children: React.ReactNode }) {
  const d = useRef<HTMLDialogElement>(null);
  useEffect(() => { const x = d.current!; if (aberta && !x.open) x.showModal(); if (!aberta && x.open) x.close(); }, [aberta]);
  return <dialog ref={d} className={classe} aria-label={nome} onClose={fechar} onClick={(e) => { if (e.target === d.current) fechar(); }}>{aberta && children}</dialog>;
}

function Busca({ produtos, fechar }: { produtos: Produto[]; fechar: () => void }) {
  const [t, setT] = useState(''); const q = t.trim(); const l = produtos.filter((p) => !q || achado(p, q)); const tudo = `/produtos?q=${encodeURIComponent(q)}`;
  return <form className="b-dentro" onSubmit={(e) => { e.preventDefault(); if (q && l.length) { ir(tudo); fechar(); } }}><header><Icone n="busca" t={24} /><input type="search" autoFocus value={t} onChange={(e) => setT(e.target.value)} placeholder="O que você procura?" aria-label="Buscar produto" /><button type="button" className="redondo" onClick={fechar} aria-label="Fechar"><Icone n="fechar" /></button></header>
    {l.length ? <ul>{l.slice(0, 8).map((p) => <li key={p.id}><a {...para(`/p/${p.slug}`, fechar)}><span className="mini" style={fundoDa(p.fotos[0])}><FotoProduto foto={p.fotos[0]} nome="" /></span><span><b>{p.nome}</b>{p.categoria}</span><em>{dinheiro(menorPreco(p).valor)}</em></a></li>)}</ul> : <p>Nada com “{q}”.</p>}{q && l.length > 8 && <a className="botao b-tudo" {...para(tudo, fechar)}>Ver os {l.length} produtos</a>}</form>;
}

export function Barra({ loja, produtos, colecoes, quantos, abrir, avisos = 0 }: { avisos?: number; loja: Loja; produtos: Produto[]; colecoes: Colecao[]; quantos: number; abrir: () => void }) {
  const [busca, setBusca] = useState(false); const [menu, setMenu] = useState(false); const cats = categoriasDe(produtos, loja.pagina.categorias); const temOferta = produtos.some(emOferta); const links = colecoes.filter((c) => c.produtos.some((id) => produtos.some((p) => p.id === id)) && !cats.some((x) => x.slug === enderecoDe(c.nome)));
  const rota = useRota(); const semApp = rota === '/fechar' || rota.startsWith('/p/') || rota.startsWith('/pedido/');
  return <><header className="barra-loja" data-edita="marca">
    <nav aria-label="Categorias">{cats.slice(0, 8).map((c) => <div key={c.slug}><a {...para(`/categoria/${c.slug}`)} aria-current={rota.startsWith(`/categoria/${c.slug}`) ? 'page' : undefined}>{c.nome}</a>{c.subs.length > 1 && <ul>{c.subs.map((x) => <li key={x.slug}><a {...para(`/categoria/${c.slug}/${x.slug}`)}>{x.nome}<small>{x.quantos}</small></a></li>)}</ul>}</div>)}{temOferta && <a className="bl-of" {...para('/produtos?oferta=1')}>Ofertas</a>}</nav>
    <Marca loja={loja} />
    <div className="bl-acoes"><button type="button" className="bl-campo" onClick={() => setBusca(true)}><Icone n="busca" t={18} />O que você procura?</button><a className="redondo sacola-bt" {...para('/conta')} aria-label={avisos ? `Sua conta, ${avisos} ${avisos === 1 ? 'novidade' : 'novidades'}` : 'Sua conta'}><Icone n="pessoa" />{avisos > 0 && <b key={avisos}>{avisos}</b>}</a><a className="redondo" {...para('/favoritos')} aria-label="Favoritos"><Icone n="coracao" /></a><button type="button" className="redondo sacola-bt" onClick={abrir} aria-label={`Sacola, ${quantos} ${quantos === 1 ? 'item' : 'itens'}`}><Icone n="sacola" />{quantos > 0 && <b key={quantos}>{quantos}</b>}</button><button type="button" className="bl-menu" onClick={() => setMenu(true)} aria-label="Menu"><Icone n="menu" t={26} /></button></div>
    <Janela aberta={busca} fechar={() => setBusca(false)} nome="Buscar" classe="busca-loja"><Busca produtos={produtos} fechar={() => setBusca(false)} /></Janela>
    <Janela aberta={menu} fechar={() => setMenu(false)} nome="Menu" classe="menu-loja"><header><Marca loja={loja} /><button type="button" className="redondo" onClick={() => setMenu(false)} aria-label="Fechar"><Icone n="fechar" /></button></header><nav style={letra(loja.visual.fonte)}><a {...para('/produtos', () => setMenu(false))}>Tudo</a>{cats.map((c) => <a key={c.slug} {...para(`/categoria/${c.slug}`, () => setMenu(false))}>{c.nome}</a>)}{temOferta && <a {...para('/produtos?oferta=1', () => setMenu(false))}>Ofertas</a>}{links.map((c) => <a key={c.id} {...para(`/c/${c.slug}`, () => setMenu(false))}>{c.nome}</a>)}{loja.clube?.aberto && <a href="/clube">{loja.clube.nome}</a>}<a {...para('/conta', () => setMenu(false))}>Sua conta</a></nav></Janela>
  </header>
  {!semApp && <nav className="app-barra" aria-label="Atalhos"><a {...para('/')} aria-current={rota === '/' ? 'page' : undefined}><Icone n="casa" t={23} />Início</a><a {...para('/produtos')} aria-current={rota === '/produtos' || /^\/c(ategoria)?\//.test(rota) ? 'page' : undefined}><Icone n="grade" t={23} />Produtos</a><button type="button" onClick={() => setBusca(true)}><Icone n="busca" t={23} />Buscar</button><button type="button" className="sacola-bt" onClick={abrir}><Icone n="sacola" t={23} />Sacola{quantos > 0 && <b key={quantos}>{quantos}</b>}</button></nav>}</>;
}
