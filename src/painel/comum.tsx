import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { AvaliacaoDona, Colecao, CupomDono, CampanhaDona, JuntoDono, Lucro, Foto, LojaDona, Pedido, Produto, TrocaDona } from '../modelo';
import { passoDe } from '../../compartilhado/preparo.mjs';
import type { Cargo } from '../modelo';
import { api, para, paraTras, sem, srcFoto, useNoLugar } from '../util';
import { endereco, sabe, type Aba } from './areas';

export type Cliente = { telefone: string; nome: string; email: string; cidade: string; pedidos: number; pagas: number; gastou: number; ultimo: number; desde: number; nota: string; esperam: number; parte: 'resolver' | 'primeira' | 'ritmo' | 'hora' | 'sumiu' | null; ritmo: number | null; compras: number[]; leva: { id: number | null; nome: string; foto: string | null; fundo: string | null; n: number } | null; agora: { tipo: 'troca'; estado: 'pedida' | 'chegou'; id: number; pedido: number; quando: number } | { tipo: 'atraso'; pedido: number; saiu: boolean; chega: string | null } | null };
/** O que a equipe tem para esta pessoa: mensagem por ler, aviso no mural, convite sem resposta. */
export type DaEquipe = { conversas: number; mural: number; convites: number; novos: { k: string; t: number; u: string; n: string; s: string }[] };
export type Tudo = { teste: boolean; equipe: DaEquipe; novaVersao: string | null; loja: LojaDona; clube: import('./Clube').ClubePainel; sacolas: import('./Sacolas').SacolasPainel; avaliacoes: AvaliacaoDona[]; trocas: TrocaDona[]; dinheiro: { notas: number; devolucoes: number }; notaLigada: boolean; falados: Record<string, { por: string; quando: number }>; carteiro: boolean; comZap: boolean; recebe: { pix: string | null; cartao: string | null }; conta: { nome: string; email: string; cargo: Cargo | null }; produtos: Produto[]; pedidos: Pedido[]; clientes: number; colecoes: Colecao[]; cupons: CupomDono[]; juntos: JuntoDono[]; campanhas: CampanhaDona[]; inscritos: { email: string; quando: number }[] };
type Soma = { total: number; pedidos: number; ticket: number; novos: number; visitas: number; conversao: number | null; devolvidos: number; comDesconto: number; desconto: number };
export type SomaLucro = Omit<Lucro, 'falta' | 'estimado'> & { pedidos: number; semCusto: number; semTaxa: number; estimados: number; meios: Record<string, { pedidos: number; venda: number; taxa: number }> };
export type Analise = { lucro: { agora: SomaLucro; antes: SomaLucro; porDia: Record<string, number> } | null; mes: { meta: number | null; vendeu: number; hoje: number; dia: number; dias: number; passado: number; fecha: number }; serieAntes: { dia: string; total: number; pedidos: number }[]; dias: number; agora: Soma; antes: Soma; serie: { dia: string; total: number; pedidos: number }[]; produtos: { id: number; nome: string; foto: string | null; fundo: string | null; unidades: number; total: number; antes: number; lucro: number | null; serie: number[] }[]; receber: { entrega: { n: number; v: number }; espera: { n: number; v: number }; lista: { pedido: number; nome: string; total: number; etapa: string; pagamento: string; quando: number; telefone: string }[] } };
type Ctx = Tudo & { vez: number; verComo: (id: number | null) => void; recarregar: () => Promise<void>; avisar: (t: string, ruim?: boolean) => void; tentar: <T>(f: () => Promise<T>, ok?: string) => Promise<T | undefined> };
export const Contexto = createContext<Ctx>(null!);
export const usePainel = () => useContext(Contexto);
/** O que esta pessoa pode. O servidor confere de novo; aqui só não se mostra botão que não funciona. */
export const usePode = () => sabe(usePainel().conta.cargo);
/** As partes do lugar aberto. O título desenha, para toda tela ter o mesmo começo. */
export const Lugar = createContext<{ k: string; nome: string; abas: Aba[]; atual: string } | null>(null);

