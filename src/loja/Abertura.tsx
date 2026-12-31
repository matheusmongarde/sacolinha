import { useEffect, useRef, useState } from 'react';
import type { Loja, Produto } from '../modelo';
import { antesDa, dinheiro, fotoDa, para, precoDa, primeira, srcFoto, temEstoque } from '../util';
import { type Comprar, FotoProduto, Icone } from './comum';
import { Escolhas } from './Escolhas';
import { letra } from './letra';
import { useTom } from './tom';

const TEMPO = 6500;
/** Nome curto para o botão: "Whey concentrado 900 g" vira "Whey". O nome inteiro está sempre na ficha. */
export const nomeCurto = (n: string) => { if (n.length <= 12) return n; const p = n.split(/\s+/); return p[0].length >= 3 ? p[0] : p.slice(0, 2).join(' '); };

export function Abertura({ loja, produtos, comprar }: { loja: Loja; produtos: Produto[]; comprar: Comprar }) {
  const [n, setN] = useState(0); const [lado, setLado] = useState(1); const [parado, setParado] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [emCima, setEmCima] = useState(false); const [mexeu, setMexeu] = useState(false); const [escolhido, setEscolhido] = useState<Record<number, string[]>>({});
  const total = produtos.length; const i = Math.min(n, total - 1); const p = produtos[i]; const varios = total > 1;
  const valores = escolhido[p.id] ?? primeira(p)?.valores ?? []; const v = p.variantes.find((x) => x.valores.join('|') === valores.join('|')) ?? primeira(p);
  const foto = fotoDa(p, valores); const tom = useTom(foto); const preco = precoDa(p, v);
  const vai = (k: number, d = k > i ? 1 : -1) => { const q = (k + total) % total; if (q === i) return; setLado(d); setMexeu(false); setN(q); };
  // Quem começou a escolher cor ou tamanho não perde o produto da frente.
  const roda = varios && !parado && !emCima && !mexeu;
  useEffect(() => { if (!roda) return undefined; const t = setTimeout(() => { if (!document.hidden) { setLado(1); setN((x) => (x + 1) % total); } }, TEMPO); return () => clearTimeout(t); }, [roda, i, total]);
  useEffect(() => { for (const q of produtos) for (const f of q.fotos.slice(0, 4)) new Image().src = srcFoto(f.arquivo); }, [produtos]);
  const dedo = useRef<{ x: number; y: number } | null>(null);
  // Distância de cada miniatura até a da frente, pelo caminho mais curto do círculo.
  const longe = (k: number) => { let d = k - i; if (d > total / 2) d -= total; if (d < -total / 2) d += total; return d; };

  return <section className="abertura" data-edita="abertura" style={tom} aria-roledescription="carrossel" aria-label="Destaques" onPointerEnter={(e) => { if (e.pointerType === 'mouse') setEmCima(true); }} onPointerLeave={() => setEmCima(false)}
    onTouchStart={(e) => { dedo.current = (e.target as Element).closest('.a-ficha') ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
    onTouchEnd={(e) => { const d = dedo.current; if (!d || !varios) return; const x = e.changedTouches[0].clientX - d.x; const y = e.changedTouches[0].clientY - d.y; if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(y) * 1.6) vai(x < 0 ? i + 1 : i - 1, x < 0 ? 1 : -1); }}>
    <h1 className="so-leitor">{loja.nome}</h1>
    <div className="a-palco">
      <i className="a-luz" /><i className="a-orbita" />
      <a className="a-foto" {...para(`/p/${p.slug}`)} aria-label={`Ver ${p.nome}`}><span key={`${p.id}${foto?.arquivo}`} className={lado > 0 ? 'da-direita' : 'da-esquerda'}><FotoProduto foto={foto} nome={p.nome} pressa /></span></a>
      {varios && <div className="a-roda" data-livre>{produtos.map((x, k) => { const d = longe(k); return <button key={x.id} type="button" style={{ '--o': d } as React.CSSProperties} className={Math.abs(d) > 2 ? 'some' : ''} tabIndex={Math.abs(d) > 2 ? -1 : 0} aria-pressed={k === i} aria-label={x.nome} title={x.nome} onClick={() => vai(k, d > 0 ? 1 : -1)}><FotoProduto foto={x.fotos[0]} nome="" pressa /></button>; })}</div>}
    </div>
    {varios && <div className="a-anda" data-livre><button type="button" onClick={() => vai(i - 1, -1)} aria-label="Produto anterior"><Icone n="antes" /></button><button type="button" onClick={() => vai(i + 1, 1)} aria-label="Próximo produto"><Icone n="depois" /></button><button type="button" className="a-pausa" onClick={() => setParado(!parado)} aria-label={parado ? 'Voltar a passar sozinho' : 'Parar de passar sozinho'}><svg className="a-tempo" viewBox="0 0 44 44" aria-hidden="true"><circle key={`${i}${roda}`} className={roda ? 'anda' : ''} cx="22" cy="22" r="21" pathLength="1" style={{ '--t': `${TEMPO}ms` } as React.CSSProperties} /></svg><svg viewBox="0 0 24 24" width="17" fill="currentColor" aria-hidden="true"><path d={parado ? 'M8 5.500v13l10-6.500z' : 'M7.500 6h3v12h-3zM13.500 6h3v12h-3z'} /></svg></button></div>}
    <div className="a-ficha">
      <div className="a-nome"><a {...para(`/p/${p.slug}`)} style={letra(loja.visual.fonte)}>{p.nome}</a><p>{p.descricao.split('\n')[0]}</p></div>
      <div data-livre><Escolhas produto={p} valores={valores} muda={(x) => { setMexeu(true); setEscolhido((e) => ({ ...e, [p.id]: x })); }} /></div>
      <div className="a-compra" data-livre><span className="a-preco">{(antesDa(p, v) ?? 0) > preco && <s>{dinheiro(antesDa(p, v)!)}</s>}<b>{dinheiro(preco)}</b></span>{v && temEstoque(v) ? <button type="button" className="botao" onClick={() => comprar(p, v)}>Comprar</button> : <button type="button" className="botao" disabled>Acabou</button>}</div>
    </div>
  </section>;
}
