import { useEffect, useRef, useState, type Ref } from 'react';

/** A loja de verdade num quadro, do tamanho de um computador ou de um celular, encolhida para caber. */
export function Quadro({ cel = false, quadro }: { cel?: boolean; quadro: Ref<HTMLIFrameElement> }) {
  const c = useRef<HTMLDivElement>(null); const [t, setT] = useState({ w: 0, h: 0 });
  useEffect(() => { const o = new ResizeObserver(([e]) => setT({ w: e.contentRect.width, h: e.contentRect.height })); o.observe(c.current!); return () => o.disconnect(); }, []);
  const L = cel ? 390 : 1360; const k = cel ? Math.min(t.w / L, t.h / 800, 1) : t.w / L;
  return <div className="quadro" ref={c}><div className={cel ? 'cel' : ''} style={{ width: L, height: k ? (cel ? Math.min(t.h / k, 800) : t.h / k) : 0, transform: `translateX(-50%) scale(${k || 1})` }}><iframe ref={quadro} src="/?previa=1" title="Prévia da loja" /></div></div>;
}