/** Busca uma página no servidor e busca de novo quando a loja muda. `d` guarda a última enquanto a próxima não chega. */
export function useBusca<T>(url: string | null) {
  const { vez } = usePainel(); const [r, setR] = useNoLugar<{ url: string; d: T } | null>(`busca ${url}`, null); const [erro, setErro] = useState(''); const [de, setDe] = useState(0); const antes = useRef(url);
  useEffect(() => { if (!url) return undefined; let vivo = true; const t = setTimeout(() => api<T>('GET', url).then((d) => { if (vivo) { setR({ url, d }); setErro(''); } }, (e: Error) => { if (vivo) setErro(e.message); }), antes.current === url ? 0 : 160); antes.current = url; return () => { vivo = false; clearTimeout(t); }; }, [url, vez, de]);
  return { d: r?.d ?? null, erro, indo: r?.url !== url, denovo: () => setDe((n) => n + 1) };
}
export const NaoAbriu = ({ erro, denovo }: { erro: string; denovo: () => void }) => <div className="vazio"><h2>Não consegui abrir</h2><p>{erro}</p><button type="button" className="bt forte" onClick={denovo}>Tentar de novo</button></div>;

const T = {
  inicio: <><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M18.400 5.600 17 7M7 17l-1.400 1.400" /></>,
  pedidos: <><path d="M6 3.500h9l4 4V20.500H6z" /><path d="M9.500 9h3M9.500 13h6M9.500 16.500h6" /></>, clientes: <><circle cx="9.500" cy="8" r="3.500" /><path d="M3.500 19.500c0-3.300 2.700-6 6-6s6 2.700 6 6M15.500 4.900a3.500 3.500 0 0 1 0 6.200M17.500 14.200c1.900.9 3 2.900 3 5.300" /></>,
  descontos: <><path d="M3.500 12.200V4.500a1 1 0 0 1 1-1h7.700l8.300 8.300a1.500 1.500 0 0 1 0 2.100l-6.600 6.600a1.500 1.500 0 0 1-2.100 0z" /><path d="M8 8h.01" /></>, produtos: <><path d="m12 3 8 4.500v9L12 21l-8-4.500v-9z" /><path d="m4.300 7.700 7.700 4.300 7.700-4.300M12 12v8.800" /></>,
  estoque: <><path d="m12 3.500 8.500 4.300L12 12.100 3.500 7.800z" /><path d="m3.500 12 8.500 4.300 8.500-4.300M3.500 16.200l8.500 4.300 8.500-4.300" /></>, colecoes: <><rect x="4" y="4" width="7" height="7" rx="1.500" /><rect x="13" y="4" width="7" height="7" rx="1.500" /><rect x="4" y="13" width="7" height="7" rx="1.500" /><rect x="13" y="13" width="7" height="7" rx="1.500" /></>,
  analises: <path d="M4.500 20V11M9.500 20V4.500M14.500 20v-6.500M19.500 20V8" />, pagina: <><rect x="3.500" y="4.500" width="17" height="15" rx="2" /><path d="M3.500 9h17M9.500 9v10.500" /></>, ajustes: <><path d="M4 7.500h9M17 7.500h3M4 16.500h3M11 16.500h9" /><circle cx="15" cy="7.500" r="2" /><circle cx="9" cy="16.500" r="2" /></>,
  imprimir: <><path d="M7 9V4h10v5M7 17H5a1.500 1.500 0 0 1-1.500-1.500v-5A1.500 1.500 0 0 1 5 9h14a1.500 1.500 0 0 1 1.500 1.500v5A1.500 1.500 0 0 1 19 17h-2" /><path d="M7 14h10v6H7z" /></>,
  busca: <><circle cx="11" cy="11" r="6.500" /><path d="m16 16 4 4" /></>, sino: <><path d="M6 10.500a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6Z" /><path d="M10 19.500a2.200 2.200 0 0 0 4 0" /></>, fora: <path d="M7.500 16.500 16.500 7.500M9 7.500h7.500V15" />, mais: <path d="M12 5v14M5 12h14" />, baixar: <path d="M12 4v11M7.500 11l4.500 4.500 4.500-4.500M4.500 19.500h15" />,
  sol: <><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M18.400 5.600 17 7M7 17l-1.400 1.400" /></>, lua: <path d="M19.500 14.200A8 8 0 0 1 9.800 4.500a8 8 0 1 0 9.700 9.700z" />, pontos: <path d="M6 12h.01M12 12h.01M18 12h.01" strokeWidth="3" />, fechar: <path d="m6 6 12 12M18 6 6 18" />, baixo: <path d="m7 10 5 5 5-5" />, antes: <path d="m14.500 6-6 6 6 6" />, depois: <path d="m9.500 6 6 6-6 6" />, certo: <path d="m5 12.500 4.500 4.500L19 7.500" />, menu: <path d="M4 8h16M4 16h16" />,
  tesoura: <><circle cx="6.500" cy="7" r="2.500" /><circle cx="6.500" cy="17" r="2.500" /><path d="M8.600 8.400 20 16.500M8.600 15.600 20 7.500" /></>, voltar: <path d="M8.500 5 4.500 9l4 4M4.500 9h9.500a5 5 0 0 1 0 10h-4" />,
  sacola: <><path d="M5.500 8h13l1 12h-15z" /><path d="M9 10.500V7a3 3 0 0 1 6 0v3.500" /></>, estrela: <path d="m12 4 2.500 5.200 5.700.8-4.100 4 1 5.700L12 17l-5.100 2.700 1-5.700-4.100-4 5.700-.8z" />, nuvem: <><path d="M7 18.500a4 4 0 0 1-.500-8 5.500 5.500 0 0 1 10.700-1A4.500 4.500 0 0 1 17 18.500" /><path d="M12 20v-7M9 15.500l3-3 3 3" /></>, conta: <><path d="M4 19.500 10 12l3.500 3.500L20 6.500" /><path d="M15 6.500h5v5" /></>,
  equipe: <><path d="M4 5.500h11.500a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H9L5.500 16.500v-3H4a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1z" /><path d="M19 9h1a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-1.500v3L15 17h-3.500" /></>, alfinete: <><path d="M9 4h6l-.700 6 3.200 3.500h-11L9.700 10z" /><path d="M12 13.500V20" /></>, enviar: <path d="M12 19.500v-15M5.500 11 12 4.500l6.500 6.500" />,
  trofeu: <><path d="M8 4.500h8v5.500a4 4 0 0 1-8 0zM12 14v3.500M8.500 19.500h7" /><path d="M8 6H4.800c0 3 1.200 4.800 3.500 5M16 6h3.200c0 3-1.200 4.800-3.500 5" /></>,
  clube: <><rect x="3.500" y="6" width="17" height="12.500" rx="2.500" /><path d="M3.500 10.500h17M7 15h3.500" /></>,
  tomada: <><path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4" /></>,
  cadeado: <><rect x="5" y="10.500" width="14" height="9.500" rx="2.500" /><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500" /></>,
  aviso: <><path d="M12 4 21 19.500H3z" /><path d="M12 10v4M12 16.800v.2" /></>,
  zap: <><path d="M12 4a8 8 0 0 0-6.900 12L4 20l4.100-1.100A8 8 0 1 0 12 4Z" /><path d="M9 9.200c0 3 2.800 5.800 5.800 5.800.7 0 1.200-.7 1.200-1.300l-1.900-.9-.9.8c-1-.4-1.900-1.300-2.300-2.300l.8-.9-.9-1.900C9.700 8.500 9 8.600 9 9.200Z" /></>, copiar: <><rect x="8.500" y="8.500" width="11" height="11" rx="2" /><path d="M15.500 8.500v-3a1 1 0 0 0-1-1h-9a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h3" /></>, casa: <><path d="M4 11 12 4l8 7" /><path d="M6 9.500V20h12V9.500" /></>, relogio: <><circle cx="12" cy="12" r="8" /><path d="M12 7.500V12l3 2" /></>, dinheiro: <><rect x="3.500" y="6" width="17" height="12" rx="2" /><circle cx="12" cy="12" r="2.500" /></>, caminhao: <><path d="M3.500 6.500h10v10h-10zM13.500 10h4l3 3v3.500h-7" /><circle cx="7.500" cy="17.500" r="1.800" /><circle cx="16.500" cy="17.500" r="1.800" /></>, livro: <><path d="M5 4.500h11a3 3 0 0 1 3 3v12H8a3 3 0 0 1-3-3z" /><path d="M9 9h6M9 12.500h6" /></>, chave: <><circle cx="8.500" cy="14.500" r="4" /><path d="m11.500 11.500 7-7M16 7l2.500 2.500" /></>, email: <><rect x="4" y="6" width="16" height="12" rx="2" /><path d="m4.500 7.500 7.500 5.500 7.500-5.500" /></>, olho: <><path d="M3 12s3.500-6 9-6 9 6 9 6-3.500 6-9 6-9-6-9-6z" /><circle cx="12" cy="12" r="2.500" /></>, foto: <><rect x="3.500" y="5" width="17" height="14" rx="2" /><path d="m4 16.500 4.500-4.500 4 4 2.500-2.500 5 4.500" /><path d="M15.500 9h.01" strokeWidth="2.500" /></>,
} as const;
export type NomeIcone = keyof typeof T;
export const Ic = ({ n, t = 18 }: { n: NomeIcone; t?: number }) => <svg viewBox="0 0 24 24" width={t} height={t} fill="none" stroke="currentColor" strokeWidth="1.700" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{T[n]}</svg>;

