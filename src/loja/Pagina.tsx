import { useEffect, useRef, useState } from 'react';
import { enderecoDe } from '../../compartilhado/catalogo.mjs';
import { escolhaDoGuia } from '../../compartilhado/medidas.mjs';
import type { Loja, Produto, Variante } from '../modelo';
import { antesDa, comDia, dinheiro, fotoDa, para, precoDa, primeira, temEstoque, voltar, zap } from '../util';
import { precoSocio } from './Clube';
import { CompreJunto } from './Junto';
import { Cartao, Coracao, FotoProduto, fundoDa, Icone, type Comprar } from './comum';
import { BotaoGuia, Certezas, Detalhes } from './Detalhes';
import { Escolhas } from './Escolhas';
import { AteQueHoras, CalcularFrete, diaDe } from './Frete';
import { letra } from './letra';
import { medir } from './Medir';
import { AviseMe, Estrelas, Opinioes } from './Opinioes';
import { Quantos } from './Quantos';
import { useTom } from './tom';
import { Valor } from './Valor';

export function Pagina({ loja, produto: p, outros, vendidos, comprar, levar, socio, email }: { levar: (l: { p: Produto; v: Variante }[]) => void; email?: string; loja: Loja; socio: boolean; produto: Produto; outros: Produto[]; vendidos: number[]; comprar: Comprar }) {
  const [valores, setValores] = useState(() => (p.variantes.find((x) => x.id === Number(new URLSearchParams(window.location.search).get('opcao'))) ?? primeira(p))?.valores ?? []); const [aberta, setAberta] = useState<string | null>(null); const [q, setQ] = useState(1);
  const v: Variante | undefined = p.variantes.find((x) => x.valores.join('|') === valores.join('|')); const max = v?.estoque ?? 999; const qtd = Math.min(q, Math.max(1, max));
  const foto = p.fotos.find((f) => f.arquivo === aberta) || fotoDa(p, valores); const preco = precoDa(p, v); const tem = v && temEstoque(v);
  const c = loja.clube; const doClube = c?.aberto && !socio ? precoSocio(loja, p, preco, v?.preco != null ? v.antes : p.antes) : preco; const antes = antesDa(p, v); const proprias = loja.entregas.map((e) => comDia(loja, e, p.preparo ?? 0)); const espera = p.clubeAte && !socio ? new Date(p.clubeAte).toLocaleString('pt-BR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : null;
  const perto = (o: Produto) => (o.categoria === p.categoria ? 2 : 0) + (p.sub && o.sub === p.sub && o.categoria === p.categoria ? 1 : 0); const juntos = [...outros].sort((a, b) => perto(b) - perto(a)).slice(0, 5); const w = loja.contato.whatsapp;
  const abrirFoto = (arquivo: string, valor: string | null) => { setAberta(arquivo); const o = p.opcoes.findIndex((x) => x.valores.some((y) => y.nome === valor)); if (o >= 0) { const c = p.variantes.find((x) => x.valores.every((y, j) => y === (j === o ? valor : valores[j]))); if (c) setValores(c.valores); } };
  const naFoto = Math.max(0, p.fotos.indexOf(foto!)); const passa = (d: number) => { const f = p.fotos[(naFoto + d + p.fotos.length) % p.fotos.length]; abrirFoto(f.arquivo, f.valor); }; const toque = useRef<number | null>(null); const mudaOpcao = (x: string[]) => { setValores(x); setAberta(null); };
  const opGuia = escolhaDoGuia(p.guia, p.opcoes); const guia = <BotaoGuia p={p} valores={valores} muda={mudaOpcao} />;
  const tom = useTom(foto); useEffect(() => { const w = p.variantes.find((x) => x.valores.join('|') === valores.join('|')) ?? p.variantes[0]; const t = setTimeout(() => w && medir('produto', [{ p, v: w, quantidade: 1 }]), 120); return () => clearTimeout(t); }, [p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return <main className="pagina" style={tom}>
    <nav className="pg-onde" aria-label="Onde você está"><button type="button" className="pg-volta" onClick={() => voltar(p.categoria ? `/categoria/${enderecoDe(p.categoria)}` : '/produtos')}><Icone n="antes" t={18} />Voltar</button><a {...para('/')}>Início</a>{p.categoria && <a {...para(`/categoria/${enderecoDe(p.categoria)}`)}>{p.categoria}</a>}{p.sub && <a {...para(`/categoria/${enderecoDe(p.categoria)}/${enderecoDe(p.sub)}`)}>{p.sub}</a>}<span>{p.nome}</span></nav>
    <div className="pg-duas">
      <div className={`pg-fotos-lado ${p.fotos.length > 1 ? 'varias' : ''}`}><div className="pg-palco" onTouchStart={(e) => { toque.current = e.touches[0].clientX; }} onTouchEnd={(e) => { const d = e.changedTouches[0].clientX - (toque.current ?? 0); if (p.fotos.length > 1 && Math.abs(d) > 46) passa(d < 0 ? 1 : -1); }}><i /><Coracao p={p} /><span key={foto?.arquivo} className="troca" onLoadCapture={(e) => { const m = e.target as HTMLImageElement; m.classList.toggle('deitada', m.naturalWidth > m.naturalHeight * 1.05); }}><FotoProduto foto={foto} nome={p.nome} pressa /></span>{!foto && <b style={letra(loja.visual.fonte)}>{p.nome}</b>}</div>
        {p.fotos.length > 1 && <div className="pg-fotos">{p.fotos.map((f, i) => <button key={f.arquivo} type="button" aria-label={`Foto ${i + 1}`} aria-pressed={f === foto} style={fundoDa(f)} onClick={() => abrirFoto(f.arquivo, f.valor)}><FotoProduto foto={f} nome="" /></button>)}</div>}</div>
      <div className="pg-lado">
        {(p.marca || p.novo || vendidos.includes(p.id)) && <p className="pg-marca">{vendidos.includes(p.id) ? <i>Mais vendido</i> : p.novo && <i>Novidade</i>}{p.marca}</p>}<h1 style={letra(loja.visual.fonte)}>{p.nome}</h1>{p.estrelas && <a className="pg-nota" href="#opinioes" onClick={(e) => { e.preventDefault(); document.getElementById('opinioes')?.scrollIntoView({ behavior: 'smooth' }); }}><Estrelas nota={p.estrelas.media} /><span>{p.estrelas.media.toLocaleString('pt-BR', { minimumFractionDigits: 1 })} ({p.estrelas.total} {p.estrelas.total === 1 ? 'opinião' : 'opiniões'})</span></a>}
        <Valor preco={preco} antes={antes ?? null} />
        {!espera && doClube < preco && <a className="cb-linha" href="/clube"><span>{c!.nome}: {dinheiro(doClube)}</span><b>Ver</b></a>}{p.clubeAte && socio && <p className="cb-linha"><span>Abriu antes para você</span></p>}
        {p.descricao && <p className={`pg-texto ${p.descricao.length > 220 ? 'curta' : ''}`}>{p.descricao}</p>}
        <Escolhas produto={p} valores={valores} rotulos acabados={loja.avisa} muda={mudaOpcao} guia={guia} ondeGuia={opGuia} />
        {opGuia < 0 && guia}
        {espera ? <div className="cb-espera"><p>Primeiro para quem é do clube. Abre para todos em {espera}.</p><a className="botao" href="/clube">Entrar e comprar antes</a></div> : !tem ? <AviseMe key={v?.id} loja={loja} p={p} v={v} email={email} /> : <div className="pg-compra"><Quantos q={qtd} max={max} nome={p.nome} muda={(x) => setQ(Math.max(1, x))} /><button type="button" className="botao" onClick={() => comprar(p, v, qtd)}>Pôr na sacola</button></div>}
        {tem && !espera && <div className="app-compra"><span><small>{valores.join(', ') || p.nome}</small><b>{dinheiro(preco * qtd)}</b></span><button type="button" className="botao" onClick={() => comprar(p, v, qtd)}>Pôr na sacola</button></div>}
        {tem && v.estoque !== null && v.estoque <= 3 && <p className="pg-restam">{v.estoque === 1 ? 'Último em estoque' : `Só ${v.estoque} em estoque`}</p>}
        <Certezas loja={loja} />
        {v && (loja.cotar || loja.gratis.length > 0 || loja.entregas.some((e) => e.ceps)) ? <CalcularFrete itens={[{ variante: v.id, quantidade: qtd }]} /> : <><ul className="pg-entregas">{proprias.map((e) => <li key={e.id}><span>{e.nome}{diaDe(e) && <small>{diaDe(e)}</small>}</span><b>{e.preco ? dinheiro(e.preco) : 'Grátis'}{e.preco > 0 && e.gratisAcima !== null && `, grátis a partir de ${dinheiro(e.gratisAcima)}`}</b></li>)}</ul><AteQueHoras l={proprias} /></>}
        {w && <a className="pg-zap" href={zap(w, `Oi! Tenho uma dúvida sobre ${p.nome}: ${window.location.href}`)} target="_blank" rel="noreferrer">Tirar uma dúvida no WhatsApp</a>}
      </div>
    </div>
    <Detalhes loja={loja} p={p} foto={p.fotos.find((f) => f !== foto && f.valor === foto?.valor) ?? foto} valores={valores} muda={mudaOpcao} />
    <CompreJunto loja={loja} p={p} produtos={outros} socio={socio} valores={valores} muda={mudaOpcao} levar={levar} />
    <Opinioes loja={loja} p={p} />
    {juntos.length > 0 && <section className="parte"><header className="pontas fina"><h2 style={letra(loja.visual.fonte)}>Veja também</h2><a {...para(p.categoria ? `/categoria/${enderecoDe(p.categoria)}` : '/produtos')}>Ver todos</a></header><ul className="grade">{juntos.map((o) => <li key={o.id}><Cartao produto={o} comprar={comprar} vendido={vendidos.includes(o.id)} /></li>)}</ul></section>}
  </main>;
}
