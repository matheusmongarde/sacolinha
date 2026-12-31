import { useState } from 'react';
import { escrever } from '../../compartilhado/recado.mjs';
import { api, dinheiro, para } from '../util';
import { Escolher, Ic, Janela, Mini, useBusca, usePainel, usePode, type Cliente } from './comum';

export type Grupo = 'hora' | 'sumiu' | 'primeira' | 'ritmo';
export type Modelo = { filtro: Grupo; texto: string; cupom: string | null };
export const eGrupo = (f: string): f is Grupo => ['hora', 'sumiu', 'primeira', 'ritmo'].includes(f);
const GRUPO: Record<Grupo, { nome: string; assunto: string; texto: (loja: string) => string }> = {
  hora: { nome: 'Hora de voltar', assunto: '{nome}, faz um tempo que você não aparece', texto: (l) => `Oi, {nome}! Aqui é da ${l}. Faz um tempo que você não aparece e lembrei de você. Ainda tem {produto}, que você costuma levar.` },
  sumiu: { nome: 'Sumiram', assunto: '{nome}, a gente sente a sua falta', texto: (l) => `Oi, {nome}! Aqui é da ${l}. Faz tempo que você não compra com a gente e queria te ver de volta. O {produto} que você levou ainda está aqui.` },
  primeira: { nome: 'Primeira compra', assunto: '{nome}, obrigado pela primeira compra', texto: (l) => `Oi, {nome}! Aqui é da ${l}. Obrigado por comprar com a gente pela primeira vez. Se quiser ajuda para escolher a próxima, é só responder.` },
  ritmo: { nome: 'No ritmo', assunto: '{nome}, obrigado por voltar sempre', texto: (l) => `Oi, {nome}! Aqui é da ${l}. Você compra sempre com a gente, e queria te agradecer por isso.` },
};
export const modeloDe = (filtro: Grupo, loja: string): Modelo => ({ filtro, texto: GRUPO[filtro].texto(loja), cupom: null });
/** O produto da pessoa, se a loja ainda tem para vender. */
export function useTem() { const { produtos } = usePainel(); return (leva: { id: number | null; nome: string } | null) => (leva && produtos.some((p) => p.id === leva.id && p.situacao === 'ativo' && p.variantes.some((v) => v.estoque !== 0)) ? leva.nome : null); }

/** Uma mensagem para o grupo inteiro. À direita, como ela chega em uma pessoa de verdade. */
export function Escrever({ filtro, cupom: comeca = null, fechar, umaPorVez }: { filtro: Grupo; cupom?: string | null; fechar: () => void; umaPorVez: (m: Modelo) => void }) {
  const { loja, cupons, carteiro, tentar, recarregar } = usePainel(); const { ve } = usePode(); const g = GRUPO[filtro]; const [assunto, setAssunto] = useState(g.assunto); const [texto, setTexto] = useState(g.texto(loja.nome)); const [cod, setCod] = useState<string | null>(comeca); const [i, setI] = useState(0); const [vai, setVai] = useState(false);
  const { d: n } = useBusca<{ total: number; vai: number; semEmail: number; parou: number; chamados: number }>(`/painel/recados?filtro=${filtro}`); const { d } = useBusca<{ clientes: Cliente[] }>(`/painel/clientes?filtro=${filtro}&ordem=chamar&por=8`); const tem = useTem();
  const valem = cupons.filter((c) => c.situacao === 'ativo'); const cupom = valem.find((c) => c.codigo === cod) ?? null; const l = d?.clientes ?? []; const c = l[i % Math.max(1, l.length)]; const troca = (t: string, com = true) => (c ? escrever(t, { nome: c.nome, produto: tem(c.leva), cupom: com ? cupom : null }) : '');
  const fora = n ? [n.chamados && `${n.chamados} já ${n.chamados === 1 ? 'foi chamada' : 'foram chamadas'} há menos de 14 dias`, n.semEmail && `${n.semEmail} sem e-mail`, n.parou && `${n.parou} ${n.parou === 1 ? 'pediu' : 'pediram'} para não receber`].filter(Boolean).join(', ') : '';
  const mandar = async () => { setVai(true); const r = await tentar(() => api<{ foram: number }>('POST', '/painel/recados', { filtro, assunto, texto, cupom: cod }), 'E-mails na fila. Saem aos poucos'); setVai(false); if (r) { await recarregar(); fechar(); } };
  const junta = (x: string) => setTexto((t) => `${t.trimEnd()} ${x}`);
  return <Janela larga nome={`Escrever para ${n?.total ?? ''} ${n?.total === 1 ? 'pessoa' : 'pessoas'}`} fechar={fechar}><div className="ec">
    <div className="ec-form"><label>Assunto do e-mail<input value={assunto} maxLength={90} onChange={(e) => setAssunto(e.target.value)} /></label>
      <label>Mensagem<textarea rows={7} maxLength={1500} value={texto} onChange={(e) => setTexto(e.target.value)} /></label>
      <div className="ec-poe"><span>Colocar</span><button type="button" className="bt pequeno" onClick={() => junta('{nome}')}>Nome da pessoa</button><button type="button" className="bt pequeno" onClick={() => junta('{produto}')}>O que ela mais leva</button></div>
      {ve('promocoes') && valem.length > 0 && <div className="ec-cupom"><span>Cupom junto</span><Escolher nome="Cupom" todos="Sem cupom" valor={cod} opcoes={valem.map((x) => [x.codigo, `${x.codigo}, ${x.tipo === 'frete' ? 'frete grátis' : x.tipo === 'percentual' ? `${x.valor}%` : dinheiro(x.valor)}`] as const)} muda={setCod} /></div>}</div>
    <div className="ec-ve"><header><span>{c ? `Como chega para ${c.nome.split(' ')[0]}` : 'Ninguém neste grupo'}</span>{l.length > 1 && <button type="button" className="bt pequeno" onClick={() => setI(i + 1)}>Ver outra pessoa</button>}</header>
      {c && <article><b>{troca(assunto, false)}</b><p>{troca(texto)}</p>{c.leva && tem(c.leva) && <div><Mini foto={c.leva.foto} fundo={c.leva.fundo} nome={c.leva.nome} /><span>{c.leva.nome}</span></div>}</article>}</div>
    <footer className="ec-pe"><p>{carteiro ? <><b>{n?.vai ?? 0} {n?.vai === 1 ? 'pessoa recebe' : 'pessoas recebem'}</b>{fora && <small>Ficam de fora: {fora}</small>}</> : <><b>Falta ligar o e-mail da loja</b><small>Com ele, a mensagem sai para todas de uma vez</small></>}</p>
      <button type="button" className="bt" disabled={!texto.trim() || !l.length} onClick={() => { umaPorVez({ filtro, texto, cupom: cod }); fechar(); }}><Ic n="zap" t={17} />Uma por vez no WhatsApp</button>
      {carteiro ? <button type="button" className="bt forte" disabled={vai || !n?.vai || !assunto.trim() || !texto.trim()} onClick={mandar}><Ic n="email" t={17} />Mandar por e-mail</button> : ve('configuracoes') && <a className="bt forte" {...para('/painel/configuracoes/conexoes')}>Conectar e-mail</a>}</footer></div></Janela>;
}