export const pagoOuCombinado = (p: Pedido) => p.pago || ['entrega', 'whatsapp'].includes(p.pagamento);
/** O que pede ação de quem vende: aparece no menu, no sino e na visão geral. */
export const pendente = (p: Pedido) => p.etapa === 'novo';
export function situacao(p: Pedido, preparo = 'completo') {
  const s = passoDe(p, preparo); if (s === 'caminho') return p.entrega.endereco ? 'A caminho' : 'Esperando a retirada';
  return { pagar: 'Falta pagar', separar: 'Separar', embalar: 'Embalar', enviar: p.entrega.endereco ? 'Pronto para sair' : 'Pronto, falta avisar', entregue: 'Entregue', cancelado: 'Cancelado' }[s];
}
/** Quantos dias faz. */
export const faz = (t: number) => { const n = Math.floor((Date.now() - t) / 864e5); return n < 1 ? 'hoje' : n === 1 ? 'ontem' : `há ${n} dias`; };
export const quando = (t: number) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
export const dataCurta = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', ...(new Date(t).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }).replace('.', '');
export const acabando = (loja: LojaDona, produtos: Produto[]) => produtos.filter((p) => p.situacao === 'ativo').flatMap((p) => p.variantes.filter((v) => v.estoque !== null && v.estoque <= loja.regras.estoqueBaixo).map((v) => ({ p, v })));

