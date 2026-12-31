import { useId, useRef, useState, type CSSProperties } from 'react';

const dm = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
/** Curva que passa pelos pontos sem inventar pico entre eles. */
const curva = (p: [number, number][]) => p.map(([x, y], i) => { if (!i) return `M${x} ${y}`; const [a, b] = p[i - 1]; const m = (a + x) / 2; return `C${m} ${b} ${m} ${y} ${x} ${y}`; }).join('');
/** O período contra o período anterior, dia a dia. Passe o dedo ou use as setas. */
export function Linha({ agora, antes, dias, fala, hoje }: { agora: number[]; antes: number[]; dias: string[]; fala: (v: number) => string; hoje: boolean }) {
  const [s, setS] = useState<number | null>(null); const c = useRef<HTMLDivElement>(null); const id = useId(); const n = agora.length; const max = Math.max(...agora, ...antes, 1) * 1.08; const min = Math.min(0, ...agora, ...antes); const X = (i: number) => (n < 2 ? 50 : (i / (n - 1)) * 100); const Y = (v: number) => 100 - ((v - min) / (max - min)) * 100;
  const pts = agora.map((v, i) => [X(i), Y(v)] as [number, number]); const cheios = hoje && n > 1 ? pts.slice(0, -1) : pts; const era = antes.map((v, i) => [X(i), Y(v)] as [number, number]); const melhor = agora.indexOf(Math.max(...agora)); const i = s ?? melhor;
  const acha = (x: number) => { const r = c.current!.getBoundingClientRect(); setS(Math.max(0, Math.min(n - 1, Math.round(((x - r.left) / r.width) * (n - 1))))); }; const marcas = [0, Math.round((n - 1) / 3), Math.round(((n - 1) * 2) / 3), n - 1].filter((x, k, l) => l.indexOf(x) === k);
  return <figure className="gl"><div ref={c} className="gl-area" tabIndex={0} role="img" aria-label={`Melhor dia: ${dm(dias[melhor])}, ${fala(agora[melhor])}. Use as setas para ver cada dia.`} onPointerMove={(e) => acha(e.clientX)} onPointerDown={(e) => acha(e.clientX)} onPointerLeave={() => setS(null)} onBlur={() => setS(null)} onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setS(Math.max(0, Math.min(n - 1, i + (e.key === 'ArrowRight' ? 1 : -1)))); } }}>
    {[25, 50, 75].map((y) => <i key={y} className="gl-grade" style={{ top: `${y}%` }} />)}
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--coral)" stopOpacity=".3" /><stop offset="1" stopColor="var(--coral)" stopOpacity="0" /></linearGradient></defs>
      <path className="gl-antes" d={curva(era)} />{cheios.length > 1 && <path d={`${curva(cheios)}L${cheios.at(-1)![0]} 100L0 100Z`} fill={`url(#${id})`} />}<path className="gl-agora" d={curva(cheios)} />{hoje && n > 1 && <path className="gl-hoje" d={curva(pts.slice(-2))} />}</svg>
    {s !== null && <i className="gl-fio" style={{ left: `${X(i)}%` }} />}<i className="gl-ponto" style={{ left: `${X(i)}%`, top: `${Y(agora[i])}%` }} />
    {(s !== null || agora[i] > 0) && <div className={`gl-dica ${X(i) > 80 ? 'esq' : X(i) < 20 ? 'dir' : ''}`} style={{ left: `${X(i)}%`, top: `${Math.max(26, Y(agora[i]))}%` }}><small>{s === null ? `Melhor dia, ${dm(dias[i])}` : hoje && i === n - 1 ? 'Hoje, até agora' : dm(dias[i])}</small><b>{fala(agora[i])}</b>{s !== null && <small>antes, {fala(antes[i] ?? 0)}</small>}</div>}</div>
    <p aria-hidden="true">{marcas.map((m) => <span key={m} style={{ left: `${X(m)}%` }}>{hoje && m === n - 1 ? 'hoje' : dm(dias[m])}</span>)}</p></figure>;
}
export type Fatia = { k: string; nome: string; v: number; cor: string };
/** Cem riscos: cada um é R$ 1 de cada R$ 100 que entraram. A conta sempre fecha em cem. */
export const emCem = (l: Fatia[]) => { const t = l.reduce((s, x) => s + x.v, 0) || 1; const r = l.map((x) => ({ ...x, n: Math.floor((x.v / t) * 100), resto: ((x.v / t) * 100) % 1 })); let falta = 100 - r.reduce((s, x) => s + x.n, 0); for (const x of [...r].sort((a, b) => b.resto - a.resto)) { if (falta <= 0) break; x.n += 1; falta -= 1; } return r; };
export function Cem({ l, sobre, muda }: { l: (Fatia & { n: number })[]; sobre: string | null; muda: (k: string | null) => void }) {
  return <div className={`cem ${sobre ? 'olha' : ''}`} aria-hidden="true" onPointerLeave={() => muda(null)}>{l.flatMap((x) => Array.from({ length: x.n }, (_, i) => <i key={`${x.k}${i}`} className={sobre === x.k ? 'on' : ''} style={{ color: x.cor }} onPointerEnter={() => muda(x.k)} />))}</div>;
}
/** A volta inteira em riscos, cada parte na sua cor. */
export function Rosca({ l, sobre, muda, children }: { l: Fatia[]; sobre: string | null; muda: (k: string | null) => void; children: React.ReactNode }) {
  const n = 76; const t = l.reduce((s, x) => s + x.v, 0) || 1; let soma = 0; const ate = l.map((x) => (soma += (x.v / t) * n)); const de = (i: number) => l[Math.max(0, ate.findIndex((x) => i + 0.5 <= x))] ?? l[l.length - 1];
  return <div className="rosca"><svg viewBox="0 0 100 100" aria-hidden="true" onPointerLeave={() => muda(null)}>{Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 - Math.PI / 2; const x = de(i); const R = sobre === x.k ? 49 : 47; return <line key={i} x1={50 + 38 * Math.cos(a)} y1={50 + 38 * Math.sin(a)} x2={50 + R * Math.cos(a)} y2={50 + R * Math.sin(a)} stroke={x.cor} opacity={sobre && sobre !== x.k ? .3 : 1} onPointerEnter={() => muda(x.k)} />; })}</svg><div>{children}</div></div>;
}
export function Faisca({ v, cor = 'var(--t1)' }: { v: number[]; cor?: string }) {
  const m = Math.max(...v, 1); const p = v.map((x, i) => [(i / Math.max(1, v.length - 1)) * 100, 28 - (x / m) * 25] as [number, number]); return <svg className="faisca" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><path d={curva(p)} style={{ stroke: cor } as CSSProperties} /></svg>;
}
