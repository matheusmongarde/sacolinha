import { useEffect, useRef, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { contraste, paleta, tintaPara } from '../../compartilhado/cores.mjs';
import { CANTOS } from '../../compartilhado/tipos.mjs';
import type { Foto, Loja, Produto, Variante, Visual } from '../modelo';
import { dinheiro, guardado, guardar, ir, menorPreco, para, primeira, srcFoto, temEstoque } from '../util';
import { useTom } from './tom';
import { EmVezes } from './Valor';

/** As cores e os cantos da loja viram variáveis; o resto da página só usa as variáveis. */
export function cores(v: Visual): CSSProperties {
  const escuro = v.chao === 'escuro'; const chao = escuro ? '#111214' : '#f6f6f4'; const escrita = escuro ? '#f4f4f1' : '#151617';
  const p = paleta(v, v.fundo); const botao = contraste(v.botao, chao) >= 1.6 ? v.botao : escrita; const c = CANTOS.find((x) => x.id === v.cantos) ?? CANTOS[1];
  return { '--chao': chao, '--palco': escuro ? '#1c1d21' : '#ecece7', '--cartao': escuro ? '#191a1d' : '#ffffff', '--escrita': escrita, '--leve': escuro ? '#a9abb0' : '#676a6e', '--apagado': escuro ? '#55585e' : '#b3b4b3', '--linha': escuro ? '#303238' : '#dcdcd6',
    '--fundo': p.fundo, '--tinta': p.tinta, '--botao': botao, '--texto-botao': tintaPara(botao), '--ponto': v.ponto, '--rc': `${c.cartao}px`, '--rb': `${c.botao}px`, '--pilula': c.id === 'reto' ? '0px' : '999px' } as CSSProperties;
}
export const fundoDa = (f?: Foto): CSSProperties | undefined => (f?.fundo ? { background: f.fundo } : undefined);

export function FotoProduto({ foto, nome, pressa = false }: { foto?: Foto; nome: string; pressa?: boolean }) {
  if (!foto) return null;
  return <img className={foto.recortada ? 'recortada' : 'inteira'} src={srcFoto(foto.arquivo)} alt={nome} loading={pressa ? 'eager' : 'lazy'} draggable={false} />;
}

const TRACOS = {
  busca: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></>,
  sacola: <><path d="M5 8.5h14v9.500a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z" /><path d="M8.500 8.500V8a3.500 3.500 0 0 1 7 0v.5" /></>,
  pessoa: <><circle cx="12" cy="8.500" r="3.700" /><path d="M5 19.500c.6-3.600 3.400-5.500 7-5.500s6.400 1.900 7 5.500" /></>,
  regua: <><rect x="3" y="8" width="18" height="8.500" rx="1.800" /><path d="M7 8v3M10.500 8v4.500M14 8v3M17.500 8v4.500" /></>, caminhao: <><path d="M3.500 6.500h10.500v10H3.500zM14 10h3.500l3 3.200v3.300H14" /><circle cx="7.500" cy="17" r="1.800" /><circle cx="17" cy="17" r="1.800" /></>, troca: <path d="M4.500 9.500h13l-3.500-3.500M19.500 14.500h-13l3.500 3.500" />, cadeado: <><rect x="5.500" y="10.500" width="13" height="9" rx="2" /><path d="M8.500 10.500V8a3.500 3.500 0 0 1 7 0v2.500" /></>,
  filtro: <path d="M4 7.500h9M17 7.500h3M4 16.500h3M11 16.500h9M15 5v5M9 14v5" />, baixo: <path d="m6 9.500 6 6 6-6" />,
  menu: <path d="M4 8.500h16M4 15.500h16" />, certo: <path d="m5 12.500 4.500 4.500L19 7.500" />, fechar: <path d="m6 6 12 12M18 6 6 18" />, antes: <path d="m14.500 6-6 6 6 6" />, depois: <path d="m9.500 6 6 6-6 6" />, coracao: <path d="M12 19.500S4.500 15 4.500 9.800A3.900 3.900 0 0 1 12 8.300a3.900 3.900 0 0 1 7.500 1.500C19.500 15 12 19.500 12 19.500Z" />, mais: <path d="M12 6v12M6 12h12" />, casa: <path d="M5 11 12 5l7 6v7.500a.5.5 0 0 1-.5.5H14v-5h-4v5H5.500a.5.5 0 0 1-.5-.5z" />, grade: <><rect x="5" y="5" width="5.500" height="5.500" rx="1.500" /><rect x="13.500" y="5" width="5.500" height="5.500" rx="1.500" /><rect x="5" y="13.500" width="5.500" height="5.500" rx="1.500" /><rect x="13.500" y="13.500" width="5.500" height="5.500" rx="1.500" /></>, canto: <path d="M7.500 16.500 16.500 7.500M9 7.500h7.500V15" />,
  insta: <><rect x="4.500" y="4.500" width="15" height="15" rx="4.500" /><circle cx="12" cy="12" r="3.500" /><path d="M16.400 7.600h.01" /></>,
  zap: <><path d="M12 4a8 8 0 0 0-6.900 12L4 20l4.100-1.100A8 8 0 1 0 12 4Z" /><path d="M9 9.200c0 3 2.800 5.800 5.800 5.800.7 0 1.200-.7 1.200-1.300l-1.900-.9-.9.8c-1-.4-1.900-1.300-2.300-2.300l.8-.9-.9-1.900C9.700 8.500 9 8.600 9 9.200Z" /></>,
  pix: <><path d="m12 4.200 7.800 7.800-7.800 7.800L4.200 12z" /><path d="M7.500 8.700h1.300l3.200 3.200 3.200-3.200h1.300M7.500 15.300h1.300l3.200-3.200 3.200 3.200h1.300" /></>, cartao: <><rect x="3.500" y="6" width="17" height="12" rx="2.200" /><path d="M3.500 10h17M7 14.500h3" /></>, nota: <><rect x="3.500" y="7" width="17" height="10" rx="1.800" /><circle cx="12" cy="12" r="2.300" /></>,
  carta: <><rect x="4" y="6" width="16" height="12" rx="2" /><path d="m4.500 7.500 7.500 5.500 7.500-5.500" /></>, lugar: <><path d="M12 20s6-5.200 6-10a6 6 0 0 0-12 0c0 4.800 6 10 6 10Z" /><circle cx="12" cy="10" r="2.200" /></>,
} as const;
export const Icone = ({ n, t = 20 }: { n: keyof typeof TRACOS; t?: number }) => <svg viewBox="0 0 24 24" width={t} height={t} fill="none" stroke="currentColor" strokeWidth="1.700" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{TRACOS[n]}</svg>;

/** Aparece ao entrar na tela, uma vez. Sem animação no aparelho, já nasce visível. */
export function Entra({ children, className = '', ...resto }: { children: ReactNode; className?: string; id?: string; 'data-edita'?: string; 'aria-label'?: string }) {
  const r = useRef<HTMLElement>(null);
  useEffect(() => {
    const e = r.current!; if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { e.classList.add('veio'); return undefined; }
    const o = new IntersectionObserver((l) => { if (l.some((x) => x.isIntersecting)) { e.classList.add('veio'); o.disconnect(); } }, { rootMargin: '0px 0px -12% 0px' });
    o.observe(e); return () => o.disconnect();
  }, []);
  return <section ref={r} className={`entra ${className}`} {...resto}>{children}</section>;
}

export type Comprar = (p: Produto, v: Variante, q?: number) => void;
/** Produto de uma opção só vai direto para a sacola. Se tem o que escolher, abre a página dele. */
export const comprarOuVer = (p: Produto, comprar: Comprar) => () => { const v = p.variantes.length === 1 ? p.variantes[0] : null; if (v && temEstoque(v)) comprar(p, v); else ir(`/p/${p.slug}`); };

// Favoritos ficam no aparelho da pessoa: não pedem conta e a loja não recebe nada.
let gostei: number[] = guardado('favoritos', []); const avisar = new Set<() => void>();
const ouvir = (f: () => void) => { avisar.add(f); return () => { avisar.delete(f); }; };
export const useFavoritos = () => useSyncExternalStore(ouvir, () => gostei);
const alternar = (id: number) => { gostei = gostei.includes(id) ? gostei.filter((x) => x !== id) : [...gostei, id]; guardar('favoritos', gostei); avisar.forEach((f) => f()); };
export function Coracao({ p }: { p: Produto }) { const tem = useFavoritos().includes(p.id); return <button type="button" className="coracao" data-livre aria-pressed={tem} aria-label={tem ? `Tirar ${p.nome} dos favoritos` : `Guardar ${p.nome} nos favoritos`} onClick={() => alternar(p.id)}><Icone n="coracao" t={21} /></button>; }

/** `capsula`: o formato em pé do carrossel. Nos dois, o produto recortado sai para fora da moldura. */
export function Cartao({ produto: p, comprar, vendido = false, capsula = false }: { produto: Produto; comprar: Comprar; vendido?: boolean; capsula?: boolean }) {
  const m = menorPreco(p); const acabou = !p.variantes.some(temEstoque); const promo = p.precoDe !== null && p.precoDe > m.valor && !m.varia; const oferta = promo && p.precoDe! > (p.cheio ?? m.valor);
  const foto = p.fotos.find((f) => f.valor && primeira(p)?.valores.includes(f.valor)) || p.fotos[0]; const tom = useTom(foto);
  const selo = acabou ? 'Acabou' : p.clubeAte ? 'Clube primeiro' : oferta ? `−${Math.round((1 - m.valor / p.precoDe!) * 100)}%` : vendido ? 'Mais vendido' : p.novo ? 'Novidade' : null;
  const escolhe = p.variantes.length > 1;
  return <article className={`k ${capsula ? 'capsula' : ''} ${foto?.recortada ? 'solto' : ''} ${acabou ? 'k-acabou' : ''}`} style={tom}>
    <a className="k-foto" {...para(`/p/${p.slug}`)} aria-label={p.nome}><FotoProduto foto={foto} nome="" />{!foto && <b>{p.nome}</b>}</a>
    {selo && <span className={`k-selo ${oferta && !acabou && !p.clubeAte ? 'oferta' : ''}`}>{selo}</span>}
    <Coracao p={p} />
    <div className="k-pe"><a {...para(`/p/${p.slug}`)}><b>{p.nome}</b><span>{promo && <s>{dinheiro(p.precoDe!)}</s>}{m.varia && 'desde '}<strong>{dinheiro(m.valor)}</strong></span><EmVezes total={m.valor} /></a>
      <button type="button" className="k-bt" disabled={acabou} onClick={comprarOuVer(p, comprar)} aria-label={escolhe ? `Escolher ${p.nome}` : `Pôr ${p.nome} na sacola`}><Icone n={escolhe ? 'depois' : 'mais'} t={22} /></button></div>
  </article>;
}

export const naoEscondida = (loja: Loja, parte: string) => !loja.pagina.fora.includes(parte);