/** O valor grande e fino, com o R$ e os centavos mais apagados. */
export function Reais({ v, curto = false }: { v: number; curto?: boolean }) {
  const [r, c] = (Math.abs(v) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }).split(',');
  return <span className="reais">{v < 0 && '−'}<i>R$</i>{r}{!curto && c !== '00' && <i>,{c}</i>}</span>;
}
export const Mini = ({ foto, fundo, nome = '' }: { foto?: string | null; fundo?: string | null; nome?: string }) => <span className="mini-p" style={fundo ? { background: fundo } : undefined}>{foto ? <img src={srcFoto(foto)} alt="" loading="lazy" /> : <b>{nome.slice(0, 1)}</b>}</span>;
export const MiniFoto = ({ f, nome }: { f?: Foto; nome?: string }) => <span className={`mini-p ${f && !f.recortada ? 'cheia' : ''}`} style={f?.fundo ? { background: f.fundo } : undefined}>{f ? <img src={srcFoto(f.arquivo)} alt="" loading="lazy" /> : <b>{(nome ?? '').slice(0, 1)}</b>}</span>;
export const iniciais = (n: string) => { const p = n.trim().split(/\s+/); return ((p[0]?.[0] ?? '') + (p.length > 1 ? p.at(-1)![0] : '')).toUpperCase(); };

