import { useState, type CSSProperties, type ReactNode } from 'react';
import type { Analise } from './comum';
import { dinheiro } from '../util';

/** Tudo que é medida no painel leve é feito de risquinhos finos: régua, arco e gráfico. */
export function Regua({ partes, n = 60 }: { partes: { v: number; c: string }[]; n?: number }) {
  const soma = partes.reduce((s, p) => s + p.v, 0); let ate = 0; const l: string[] = []; if (soma > 0) partes.forEach((p) => { ate += p.v; const fim = Math.max(Math.round((ate / soma) * n), p.v > 0 ? l.length + 1 : 0); while (l.length < fim && l.length < n) l.push(p.c); }); while (l.length < n) l.push('');
  return <span className="regua" aria-hidden="true">{l.map((c, i) => <i key={i} className={c} />)}</span>;
}
/** `risco` é onde a conta deve fechar. */
export function ArcoRiscos({ parte, cor = '', risco, children }: { parte: number; cor?: string; risco?: number; children: ReactNode }) {
  const n = 57; const p = Math.max(0, Math.min(1, parte)); const alvo = risco !== undefined && risco < 1 && risco > p ? Math.round(risco * (n - 1)) : -1;
  return <div className="arco-r2"><svg viewBox="0 0 200 104" aria-hidden="true">{Array.from({ length: n }, (_, i) => { const a = Math.PI * (1 - i / (n - 1)); const x = Math.cos(a); const y = Math.sin(a); return <line key={i} className={i === alvo ? 'alvo' : p > 0 && i / (n - 1) <= p ? `on ${cor}` : ''} x1={100 + 82 * x} y1={100 - 82 * y} x2={100 + (i === alvo ? 104 : 96) * x} y2={100 - (i === alvo ? 104 : 96) * y} />; })}</svg><div>{children}</div></div>;
}
const dia = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
export function GraficoRiscos({ serie }: { serie: Analise['serie'] }) {
  const [q, setQ] = useState<number | null>(null); const cada = Math.max(1, Math.round(120 / serie.length)); const max = Math.max(...serie.map((x) => x.total), 1); const alto = serie.findIndex((x) => x.total === max && x.total > 0); const m = q ?? alto; const s = serie[m];
  return <figure className="gr" aria-label={s ? `Melhor dia, ${dia(serie[Math.max(alto, 0)].dia)}, ${dinheiro(max)}` : 'Sem vendas no período'} onPointerLeave={() => setQ(null)}><div>{serie.map((x, i) => <span key={x.dia} className={i === m ? 'on' : ''} onPointerEnter={() => setQ(i)}>{Array.from({ length: cada }, (_, k) => <i key={k} style={{ height: `${Math.max(2, (x.total / max) * 100)}%` }} />)}</span>)}{s && <b className="gr-diz" style={{ '--x': `${((m + 0.5) / serie.length) * 100}%`, '--y': `${(s.total / max) * 100}%` } as CSSProperties}>{dinheiro(s.total)}<small>{dia(s.dia)}</small></b>}</div><figcaption>{[0, Math.floor(serie.length / 2), serie.length - 1].map((i) => <span key={i}>{dia(serie[i].dia)}</span>)}</figcaption></figure>;
}
/** Um risco por dia: dá para ver, de longe, se ainda vende. */
export const Dias = ({ v }: { v: number[] }) => { const l = v.length ? v : Array.from({ length: 30 }, () => 0); const m = Math.max(...l, 1); return <span className="dias-r" aria-hidden="true">{l.map((x, i) => <i key={i} className={x ? 'on' : ''} style={{ height: `${Math.max(6, (x / m) * 100)}%` }} />)}</span>; };
