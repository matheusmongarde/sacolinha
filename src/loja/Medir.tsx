import { useEffect, useState } from 'react';
import type { Loja, Pedido, Produto, Variante } from '../modelo';
import { guardado, guardar, para, precoDa } from '../util';

type Item = { id: string; nome: string; opcao: string; preco: number; quantidade: number };
type Fato = { oque: 'pagina' | 'produto' | 'sacola' | 'fechar' | 'compra'; pagina: string; titulo: string; itens?: Item[]; valor?: number; pedido?: string };
let moldura: HTMLIFrameElement | null = null; let pronta = false; let fila: Fato[] = [];
/** De onde a pessoa veio. Guardo na chegada: o endereço muda enquanto ela anda pela loja, e o clique do anúncio não pode se perder. */
const veio = { busca: window.location.search, de: document.referrer && new URL(document.referrer).origin !== window.location.origin ? document.referrer : '' };
const CLIQUE = /^(utm_\w+|gclid|gbraid|wbraid|fbclid|ttclid|msclkid)$/;
/** O endereço que quem mede pode ver. O pedido, a conta e os links de e-mail têm código só do cliente: vão sem ele. */
const limpa = (rota: string) => (/^\/(pedido|sacola|parar|conta)(\/|$)/.test(rota) ? `/${rota.split('/')[1]}` : rota);
const mandar = (f: Fato) => { if (moldura && pronta) moldura.contentWindow?.postMessage({ medir: f }, window.location.origin); else if (fila.length < 40) fila.push(f); };
/** Conta um fato para quem a loja ligou. Sem a pessoa aceitar, nada sai: fica na fila desta aba e some com ela. */
export const medir = (oque: Fato['oque'], itens: { p: Produto; v: Variante; quantidade: number }[] = []) => mandar({ oque, pagina: limpa(window.location.pathname), titulo: document.title, itens: itens.map(({ p, v, quantidade }) => ({ id: `v${v.id}`, nome: p.nome, opcao: v.valores.join(', '), preco: precoDa(p, v), quantidade })), valor: itens.reduce((s, { p, v, quantidade }) => s + precoDa(p, v) * quantidade, 0) });
/** A compra, uma vez por pedido neste aparelho, só quando ela vale: paga, ou combinada de pagar ao receber. */
export function medirCompra(p: Pedido, prefixo: string) {
  const ja = guardado<number[]>('medidos', []); if (p.teste || p.etapa === 'cancelado' || ja.includes(p.numero) || Date.now() - p.criadoEm > 3 * 864e5 || !(p.pago || p.pagamento === 'entrega') || p.pagamento === 'troca') return; guardar('medidos', [...ja.slice(-30), p.numero]);
  mandar({ oque: 'compra', pagina: '/pedido', titulo: 'Pedido feito', pedido: `${prefixo}${p.numero}`, valor: p.total, itens: p.itens.map((i) => ({ id: `v${i.variante}`, nome: i.nome, opcao: i.opcao, preco: i.preco, quantidade: i.quantidade })) });
}
function ligar() {
  if (moldura) return; const q = new URLSearchParams(); if (veio.de) q.set('de', veio.de); new URLSearchParams(veio.busca).forEach((v, k) => { if (CLIQUE.test(k)) q.set(k, v); });
  const f = document.createElement('iframe'); f.src = `/medir?${q}`; f.referrerPolicy = 'no-referrer'; f.title = 'Medição'; f.tabIndex = -1; f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden';
  window.addEventListener('message', (e) => { if (e.origin === window.location.origin && e.source === f.contentWindow && e.data?.medidor) { pronta = true; const l = fila; fila = []; l.forEach(mandar); } }); document.body.appendChild(f); moldura = f;
}

export const pedirCookies = () => window.dispatchEvent(new Event('cookies'));
/** Só aparece em loja que mede. As duas respostas têm o mesmo peso, e dá para mudar de ideia no rodapé. */
export function Cookies({ loja, rota }: { loja: Loja; rota: string }) {
  const [sim, setSim] = useState<boolean | null>(() => guardado('cookies', null)); const m = loja.medir; const [abre, setAbre] = useState(false);
  useEffect(() => { const f = () => setAbre(true); window.addEventListener('cookies', f); return () => window.removeEventListener('cookies', f); }, []);
  useEffect(() => { if (m && sim) ligar(); }, [m, sim]); useEffect(() => { if (m) { const t = setTimeout(() => medir('pagina'), 60); return () => clearTimeout(t); } return undefined; }, [m, rota]);
  if (!m || (sim !== null && !abre)) return null;
  const diz = (v: boolean) => { const tira = sim && !v; guardar('cookies', v); setSim(v); setAbre(false); if (!v) fila = []; if (tira) { for (const c of document.cookie.split(';')) { const n = c.split('=')[0].trim(); if (/^(_ga|_fb|_tt|_gcl)/.test(n)) for (const d of ['', `;domain=${window.location.hostname}`, `;domain=.${window.location.hostname.split('.').slice(-2).join('.')}`, `;domain=.${window.location.hostname.split('.').slice(-3).join('.')}`]) document.cookie = `${n}=;path=/;max-age=0${d}`; } window.location.reload(); } };
  return <section className="cookies" role="dialog" aria-label="Cookies"><p>Podemos contar sua visita para saber quais anúncios funcionam? <a {...para('/privacidade')}>Como usamos</a></p><div><button type="button" onClick={() => diz(false)}>Não</button><button type="button" onClick={() => diz(true)}>Pode</button></div></section>;
}