/** Em tela estreita, abre a fila de abas já mostrando a escolhida. */
export const naVista = (n: HTMLElement | null) => { const x = n?.querySelector<HTMLElement>('[aria-current]'); if (n && x && n.scrollWidth > n.clientWidth) n.scrollLeft = x.getBoundingClientRect().left - n.getBoundingClientRect().left - 24; };
export function Titulo({ children, lado, volta, partes }: { children: ReactNode; lado?: ReactNode; volta?: string; partes?: ReactNode }) {
  const l = useContext(Lugar); const abas = !volta && l && l.abas.length > 1 ? l.abas : null;
  return <header className={`titulo ${abas || partes ? 'com-abas' : ''}`}>{volta && <a className="bt-ic" {...paraTras(volta)} aria-label="Voltar"><Ic n="antes" /></a>}<h1>{children}</h1>{partes}{abas && <nav ref={naVista} className="abas" aria-label={`Partes de ${l!.nome}`}>{abas.map((a) => <a key={a.u} {...para(endereco(l!.k, a.u))} aria-current={a.u === l!.atual ? 'page' : undefined}>{a.nome}{Boolean(a.n) && <span>{a.n}</span>}</a>)}</nav>}{lado && <div className="t-lado">{lado}</div>}</header>;
}
export const Chave = ({ liga, muda, children }: { liga: boolean; muda: (v: boolean) => void; children: ReactNode }) => <label className="chave"><input type="checkbox" role="switch" checked={liga} onChange={(e) => muda(e.target.checked)} /><i aria-hidden="true" /><span>{children}</span></label>;
export function Abas<K extends string | number>({ itens, valor, muda, nome, quietas = false }: { itens: readonly (readonly [K, string, number?])[]; valor: K; muda: (k: K) => void; nome: string; quietas?: boolean }) {
  return <div className={quietas ? 'abas quietas' : 'abas'} role="group" aria-label={nome}>{itens.map(([k, n, q]) => <button key={k} type="button" aria-pressed={valor === k} onClick={() => muda(k)}>{n}{q !== undefined && <span>{q}</span>}</button>)}</div>;
}
export const Buscar = ({ valor, muda, dica }: { valor: string; muda: (v: string) => void; dica: string }) => <label className="buscar"><Ic n="busca" /><input type="search" value={valor} onChange={(e) => muda(e.target.value)} placeholder={dica} aria-label={dica} /></label>;
export const Vazio = ({ titulo, children }: { titulo: string; children?: ReactNode }) => <div className="vazio"><h2>{titulo}</h2>{children}</div>;

/** Janela no meio ou folha do lado. Esc, clique fora e o × fecham. */
export function Janela({ nome, fechar, children, lado = false, larga = false }: { nome: string; fechar: () => void; children: ReactNode; lado?: boolean; larga?: boolean }) {
  const d = useRef<HTMLDialogElement>(null); useEffect(() => { d.current?.showModal(); }, []); const baixou = useRef(false);
  return <dialog ref={d} className={`janela ${lado ? 'do-lado' : ''} ${larga ? 'larga' : ''}`} aria-label={nome} onClose={(e) => { if (e.target === d.current) fechar(); }} onPointerDown={(e) => { baixou.current = e.target === d.current; }} onClick={(e) => { if (e.target === d.current && baixou.current) d.current.close(); }}>
    <div className="j-dentro"><header><h2>{nome}</h2><button type="button" className="bt-ic" onClick={() => d.current?.close()} aria-label="Fechar"><Ic n="fechar" /></button></header>{children}</div></dialog>;
}

