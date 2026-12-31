import { dinheiro } from '../util';
import { Chamar } from './Chamar';
import { dataCurta, Ic, Mini, usePainel, usePode } from './comum';

const DIA = 864e5; export type Oferecer = { id: number; nome: string; slug: string; preco: number; foto: string | null; fundo: string | null; n: number; quando: number | null };
const mesDe = (t: number) => new Date(t).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
/** A vida da pessoa na loja: cada barra é uma compra, na altura do valor. Depois da última, o vazio ou o dia em que ela costuma voltar. */
export function Vida({ compras, ritmo, atrasou, abrir }: { compras: { t: number; v: number; numero: number }[]; ritmo: number | null; atrasou: boolean; abrir: (n: number) => void }) {
  const { faz } = usePode(); if (!compras.length) return null; const hoje = Date.now(); const ult = compras.at(-1)!.t; const volta = ritmo && !atrasou ? Math.max(hoje, ult + ritmo * DIA) : null; const ini = Math.min(compras[0].t, hoje - 60 * DIA) - 3 * DIA; const fim = (volta ?? hoje) + 2 * DIA; const x = (t: number) => ((t - ini) / (fim - ini)) * 100; const max = Math.max(...compras.map((c) => c.v), 1);
  const meses: number[] = []; const d = new Date(ini); d.setDate(1); d.setHours(0, 0, 0, 0); d.setMonth(d.getMonth() + 1); while (d.getTime() < hoje) { meses.push(d.getTime()); d.setMonth(d.getMonth() + 1); } const passo = Math.ceil(meses.length / 8); const dias = Math.floor((hoje - ult) / DIA);
  return <div className="vd"><div className="vd-campo">{atrasou && <span className="vd-vazio" style={{ left: `${x(ult)}%`, right: `${100 - x(hoje)}%` }}><b>{dias} dias sem comprar</b></span>}
    {compras.map((c) => <button key={c.numero} type="button" style={{ left: `${x(c.t)}%`, height: `${faz('valores') ? 14 + (c.v / max) * 86 : 60}%` }} aria-label={`${dataCurta(c.t)}${faz('valores') ? `, ${dinheiro(c.v)}` : ''}`} onClick={() => abrir(c.numero)}><span>{dataCurta(c.t)}{faz('valores') && <b>{dinheiro(c.v)}</b>}</span></button>)}
    {volta && <span className="vd-volta" style={{ left: `${x(volta)}%` }}><b>{volta - hoje < DIA ? 'Costuma voltar por agora' : `Costuma voltar até ${dataCurta(volta)}`}</b></span>}</div>
    <div className="vd-meses">{meses.filter((_, i) => i % passo === 0).map((m) => <span key={m} style={{ left: `${x(m)}%` }}>{mesDe(m)}</span>)}</div></div>;
}
/** O que oferecer agora, com o porquê e a mensagem já com o link do produto. */
export function ParaOferecer({ itens, nome, tel }: { itens: Oferecer[]; nome: string; tel: string }) {
  const { loja } = usePainel(); if (!itens.length) return null;
  return <section className="cartao of"><h2>O que oferecer</h2><ul>{itens.map((p) => <li key={p.id}><Mini foto={p.foto} fundo={p.fundo} nome={p.nome} /><b>{p.nome}</b><span>{dinheiro(p.preco)}</span><small>{p.n ? `${p.n} ${p.n === 1 ? 'pessoa' : 'pessoas'} com o mesmo gosto ${p.n === 1 ? 'levou' : 'levaram'}` : `Levou em ${dataCurta(p.quando!)}`}</small>
    <Chamar tel={tel} nome="Oferecer" motivo={`Ofereceu ${p.nome}`.slice(0, 80)} texto={`Oi, ${nome}! Aqui é da ${loja.nome}. ${p.n ? `Lembrei de você quando vi ${p.nome}. Acho que combina com o que você gosta` : `Você levou ${p.nome} com a gente. Se quiser outro, ainda tem`}: ${window.location.origin}/p/${p.slug}`} /></li>)}</ul></section>;
}
export const Como = ({ como }: { como: string }) => <i className="fi-ic"><Ic n={como === 'email' ? 'email' : 'zap'} /></i>;
