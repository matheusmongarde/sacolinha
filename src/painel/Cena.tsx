import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import type { Foto, LojaDona } from '../modelo';
import { cores, FotoProduto } from '../loja/comum';
import { tomDe, useTom } from '../loja/tom';
import type { Passo } from './recorte';

export type Corte = { saida: HTMLCanvasElement; x: number; y: number };
const CURVA = 'cubic-bezier(.2, .8, .2, 1)';

/** A abertura da loja se montando ao vivo: a foto crua entra, o fundo some e o produto voa para o lugar dele. */
export function Cena({ loja, foto, crua, passo, corte, fim, comFundo, children }: { loja: LojaDona; foto?: Foto; crua?: HTMLCanvasElement; passo: Passo | null; corte: Corte | null; fim: () => void; comFundo: () => void; children: ReactNode }) {
  const caixa = useRef<HTMLDivElement>(null); const alvo = useRef<HTMLDivElement>(null); const base = useRef<HTMLDivElement>(null); const solto = useRef<HTMLDivElement>(null); const luz = useRef<HTMLElement>(null);
  const daFoto = useTom(foto); const acabou = useRef(fim); acabou.current = fim;
  const tom = (corte ? tomDe(corte.saida) : crua ? { '--h': '90', '--c': '.004' } : daFoto) as CSSProperties;

  useLayoutEffect(() => { if (crua && base.current) base.current.replaceChildren(crua); }, [crua]);
  useEffect(() => {
    if (!corte || !crua) return undefined;
    const c = caixa.current!.getBoundingClientRect(); const b = base.current!.getBoundingClientRect(); const a = alvo.current!.getBoundingClientRect(); const s = solto.current!; const { saida, x, y } = corte;
    const k = b.width / crua.width; const f = Math.min(a.width / saida.width, a.height / saida.height); const w = saida.width * f; const h = saida.height * f;
    const l = a.left - c.left + (a.width - w) / 2; const t = a.top - c.top + (a.height - h) / 2; const j = k / f;
    Object.assign(s.style, { left: `${l}px`, top: `${t}px`, width: `${w}px`, height: `${h}px` }); s.replaceChildren(saida);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { base.current!.style.opacity = '0'; acabou.current(); return undefined; }
    const la = `translate(${b.left - c.left + x * k - l}px, ${b.top - c.top + y * k - t}px) scale(${j})`; const APAGA = 1050; const VOA = 850;
    // Primeiro a luz passa e leva o fundo embora; só depois o produto sai do lugar.
    const m = [
      base.current!.animate([{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(100% 0 0 0)' }], { duration: APAGA, easing: 'cubic-bezier(.45, 0, .4, 1)', fill: 'forwards' }),
      luz.current!.animate([{ transform: 'translateY(0)', opacity: 1 }, { transform: `translateY(${b.height}px)`, opacity: 1 }], { duration: APAGA, easing: 'cubic-bezier(.45, 0, .4, 1)', fill: 'forwards' }),
      s.animate([{ transform: la }, { transform: 'none' }], { duration: VOA, delay: APAGA + 120, easing: CURVA, fill: 'both' }),
    ];
    let vale = true; m[1].finished.then(() => { if (luz.current) luz.current.style.visibility = 'hidden'; }, () => {}); m[2].finished.then(() => { if (vale) acabou.current(); }, () => {});
    return () => { vale = false; m.forEach((q) => q.cancel()); };
  }, [corte, crua]);

  return <div ref={caixa} className={`cena ${loja.visual.chao === 'escuro' ? 'escuro' : ''} ${corte ? 'corta' : crua ? 'crua' : foto ? 'pronta' : 'vazia'}`} style={{ ...cores(loja.visual), ...tom }}>
    {(corte || (foto && !crua)) && <><i className="c-luz" /><i className="c-orbita" /></>}
    <div ref={alvo} className="c-foto">{foto && !crua && <FotoProduto foto={foto} nome="" pressa />}</div>
    {crua && <div className="c-crua"><div style={{ aspectRatio: `${crua.width} / ${crua.height}`, '--r': crua.width / crua.height } as CSSProperties}><div ref={base} /><i ref={luz} className={corte ? 'passa' : 'procura'} /></div>
      {!corte && <p role="status"><b>{passo?.fase === 'baixando' ? `Baixando o tira-fundo, ${Math.round(passo.quanto * 100)}%. Só na primeira vez` : 'Tirando o fundo'}</b><button type="button" onClick={comFundo}>Deixar com o fundo</button></p>}</div>}
    {corte && <div ref={solto} className="c-solto" />}
    {children}
  </div>;
}
