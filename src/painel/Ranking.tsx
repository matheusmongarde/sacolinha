import { useEffect, useRef, useState } from 'react';
import { useNoLugar } from '../util';
import { Ic, NaoAbriu, Titulo, useBusca } from './comum';
import { Regua } from './Riscos';

const SITE = 'https://mamaevireidev.com.br';
type Projeto = { posicao: number; nome: string; descricao: string; pontos: number; logo: string | null; url: string; variacao: number | 'novo' | null };
type Dados = { fecha: number | null; total: number; pagina: number; paginas: number; podio: Projeto[]; itens: Projeto[] };
const pontos = (n: number) => `${n.toLocaleString('pt-BR')} ${n === 1 ? 'ponto' : 'pontos'}`;

function Logo({ p }: { p: Projeto }) {
  const [falhou, setFalhou] = useState(false); return <span className="rk-logo">{p.logo && !falhou ? <img src={`/api/painel/ranking/logo/${p.logo}`} alt="" loading="lazy" onError={() => setFalhou(true)} /> : p.nome.slice(0, 1).toUpperCase()}</span>;
}
/** Quanto falta para o ranking zerar e começar outra semana. */
function Relogio({ ate }: { ate: number }) {
  const [agora, setAgora] = useState(Date.now); useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 1000); return () => clearInterval(t); }, []); const s = Math.floor((ate - agora) / 1000); if (s <= 0) return null;
  const l = [[Math.floor(s / 86400), 'd'], [Math.floor(s / 3600) % 24, 'h'], [Math.floor(s / 60) % 60, 'min'], [s % 60, 's']] as const;
  return <p className="rk-relogio" role="timer" aria-label="Tempo até o ranking zerar"><span>Zera em</span>{l.map(([n, u]) => <b key={u}>{String(n).padStart(2, '0')}<small>{u}</small></b>)}</p>;
}
function Subiu({ v }: { v: Projeto['variacao'] }) {
  if (!v) return <span className="rk-var" />; if (v === 'novo') return <span className="rk-var">novo</span>;
  return <span className={`rk-var ${v > 0 ? 'sobe' : 'cai'}`} aria-label={`${v > 0 ? 'Subiu' : 'Caiu'} ${Math.abs(v)}`}><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={v > 0 ? 'M12 19V5M6 11l6-6 6 6' : 'M12 5v14M6 13l6 6 6-6'} /></svg>{Math.abs(v)}</span>;
}

/** O ranking semanal de projetos do Mamãe Virei Dev, ao vivo. */
export function Ranking() {
  const [pagina, setPagina] = useNoLugar('ranking-pagina', 1); const { d, erro, denovo } = useBusca<Dados>(`/painel/ranking?pagina=${pagina}`); const [antes, setAntes] = useState<Dados | null>(d); useEffect(() => { if (d) setAntes(d); }, [d]); const r = d ?? antes; const topo = useRef<HTMLDivElement>(null);
  const vai = (n: number) => { setPagina(n); topo.current?.scrollIntoView({ block: 'start' }); };
  const pe = r && r.paginas > 1 && r.itens.length > 0 && <nav className="paginas" aria-label="Páginas do ranking"><button type="button" className="bt-ic" disabled={pagina <= 1} onClick={() => vai(pagina - 1)} aria-label="Página anterior"><Ic n="antes" /></button><span>{r.itens[0].posicao} a {r.itens.at(-1)!.posicao} de {r.total}</span><button type="button" className="bt-ic" disabled={pagina >= r.paginas} onClick={() => vai(pagina + 1)} aria-label="Próxima página"><Ic n="depois" /></button></nav>;
  return <div className="rk" ref={topo}><Titulo lado={<a className="bt forte" href={SITE} target="_blank" rel="noreferrer"><Ic n="mais" />Colocar meu projeto</a>}>Ranking</Titulo>
    {!r ? erro && <NaoAbriu erro={erro} denovo={denovo} /> : <>
      <header className="rk-topo"><h2>{r.total.toLocaleString('pt-BR')} <i>projetos na semana</i></h2>{r.fecha && <Relogio ate={r.fecha} />}</header>
      {pagina === 1 && r.podio.length > 0 && <ol className="rk-podio" aria-label="Pódio da semana">{r.podio.map((p, i) => <li key={p.url} className={`lugar${i + 1}`}><a href={p.url} target="_blank" rel="noreferrer" title={p.descricao}><Logo p={p} /><b>{p.nome}</b><span>{pontos(p.pontos)}</span></a><i aria-hidden="true"><em>{i + 1}</em></i></li>)}</ol>}
      <ol className="cartao rk-lista" start={r.itens[0]?.posicao}>{r.itens.map((p) => <li key={p.url}><a href={p.url} target="_blank" rel="noreferrer"><em>{p.posicao}</em><Logo p={p} /><span className="rk-nome"><b>{p.nome}</b><small>{p.descricao}</small></span><Regua n={40} partes={[{ v: p.pontos, c: 'r1' }, { v: Math.max(0, (r.podio[0]?.pontos ?? p.pontos) - p.pontos), c: '' }]} /><Subiu v={p.variacao} /><strong>{pontos(p.pontos)}</strong></a></li>)}</ol>{pe}
      <a className="cartao rk-chama" href={SITE} target="_blank" rel="noreferrer"><b>Quer o seu projeto nos primeiros lugares?</b><span className="bt forte">Colocar no ranking<Ic n="fora" t={16} /></span></a></>}</div>;
}
