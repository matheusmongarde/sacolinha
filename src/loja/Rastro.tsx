import { useEffect, useMemo, useRef, useState } from 'react';
import type { Caminho, Ponto } from '../modelo';
import brasil from './brasil.json';

const FASE = { andando: 'A caminho', chegando: 'Chega hoje', retirar: 'Esperando você buscar', problema: 'A entrega teve um problema', entregue: 'Chegou' };
const hora = (t: number) => new Date(t).toLocaleString('pt-BR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).replace('.', '');
const longe = (a: Ponto, b: Ponto) => Math.hypot(a.x - b.x, a.y - b.y);
/** Uma curva leve de uma cidade à outra, sempre para o mesmo lado. */
const curva = (a: Ponto, b: Ponto) => { const k = 0.16; return `Q${((a.x + b.x) / 2 + (b.y - a.y) * k).toFixed(1)},${((a.y + b.y) / 2 - (b.x - a.x) * k).toFixed(1)} ${b.x},${b.y}`; };

/** O Brasil, as cidades por onde o pacote passou e o que falta. O desenho é nosso: nada é pedido a site de mapa. */
export default function Rastro({ r, painel = false, marcado = null }: { r: Caminho; painel?: boolean; marcado?: number | null }) {
  const caixa = useRef<HTMLDivElement>(null); const [t, setT] = useState({ w: 600, h: 460 }); const [passa, setSel] = useState<number | null>(null); const sel = passa ?? marcado;
  useEffect(() => { const o = new ResizeObserver(([e]) => setT({ w: e.contentRect.width || 1, h: e.contentRect.height || 1 })); o.observe(caixa.current!); return () => o.disconnect(); }, []);
  const v = useMemo(() => {
    const p: (Ponto & { cidade: string; ids: number[] })[] = []; for (const x of r.passos) { if (!x.ponto) continue; const u = p.at(-1); if (u && longe(u, x.ponto) < 0.6) u.ids.push(x.id); else p.push({ ...x.ponto, cidade: x.cidade, ids: [x.id] }); }
    const fim = r.destino.ponto; const todos = [...p, ...(fim ? [fim] : [])]; if (!todos.length) return null; const xs = todos.map((q) => q.x); const ys = todos.map((q) => q.y); const w = Math.max(...xs) - Math.min(...xs); const h = Math.max(...ys) - Math.min(...ys); const lado = Math.max(w * 1.45, h * 1.45, 46);
    return { p, fim, ultimo: p.at(-1), box: [(Math.max(...xs) + Math.min(...xs) - lado) / 2, (Math.max(...ys) + Math.min(...ys) - lado) / 2, lado] as const, chegou: Boolean(fim && p.length && longe(p.at(-1)!, fim) < 0.6) };
  }, [r]);
  const onde = [...r.passos].reverse().find((x) => x.cidade); const px = v ? v.box[2] / Math.min(t.w, t.h) : 1;
  const nomes: { x: number; y: number; n: string }[] = !v ? [] : [...(v.p.length > 1 ? [{ ...v.p[0], n: v.p[0].cidade }] : []), ...(v.fim && !v.chegou ? [{ ...v.fim, n: r.destino.cidade }] : []), ...(v.ultimo ? [{ ...v.ultimo, n: v.ultimo.cidade }] : [])]; const meio = v ? v.box[0] + v.box[2] / 2 : 0;
  // Nomes que cairiam um em cima do outro: fica o mais importante, que é o último.
  const cabem = nomes.filter((a, i) => !nomes.slice(i + 1).some((b) => Math.abs(a.y - b.y) < 20 * px && Math.abs(a.x - b.x) < 130 * px));
  const mapa = <div className="ra-mapa" ref={caixa}>{v ? <svg viewBox={`${v.box[0]} ${v.box[1]} ${v.box[2]} ${v.box[2]}`} role="img" aria-label={`Mapa: ${r.passos.filter((x) => x.cidade).map((x) => x.cidade).join(', ')}. Destino: ${r.destino.cidade}.`}>
      <g className="ra-uf">{Object.entries(brasil).map(([k, d]) => <path key={k} d={d} />)}</g>
      {v.fim && v.ultimo && !v.chegou && <path className="ra-falta" d={`M${v.ultimo.x},${v.ultimo.y}${curva(v.ultimo, v.fim)}`} strokeDasharray={`${1 * px} ${9 * px}`} />}
      {v.p.length > 1 && <path key={v.p.length} className="ra-foi" pathLength={1} d={`M${v.p[0].x},${v.p[0].y}${v.p.slice(1).map((b, i) => curva(v.p[i], b)).join('')}`} />}
      {v.p.slice(0, -1).map((q) => <circle key={q.ids[0]} className={sel !== null && q.ids.includes(sel) ? 'ra-ponto on' : 'ra-ponto'} cx={q.x} cy={q.y} r={(sel !== null && q.ids.includes(sel) ? 9 : 5.5) * px} />)}
      {v.fim && !v.chegou && <circle className="ra-fim" cx={v.fim.x} cy={v.fim.y} r={7 * px} />}
      {v.ultimo && <>{r.fase !== 'entregue' && <circle className="ra-pulso" cx={v.ultimo.x} cy={v.ultimo.y} r={11 * px} />}<circle className="ra-aqui" cx={v.ultimo.x} cy={v.ultimo.y} r={10 * px} /></>}
      {cabem.map((q) => { const esq = q.x > meio; return <text key={`${q.n}${q.x}`} x={q.x + (esq ? -17 : 17) * px} y={q.y + 5 * px} textAnchor={esq ? 'end' : 'start'} fontSize={15 * px} strokeWidth={5 * px}>{q.n}</text>; })}
    </svg> : <p>O mapa aparece quando o pacote passar pela primeira cidade.</p>}</div>; if (!painel) return mapa;
  return <>{mapa}
    <div className="ra-diz"><h2>{onde ? `${onde.cidade}, ${onde.uf}` : FASE[r.fase]}</h2>{onde && <p className="ra-agora">{FASE[r.fase]}</p>}
      <ol>{[...r.passos].reverse().map((x) => <li key={x.id} tabIndex={0} onPointerEnter={() => setSel(x.id)} onPointerLeave={() => setSel(null)} onFocus={() => setSel(x.id)} onBlur={() => setSel(null)}><b>{x.texto}</b><span>{x.cidade && `${x.cidade} ${x.uf}, `}{hora(x.quando)}</span></li>)}</ol></div></>;
}
