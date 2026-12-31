import { lazy, Suspense, useEffect, useState } from 'react';
import { UFS } from '../../compartilhado/frete.mjs';
import type { Caminho, Pedido } from '../modelo';
import { api, semQuebrar } from '../util';
import { usePainel, usePode } from './comum';

const Mapa = lazy(() => semQuebrar(import('../loja/Rastro')));
export type Etiqueta = { id: string; nome: string; preco: number; dias: number | null; escolhida: boolean; pacotes: number }; export type Etiquetas = { cobrado: number; conexao: string; opcoes: Etiqueta[] };
export const pronta = (p: Pedido) => Boolean(p.envios?.some((e) => e.estado === 'pronta')); const parada = (p: Pedido) => p.envios?.find((e) => ['carrinho', 'paga'].includes(e.estado));
/** Vai de transportadora: precisa de etiqueta antes de sair. */
export const pedeEtiqueta = (p: Pedido) => p.entrega.endereco && !pronta(p) && Boolean(p.servico || parada(p) || (p.entrega.nome === 'Entrega em casa' && p.freteCheio === null));
export async function imprimir(pedidos: number[], tentar: ReturnType<typeof usePainel>['tentar']) {
  // A janela abre no clique; se esperasse a resposta, o navegador bloquearia.
  const j = window.open('', '_blank'); const r = await tentar(() => api<{ url: string }>('POST', '/painel/envios/imprimir', { pedidos })); if (!r || !j) { j?.close(); return; } j.location.href = r.url; if (!r.url.startsWith('/')) { j.opener = null; return; }
  // A folha é nossa: assim que abrir, já chama a impressora.
  const t = setInterval(() => { try { if (j.closed) clearInterval(t); else if (j.document.readyState === 'complete' && j.document.querySelector('.eti')) { clearInterval(t); j.focus(); j.print(); } } catch { clearInterval(t); } }, 120);
}

/** O caminho do pacote visto do painel, com passo escrito à mão. */
export function CaminhoDoPedido({ p }: { p: Pedido }) {
  const { tentar } = usePainel(); const { mexe } = usePode(); const [r, setR] = useState<Caminho | null>(null); const [abre, setAbre] = useState(false); const [d, setD] = useState({ cidade: '', uf: p.endereco?.uf ?? '', texto: '' }); const ler = () => api<{ rastro: Caminho | null }>('GET', `/painel/pedidos/${p.numero}/rastro`).then((x) => setR(x.rastro), () => undefined);
  const marca = `${p.etapa}${p.passos?.length}`; useEffect(() => { ler(); const t = setInterval(ler, 30000); return () => clearInterval(t); }, [p.numero, marca]); if (!r) return null; // eslint-disable-line react-hooks/exhaustive-deps
  const faz = async (f: () => Promise<unknown>) => { const x = await tentar(f); await ler(); return x; };
  return <section className="um-rastro"><Suspense fallback={null}><Mapa r={r} painel /></Suspense>{mexe('envio') && <div className="um-acoes">{p.servico?.conexao === 'demonstracao' && p.etapa === 'enviado' && <button type="button" className="bt" onClick={() => faz(() => api('POST', `/painel/pedidos/${p.numero}/simular`, {}))}>Simular a próxima cidade</button>}{p.etapa === 'enviado' && <button type="button" className="bt" aria-expanded={abre} onClick={() => setAbre(!abre)}>Escrever um passo</button>}{r.passos.at(-1)?.mao && <button type="button" className="bt" onClick={() => faz(() => api('DELETE', `/painel/pedidos/${p.numero}/rastro/${r.passos.at(-1)!.id}`))}>Tirar o último que escrevi</button>}</div>}
    {abre && <form className="et" onSubmit={async (e) => { e.preventDefault(); if (await faz(() => api('POST', `/painel/pedidos/${p.numero}/rastro`, d))) { setAbre(false); setD({ ...d, cidade: '', texto: '' }); } }}><div className="com-uf"><label>Cidade<input required maxLength={80} value={d.cidade} onChange={(e) => setD({ ...d, cidade: e.target.value })} /></label><label>Estado<input required maxLength={2} value={d.uf} list="ufs" onChange={(e) => setD({ ...d, uf: e.target.value.toUpperCase() })} /></label></div><datalist id="ufs">{UFS.map((u: string) => <option key={u} value={u} />)}</datalist><label>O que aconteceu<input maxLength={200} value={d.texto} placeholder="Ex.: Já estou perto" onChange={(e) => setD({ ...d, texto: e.target.value })} /></label><button className="bt forte">Pôr no mapa do cliente</button></form>}</section>;
}