/** Caixa que abre embaixo de um botão e nunca é cortada pela tabela. */
export function Caixa({ botao, children, classe = 'bt', nome }: { botao: ReactNode; children: (fechar: () => void) => ReactNode; classe?: string; nome: string }) {
  const [on, setOn] = useState(false); const b = useRef<HTMLButtonElement>(null); const c = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!on) return undefined; const cx = c.current!; const r = b.current!.getBoundingClientRect(); cx.showPopover?.();
    const h = cx.offsetHeight; const w = cx.offsetWidth; const desce = r.bottom + h + 14 < window.innerHeight || r.top < h + 14;
    cx.style.top = `${Math.max(8, desce ? r.bottom + 6 : r.top - h - 6)}px`; cx.style.left = `${Math.min(Math.max(8, r.right - w > 8 && r.left + w > window.innerWidth - 8 ? r.right - w : r.left), window.innerWidth - w - 8)}px`;
    const fora = (e: Event) => { if (!cx.contains(e.target as Node) && !b.current!.contains(e.target as Node)) setOn(false); }; const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOn(false); b.current!.focus(); } }; const rola = (e: Event) => { if (!cx.contains(e.target as Node)) setOn(false); };
    document.addEventListener('pointerdown', fora, true); document.addEventListener('keydown', esc, true); document.addEventListener('scroll', rola, true);
    return () => { document.removeEventListener('pointerdown', fora, true); document.removeEventListener('keydown', esc, true); document.removeEventListener('scroll', rola, true); };
  }, [on]);
  return <><button ref={b} type="button" className={classe} aria-expanded={on} aria-label={nome} onClick={() => setOn(!on)}>{botao}</button>{on && <div ref={c} popover="manual" className="caixa">{children(() => setOn(false))}</div>}</>;
}
/** Escolher um de vários: com busca quando a lista é grande. */
export function Escolher<K extends string | number>({ nome, valor, opcoes, muda, todos }: { nome: string; valor: K | null; opcoes: readonly (readonly [K, string])[]; muda: (v: K | null) => void; todos?: string }) {
  const [q, setQ] = useState(''); const l = opcoes.filter(([, n]) => sem(n).includes(sem(q.trim())));
  return <Caixa nome={nome} classe={`bt escolher ${valor !== null ? 'tem' : ''}`} botao={<>{opcoes.find(([k]) => k === valor)?.[1] ?? todos ?? nome}<Ic n="baixo" t={16} /></>}>{(fechar) => <>{opcoes.length > 7 && <input type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar" aria-label={`Buscar em ${nome}`} />}<div className="cx-lista">{todos && !q && <button type="button" aria-pressed={valor === null} onClick={() => { muda(null); fechar(); }}>{todos}</button>}{l.map(([k, n]) => <button key={k} type="button" aria-pressed={valor === k} onClick={() => { muda(k); setQ(''); fechar(); }}>{n}</button>)}{!l.length && <p>Nada com esse nome.</p>}</div></>}</Caixa>;
}

export function Paginas({ total, por, pagina, muda }: { total: number; por: number; pagina: number; muda: (n: number) => void }) {
  const n = Math.ceil(total / por); if (n < 2) return null;
  return <div className="paginas"><button type="button" className="bt-ic" disabled={pagina === 0} onClick={() => muda(pagina - 1)} aria-label="Página anterior"><Ic n="antes" /></button><span>{pagina * por + 1} a {Math.min(total, (pagina + 1) * por)} de {total}</span><button type="button" className="bt-ic" disabled={pagina >= n - 1} onClick={() => muda(pagina + 1)} aria-label="Próxima página"><Ic n="depois" /></button></div>;
}

/** Baixa uma planilha que o Excel em português abre certo. Texto que começa com = + - @ não vira fórmula. */
export function planilha(nome: string, linhas: (string | number | null | undefined)[][]) {
  const cel = (v: string | number | null | undefined) => { const s = typeof v === 'number' ? String(v).replace('.', ',') : `${/^[=+\-@\t\r]/.test(v ?? '') ? "'" : ''}${v ?? ''}`; return /[;,\t"\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([`\ufeff${linhas.map((l) => l.map(cel).join(';')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' })); a.download = `${nome}-${new Date().toLocaleDateString('sv')}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Barras de vendas por dia. Em 90 dias, uma barra por semana. */
export function Barras({ serie, campo, alto = 190 }: { serie: Analise['serie']; campo: 'total' | 'pedidos'; alto?: number }) {
  const [sobre, setSobre] = useState<number | null>(null);
  const passo = serie.length > 45 ? 7 : 1; const l: { de: string; ate: string; v: number }[] = []; for (let f = serie.length; f > 0; f -= passo) { const g = serie.slice(Math.max(0, f - passo), f); l.unshift({ de: g[0].dia, ate: g.at(-1)!.dia, v: g.reduce((s, x) => s + x[campo], 0) }); }
  const max = Math.max(...l.map((x) => x.v), 1); const dia = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`; const escreve = (v: number) => (campo === 'total' ? (v / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : `${v} ${v === 1 ? 'pedido' : 'pedidos'}`); const melhor = l.findIndex((x) => x.v === max && x.v > 0); const m = sobre ?? (melhor >= 0 ? melhor : l.length - 1);
  return <figure className="barras" onPointerLeave={() => setSobre(null)}><figcaption><b>{escreve(l[m].v)}</b><span>{l[m].de === l[m].ate ? `em ${dia(l[m].de)}` : `de ${dia(l[m].de)} a ${dia(l[m].ate)}`}{sobre === null && melhor >= 0 && ', o melhor do período'}</span></figcaption>
    <div style={{ height: alto }}>{l.map((x, i) => <button key={x.de} type="button" className={i === m ? 'on' : ''} onPointerEnter={() => setSobre(i)} onFocus={() => setSobre(i)} onBlur={() => setSobre(null)} aria-label={`${dia(x.de)}: ${escreve(x.v)}`}><i style={{ height: `${x.v ? Math.max(3, (x.v / max) * 100) : 0}%` }} /></button>)}</div><p aria-hidden="true"><span>{dia(l[0].de)}</span><span>{dia(l[Math.floor(l.length / 2)].de)}</span><span>{dia(l.at(-1)!.ate)}</span></p></figure>;
}
export function Contra({ agora, antes, dias }: { agora: number; antes: number; dias: number }) {
  if (!antes) return <small>{agora ? `nada nos ${dias} dias antes` : 'nada ainda'}</small>; const d = Math.round(((agora - antes) / antes) * 100);
  return <small className={d < 0 ? 'caiu' : 'subiu'}>{d > 0 ? `${d}% a mais` : d < 0 ? `${-d}% a menos` : 'igual'} que nos {dias} dias antes</small>;
}

/** Lista em grupos por dia, com o que está parado primeiro (dia vazio). `folgado`: por semana e mês, para lista com pouca coisa por dia. */
export function porDia<T>(l: T[], quando: (x: T) => number, parado: (x: T) => boolean, folgado = false) { const g = new Map<string, T[]>(); const d = (t: number) => new Date(t).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Sao_Paulo' }).replace(/^./, (x) => x.toUpperCase()); const hoje = d(Date.now()); const ontem = d(Date.now() - 864e5); for (const x of l) { const k = parado(x) ? '' : d(quando(x)); const semana = Date.now() - quando(x) < 7 * 864e5; const n = folgado && k ? (semana ? 'Últimos 7 dias' : new Date(quando(x)).toLocaleDateString('pt-BR', { month: 'long', timeZone: 'America/Sao_Paulo' }).replace(/^./, (y) => y.toUpperCase())) : k === hoje ? 'Hoje' : k === ontem ? 'Ontem' : k; g.set(n, [...(g.get(n) ?? []), x]); } return [...g]; }
