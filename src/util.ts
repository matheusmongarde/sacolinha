import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { promessa } from '../compartilhado/prazo.mjs';
import type { Dia, Entrega, Foto, Loja, Produto, Variante } from './modelo';

export const dinheiro = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
// O número muda quando as fotos de exemplo mudam, para o navegador não mostrar as antigas.
/** Foto sem fundo, só pelo nome: serve para capa de coleção e fotos do cartão, que guardam um nome e nada mais. */
export const eSolta = (arquivo: string) => /-r\.\w+$/.test(arquivo) || /^exemplos\/(?!cena-|crua-)/.test(arquivo);
export const fotoDe = (arquivo: string) => ({ arquivo, recortada: eSolta(arquivo), fundo: null, valor: null });
/** O ícone da aba: a logo da loja na loja, a Sacolinha no painel. */
export const iconeDaAba = (href: string) => { document.querySelectorAll('link[rel="icon"]').forEach((l) => l.remove()); const l = document.createElement('link'); l.rel = 'icon'; l.href = href; document.head.append(l); };
export const srcFoto = (arquivo: string) => (arquivo.startsWith('exemplos/') ? `/${arquivo}?2` : `/fotos/${arquivo}`);
/** `c-…` é o apelido que o servidor manda para quem não pode ver o número. */
export const telefone = (t: string) => (t.startsWith('c-') ? '' : t).replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');
/** A partir de quanto o frete sai grátis no Brasil todo. */
export const gratisDesde = (l: Loja) => { const v = [...l.entregas.flatMap((e) => (e.gratisAcima && !e.ceps && e.area !== 'cidade' ? [e.gratisAcima] : [])), ...l.gratis.filter((r) => !r.ufs.length).map((r) => r.minimo)]; return v.length ? Math.min(...v) : null; };
/** Com o ZapFlow ligado, falar com o cliente é lá dentro: a conversa abre com o texto pronto. Sem ele, abre o WhatsApp. */
let noZap = false; export const falarPeloZapflow = (sim: boolean) => { noZap = sim; };
export const zap = (numero: string, texto: string) => (noZap ? `/api/painel/conversar?${new URLSearchParams({ telefone: numero, texto })}` : `https://wa.me/55${numero}?text=${encodeURIComponent(texto)}`);

