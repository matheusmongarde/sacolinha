import { useCallback, useEffect, useRef, useState, type PointerEvent as Ponteiro } from 'react';
import { createPortal } from 'react-dom';
import { eSolta } from '../util';
import { Abas, Ic } from './comum';
import { abrirArquivo, acharProduto, copia, forcaInicial, mandarTela, montar, pelaCor, SemModelo, vazia, type Passo } from './recorte';

const FUNDOS = [['xadrez', 'Transparente'], ['#ffffff', 'Branco'], ['#111318', 'Preto'], ['#e2b65c', 'Amarelo'], ['#3aa0ff', 'Azul'], ['#ff6f9f', 'Rosa']] as const;

/** A mesa de recorte: acha o produto sozinha e deixa corrigir com o pincel. */
export function Recorte({ original, pronta, usar, manter, fechar, acao = 'Usar sem o fundo' }: { original: HTMLCanvasElement; pronta?: HTMLCanvasElement; usar: (c: HTMLCanvasElement, mascara: HTMLCanvasElement) => void; manter?: () => void; fechar: () => void; acao?: string }) {
  const d = useRef<HTMLDialogElement>(null); const vista = useRef<HTMLCanvasElement>(null); const anel = useRef<HTMLElement>(null);
  const mascara = useRef<HTMLCanvasElement | null>(null); const antes = useRef<HTMLCanvasElement[]>([]); const ponto = useRef<{ x: number; y: number } | null>(null);
  const [passo, setPasso] = useState<Passo | null>({ fase: 'achando' }); const [erro, setErro] = useState(''); const [cor, setCor] = useState<{ forca: number; bom: boolean } | null>(null);
  const [pincel, setPincel] = useState<'apagar' | 'devolver'>('apagar'); const [grosso, setGrosso] = useState(36); const [fundo, setFundo] = useState<string>('xadrez'); const [comparar, setComparar] = useState(false); const [passos, setPassos] = useState(0);
  const pronto = !passo && !erro;

  const pintar = useCallback((cru = false) => {
    const v = vista.current; if (!v) return; const x = v.getContext('2d')!; x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.clearRect(0, 0, v.width, v.height);
    const m = mascara.current; if (!m || comparar) { x.drawImage(original, 0, 0); return; }
    if (cru) { x.drawImage(original, 0, 0); x.globalCompositeOperation = 'destination-in'; x.drawImage(m, 0, 0); } else { const { canvas, x: dx, y: dy } = montar(original, m); x.drawImage(canvas, dx, dy); }
    // Para devolver um pedaço, a pessoa precisa enxergar o que saiu.
    if (pincel === 'devolver') { x.globalCompositeOperation = 'destination-over'; x.globalAlpha = 0.28; x.drawImage(original, 0, 0); }
  }, [original, comparar, pincel]);
  const desenhar = useRef(pintar); desenhar.current = pintar;

  const pelaCorDoFundo = useCallback((forca: number) => { const r = pelaCor(original, forca); mascara.current = r.mascara; antes.current = []; setPassos(0); setCor({ forca, bom: r.bom }); desenhar.current(); }, [original]);
  const comecar = useCallback((vale: () => boolean) => {
    setErro(''); setCor(null); setPasso({ fase: 'achando' });
    acharProduto(original, (p) => vale() && setPasso(p), vale).then((m) => { if (!vale()) return; setPasso(null); if (vazia(m)) { pelaCorDoFundo(forcaInicial(original)); return; } mascara.current = m; desenhar.current(); }, (e: Error) => { if (!vale()) return; setPasso(null); if (e instanceof SemModelo) pelaCorDoFundo(forcaInicial(original)); else setErro(e.message); });
  }, [original, pelaCorDoFundo]);
  useEffect(() => { d.current?.showModal(); let vivo = true; const v = vista.current!; v.width = original.width; v.height = original.height; if (pronta) { mascara.current = copia(pronta); setPasso(null); desenhar.current(); } else { desenhar.current(); comecar(() => vivo); } return () => { vivo = false; }; }, [original, pronta, comecar]);
  useEffect(() => { pintar(); }, [pintar]);

  // ---- pincel
  const lugar = (e: Ponteiro) => { const r = vista.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * original.width, y: ((e.clientY - r.top) / r.height) * original.height, k: original.width / r.width }; };
  const mover = (e: Ponteiro) => { const a = anel.current; if (!a) return; const r = vista.current!.parentElement!.getBoundingClientRect(); a.style.transform = `translate(${e.clientX - r.left - grosso / 2}px, ${e.clientY - r.top - grosso / 2}px)`; };
  const risco = (de: { x: number; y: number }, ate: { x: number; y: number }, k: number) => { const x = mascara.current!.getContext('2d')!; x.globalCompositeOperation = pincel === 'apagar' ? 'destination-out' : 'source-over'; x.strokeStyle = '#000'; x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = grosso * k; x.beginPath(); x.moveTo(de.x, de.y); x.lineTo(ate.x + 0.01, ate.y); x.stroke(); x.globalCompositeOperation = 'source-over'; pintar(true); };
  const desce = (e: Ponteiro) => { if (!pronto || comparar || e.button) return; e.currentTarget.setPointerCapture(e.pointerId); antes.current = [...antes.current.slice(-9), copia(mascara.current!)]; setPassos(antes.current.length); const p = lugar(e); ponto.current = p; mover(e); risco(p, p, p.k); };
  const anda = (e: Ponteiro) => { mover(e); if (!ponto.current) return; const p = lugar(e); risco(ponto.current, p, p.k); ponto.current = p; };
  const solta = () => { if (!ponto.current) return; ponto.current = null; pintar(); };
  const desfazer = () => { const m = antes.current.pop(); if (!m) return; mascara.current = m; setPassos(antes.current.length); pintar(); };

  return <dialog ref={d} className="recorte" aria-label="Tirar o fundo" onClose={fechar} onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); desfazer(); } }}>
    <header><h2>Tirar o fundo</h2><button type="button" className="bt-ic" aria-label="Fechar" onClick={() => d.current?.close()}><Ic n="fechar" /></button></header>
    <div className={`r-mesa ${fundo === 'xadrez' || !pronto ? 'xadrez' : ''} ${pronto && !comparar ? 'pinta' : ''}`} style={fundo === 'xadrez' || !pronto ? undefined : { background: fundo }}>
      <canvas ref={vista} onPointerDown={desce} onPointerMove={anda} onPointerUp={solta} onPointerCancel={solta} />{pronto && !comparar && <i ref={anel} className={pincel} style={{ width: grosso, height: grosso }} aria-hidden="true" />}
      {passo && <div className="r-espera" role="status"><b>{passo.fase === 'baixando' ? `Baixando o tira-fundo, ${Math.round(passo.quanto * 100)}%` : 'Achando o produto'}</b><span><i style={passo.fase === 'baixando' ? { width: `${passo.quanto * 100}%` } : undefined} className={passo.fase === 'achando' ? 'vai' : ''} /></span>{passo.fase === 'baixando' && <small>Só na primeira vez, {passo.megas} MB</small>}</div>}
      {erro && <div className="r-espera" role="alert"><b>{erro}</b><div className="t-lado"><button type="button" className="bt pequeno" onClick={() => comecar(() => Boolean(d.current?.open))}>Tentar de novo</button><button type="button" className="bt pequeno" onClick={() => { setErro(''); pelaCorDoFundo(forcaInicial(original)); }}>Tirar pela cor</button></div></div>}
    </div>
    <div className="r-barra" inert={!pronto}>
      <Abas nome="Pincel" itens={[['apagar', 'Apagar'], ['devolver', 'Devolver']] as const} valor={pincel} muda={setPincel} />
      <label className="r-grosso"><span>Pincel</span><input type="range" min={8} max={110} value={grosso} onChange={(e) => setGrosso(Number(e.target.value))} /></label>
      <button type="button" className="bt-ic" aria-label="Desfazer" title="Desfazer" disabled={!passos} onClick={desfazer}><Ic n="voltar" /></button>
      <button type="button" className="bt pequeno" aria-pressed={comparar} onClick={() => setComparar(!comparar)}>{comparar ? 'Ver sem fundo' : 'Ver a foto'}</button>
      <div className="e-cores" role="group" aria-label="Testar num fundo">{FUNDOS.map(([c, n]) => <button key={c} type="button" className={`bola ${c === 'xadrez' ? 'xadrez' : ''}`} style={c === 'xadrez' ? undefined : { background: c }} aria-label={n} title={n} aria-pressed={fundo === c} onClick={() => setFundo(c)} />)}</div>
    </div>
    {cor && <label className="r-cor"><span>{cor.bom ? 'Quanto tirar' : 'O fundo desta foto é difícil. Mexa aqui ou use o pincel.'}</span><input type="range" aria-label="Quanto tirar" min={0} max={100} value={cor.forca} onChange={(e) => pelaCorDoFundo(Number(e.target.value))} /></label>}
    <footer>{manter && <button type="button" className="bt" onClick={manter}>Usar com o fundo</button>}<button type="button" className="bt forte" disabled={!pronto} onClick={() => usar(montar(original, mascara.current!).canvas, mascara.current!)}>{acao}</button></footer>
  </dialog>;
}

/** "Tirar o fundo" de uma foto que guarda só o nome: capa de coleção e fotos do cartão. */
export function Tesoura({ arquivo, trocar, avisar, curto = false }: { arquivo: string; trocar: (novo: string) => void; avisar: (t: string, ruim?: boolean) => void; curto?: boolean }) {
  const [o, setO] = useState<HTMLCanvasElement | null>(null); if (eSolta(arquivo)) return null; const falhou = (e: unknown) => avisar((e as Error).message, true);
  return <><button type="button" className={curto ? 't-corta' : 'bt pequeno'} aria-label="Tirar o fundo" title="Tirar o fundo" onClick={(e) => { e.preventDefault(); abrirArquivo(arquivo).then(setO, falhou); }}><Ic n="tesoura" t={curto ? 14 : 16} />{!curto && 'Tirar o fundo'}</button>
    {o && createPortal(<div className="painel-solto" onClick={(e) => e.stopPropagation()}><Recorte original={o} fechar={() => setO(null)} usar={(c) => { setO(null); mandarTela(c, true).then(trocar, falhou); }} /></div>, document.querySelector('.painel')!)}</>;
}