export class Erro extends Error { constructor(texto: string, public status: number, public dados: any) { super(texto); } }
/** "Ver como": o dono olha o painel com os olhos de um cargo. Vale só nesta aba, até ele voltar. */
let olhos: number | null = null; export const verComo = (id: number | null) => { olhos = id; };
export async function api<T = any>(metodo: string, url: string, corpo?: unknown): Promise<T> {
  let r: Response;
  const arquivo = corpo instanceof Blob;
  try {
    r = await fetch(`/api${url}`, { method: metodo, headers: { 'x-loja': '1', ...(olhos && url.startsWith('/painel') ? { 'x-ver-como': String(olhos) } : {}), ...(corpo === undefined ? {} : { 'content-type': arquivo ? corpo.type : 'application/json' }) }, body: corpo === undefined ? undefined : arquivo ? corpo : JSON.stringify(corpo) });
  } catch { throw new Erro('Sem conexão com a loja. Confira a internet e tente de novo.', 0, {}); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Erro(d.erro || 'Algo deu errado aqui. Tente de novo.', r.status, d);
  return d;
}

// ---- endereços da loja, sem biblioteca
/** Cada página aberta guarda de onde a pessoa veio (`de`) e um número só dela (`n`): é o que faz o Voltar cair no lugar certo. */
type Marca = { de?: string; n?: number } | null; const marca = () => window.history.state as Marca;
const aqui = () => window.location.pathname + window.location.search;
export function ir(url: string, trocar = false) {
  const alvo = new URL(url, window.location.href); if (alvo.pathname + alvo.search === aqui() && !alvo.hash) return; // a mesma página de novo deixaria o Voltar sem efeito
  if (trocar) window.history.replaceState(marca(), '', url); else window.history.pushState({ de: aqui(), n: Date.now() + Math.random() }, '', url);
  window.dispatchEvent(new Event('mudou-rota'));
}
/** Volta de verdade para onde a pessoa estava, com a rolagem dela. Quem chegou por um link de fora vai para `reserva`. */
export const voltar = (reserva: string) => { if (marca()?.de) window.history.back(); else ir(reserva); };
/** Volta para dentro de uma área: se veio de lá, refaz o caminho; se veio de outro lugar, abre a porta dela. */
export const voltarPara = (area: string, reserva: string) => { if (marca()?.de?.startsWith(area)) window.history.back(); else ir(reserva); };
/** Um "voltar" que é link: se a página anterior era essa mesma, refaz o caminho; se não, abre. */
export const paraTras = (url: string) => ({ href: url, onClick: (e: MouseEvent) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  e.preventDefault(); if (marca()?.de?.split('?')[0] === url.split('?')[0]) window.history.back(); else ir(url);
} });
/** Como o useState, mas quem sai e volta encontra do jeito que deixou. Entrar de novo pelo menu começa do zero. */
const lugares = new Map<string, unknown>(); /** Saiu da conta ou trocou de olhos: nada do que estava na tela pode sobrar. */ export const esquecerLugares = () => lugares.clear(); const chaveDe = (nome: string) => `${marca()?.n ?? 0}|${window.location.pathname}|${nome}`;
export function useNoLugar<T>(nome: string, inicial: T) {
  const [dono] = useState(() => window.location.pathname); const [v, set] = useState<T>(() => { const k = chaveDe(nome); return lugares.has(k) ? lugares.get(k) as T : inicial; });
  useEffect(() => { if (window.location.pathname === dono) lugares.set(chaveDe(nome), v); });
  return [v, set] as const;
}
/** Como o useEffect, mas só quando algo muda: não roda ao abrir a tela. */
export function useAoMudar(f: () => void, deps: unknown[]) { const antes = useRef(deps); useEffect(() => { if (antes.current.some((x, i) => x !== deps[i])) { antes.current = deps; f(); } }); }
export function useRota() {
  const [r, set] = useState(window.location.pathname);
  useEffect(() => {
    const f = () => set(window.location.pathname);
    window.addEventListener('popstate', f); window.addEventListener('mudou-rota', f);
    return () => { window.removeEventListener('popstate', f); window.removeEventListener('mudou-rota', f); };
  }, []);
  return r;
}
/** O que vem depois do ? no endereço: os filtros marcados. */
export function useProcura() {
  const [r, set] = useState(window.location.search);
  useEffect(() => { const f = () => set(window.location.search); window.addEventListener('popstate', f); window.addEventListener('mudou-rota', f); return () => { window.removeEventListener('popstate', f); window.removeEventListener('mudou-rota', f); }; }, []);
  return r;
}
/** Link de verdade (abre em outra aba, dá para copiar) que não recarrega a página. */
export const para = (url: string, antes?: () => void) => ({ href: url, onClick: (e: MouseEvent) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  e.preventDefault(); antes?.(); ir(url);
} });

// ---- escolha do produto
export const temEstoque = (v: Variante) => v.estoque === null || v.estoque > 0;
export const primeira = (p: Produto) => p.variantes.find(temEstoque) || p.variantes[0];
export const precoDa = (p: Produto, v?: Variante) => v?.preco ?? p.preco;
/** O preço riscado desta opção: na campanha é o de ontem, fora dela é o que o dono escreveu. */
export const antesDa = (p: Produto, v?: Variante) => (v?.preco != null ? v.antes : undefined) ?? p.precoDe;
/** Põe o dia em que chega nas entregas da própria loja. `preparo`: o que o produto pede para ficar pronto. */
export const comDia = <T extends Entrega>(l: Loja, e: T, preparo = 0): T & { chega?: string; ate?: string | null } => (e.dias == null ? e : { ...e, ...promessa(l, { dias: e.dias, preparo, propria: true }) });
/** Menor preço entre as opções, para mostrar "a partir de" quando elas custam diferente. */
export const menorPreco = (p: Produto) => { const l = p.variantes.map((v) => precoDa(p, v)); const valor = l.length ? Math.min(...l) : p.preco; const v = p.variantes.find((x) => precoDa(p, x) === valor); return { valor, antes: (v?.preco != null ? v.antes : p.antes) ?? valor, varia: new Set(l).size > 1 }; };
export const fotoDa = (p: Produto, valores: string[] = []): Foto | undefined => p.fotos.find((f) => f.valor && valores.includes(f.valor)) || p.fotos[0];
/** Troca uma escolha. Se a combinação não existe em estoque, vai para a mais perto que tem. */
export function trocar(p: Produto, atual: string[], onde: number, valor: string) {
  const quer = atual.map((x, i) => (i === onde ? valor : x)); const igual = (v: Variante) => v.valores.filter((x, i) => x === quer[i]).length;
  const l = p.variantes.filter((v) => v.valores[onde] === valor).sort((a, b) => Number(temEstoque(b)) - Number(temEstoque(a)) || igual(b) - igual(a));
  return l[0]?.valores ?? quer;
}
export const existe = (p: Produto, onde: number, valor: string) => p.variantes.some((v) => v.valores[onde] === valor && temEstoque(v));

export async function copiar(t: string) {
  try { await navigator.clipboard.writeText(t); return true; } catch {
    const a = document.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.append(a); a.select();
    const ok = document.execCommand('copy'); a.remove(); return ok;
  }
}
export function guardar(chave: string, v: unknown) { try { localStorage.setItem(chave, JSON.stringify(v)); } catch { /* navegação privada: segue sem guardar */ } }
export function guardado<T>(chave: string, padrao: T): T { try { return JSON.parse(localStorage.getItem(chave) || '') ?? padrao; } catch { return padrao; } }

/** Saiu da conta neste aparelho: o que a pessoa escreveu ou comprou não fica para o próximo que abrir. */
export function esquecerPessoa() { for (const k of ['quem', 'endereco', 'cep', 'ultimo-pedido', 'sacola', 'cupom']) try { localStorage.removeItem(k); } catch { /* navegação privada */ } try { sessionStorage.removeItem('recado-pagar'); } catch { /* idem */ } }

/** "Seg. a sex., das 9h às 18h. Sáb., das 9h às 14h": dias seguidos com a mesma hora viram um só. */
export function horarioEscrito(l: Dia[]) {
  const nome = ['dom.', 'seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.']; const h = (x: string) => x.replace(/^0/, '').replace(':00', 'h').replace(':', 'h');
  const grupos: Dia[][] = [];
  for (const d of [...l].sort((a, b) => ((a.dia + 6) % 7) - ((b.dia + 6) % 7)).filter((x) => x.aberto)) {
    const g = grupos.at(-1); const u = g?.at(-1);
    if (g && u && u.abre === d.abre && u.fecha === d.fecha && (u.dia + 1) % 7 === d.dia) g.push(d); else grupos.push([d]);
  }
  return grupos.map((g) => { const f = `${nome[g[0].dia]}${g.length > 1 ? ` ${g.length === 2 ? 'e' : 'a'} ${nome[g.at(-1)!.dia]}` : ''}, das ${h(g[0].abre)} às ${h(g[0].fecha)}`; return f[0].toUpperCase() + f.slice(1); }).join('. ');
}
export const sem = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** O que a pessoa escreveu bate com este produto? Todas as palavras precisam aparecer, em qualquer lugar da ficha. */
export const achado = (p: Produto, q: string) => { const t = sem([p.nome, p.categoria, p.sub, p.marca, p.descricao, ...Object.values(p.ficha ?? {}).flat(), ...p.opcoes.flatMap((o) => o.valores.map((v) => v.nome))].join(' ')); return sem(q).split(/\s+/).every((x) => t.includes(x)); };
/** CPF ou CNPJ com a pontuação, assim que fica completo. */
export const doc = (t: string) => { const n = t.replace(/[.\-/\s]/g, ''); return /^\d{11}$/.test(n) ? n.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : /^[\dA-Z]{12}\d{2}$/i.test(n) ? n.toUpperCase().replace(/(.{2})(.{3})(.{3})(.{4})(.{2})/, '$1.$2.$3/$4-$5') : t; };

/** O cartão já foi mandado e o banco ainda não respondeu. */
export const emAnalise = (p: { etapa: string; pago: boolean; cobranca?: { meio: string; estado: string; url: string | null; conexao: string } | null }) => p.etapa === 'novo' && !p.pago && p.cobranca?.meio === 'cartao' && p.cobranca.estado === 'aberto' && !p.cobranca.url && p.cobranca.conexao !== 'demonstracao';

/** Abre a página de novo, uma vez só a cada 20 segundos. Diz se vai abrir. */
export function abrirDeNovo() { const antes = Number(sessionStorage.getItem('abriu-de-novo')); if (Date.now() - antes < 20000) return false; sessionStorage.setItem('abriu-de-novo', String(Date.now())); window.location.reload(); return true; }
/** Peça que a página busca depois. Sumiu na atualização: a página abre de novo; se ainda assim não vier, fica sem a peça. */
export const semQuebrar = <T,>(busca: Promise<{ default: T }>) => busca.catch(() => (abrirDeNovo() ? new Promise<{ default: T }>(() => undefined) : { default: (() => null) as unknown as T }));
