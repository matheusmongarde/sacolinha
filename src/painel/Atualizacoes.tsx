import { useCallback, useEffect, useRef, useState } from 'react';
import novidades from '../../compartilhado/novidades.json';
import { api, para } from '../util';
import { dataCurta, Ic, quando, Titulo, useBusca, usePainel, usePode } from './comum';
import { Mascote } from './Mascote';
import { ArcoRiscos, Regua } from './Riscos';

type Estrelas = { daLoja: boolean; total: number; copias: number; url: string; projetos: { nome: string; estrelas: number; url: string }[] };
type Dados = { atual?: string; segue?: boolean; pode?: boolean; nova?: { versao: string; notas: string; quando: number | null } | null; vista?: number | null; estado?: 'parado' | 'baixando' | 'montando' | 'trocando' | 'erro'; erro?: string; ultima?: { estado: 'atualizou' | 'voltou'; de: string; para: string; quando: number } | null };
const PASSOS = [['baixando', 'Baixando'], ['montando', 'Montando'], ['trocando', 'Trocando']] as const;
/** As notas vêm em Markdown: aqui vira texto limpo, em linhas. */
const linhas = (t: string) => t.split('\n').filter((l) => !/^\s*#/.test(l)).map((l) => l.replace(/^[#>\s]*[-*]?\s*/, '').replace(/\*\*|__|`/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim()).filter(Boolean).slice(0, 30);
const dataDe = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const Itens = ({ l }: { l: string[] }) => <ul className="at-itens">{l.map((t, i) => <li key={i}>{t}</li>)}</ul>;

/** O número anda até o valor novo em vez de pular. */
function useContador(alvo: number) {
  const [v, setV] = useState(0); const atual = useRef(0);
  useEffect(() => { const de = atual.current; if (de === alvo) return undefined; if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { atual.current = alvo; setV(alvo); return undefined; } const t0 = performance.now(); const dura = Math.min(1400, 300 + Math.abs(alvo - de) * 40); let q = 0; const passo = (t: number) => { const p = Math.min(1, Math.max(0, (t - t0) / dura)); atual.current = Math.round(de + (alvo - de) * (1 - (1 - p) ** 3)); setV(atual.current); if (p < 1) q = requestAnimationFrame(passo); }; q = requestAnimationFrame(passo); return () => cancelAnimationFrame(q); }, [alvo]);
  return v;
}

/** Só o dono procura e troca a versão. Enquanto troca, a loja fica uns segundos fora: a tela espera ela voltar e recarrega na nova. */
function useVersao(dono: boolean) {
  const { tentar, avisar } = usePainel(); const [d, setD] = useState<Dados | null>(null); const [indo, setIndo] = useState(false); const era = useRef(0); const ver = useCallback(() => api<Dados>('GET', '/painel/versao').then((x) => { setD(x); return x; }, () => null), []); useEffect(() => { if (dono) ver(); }, [ver, dono]);
  const andando = PASSOS.some(([k]) => k === d?.estado) || era.current > 0;
  useEffect(() => { if (!andando) return undefined; const t = setInterval(async () => { const x = await ver(); if (!x || !era.current) return; if (x.estado === 'erro') { era.current = 0; return; } if (x.estado === 'parado' && x.ultima && x.ultima.quando > era.current) window.location.reload(); }, 2000); return () => clearInterval(t); }, [andando, ver]);
  return { d, indo, andando,
    procurar: async () => { setIndo(true); const x = await tentar(() => api<Dados>('POST', '/painel/versao/procurar')); if (x) { setD(x); if (!x.nova) avisar('Você já está na mais nova'); } setIndo(false); },
    atualizar: async () => { setIndo(true); era.current = Date.now(); if (await tentar(() => api('POST', '/painel/versao/atualizar', { versao: d!.nova!.versao })) === undefined) era.current = 0; await ver(); setIndo(false); } };
}

function Estrelas() {
  const { d, erro } = useBusca<Estrelas | null>('/painel/estrelas'); const primeiro = useRef<number | null>(null); if (d && primeiro.current === null) primeiro.current = d.total; const n = useContador(d?.total ?? 0); const novas = d ? d.total - (primeiro.current ?? d.total) : 0;
  const alvo = [100, 250, 500, 1000, 2500, 5000, 1e4, 25e3, 5e4, 1e5].find((x) => x > (d?.total ?? 0)) ?? 1e6;
  return <section className="cartao at-estrelas" aria-label="Estrelas no GitHub"><p className="at-vivo"><i aria-hidden="true" />ao vivo{novas > 0 && <b>+{novas} agora</b>}</p>
    {d ? <><ArcoRiscos parte={n / alvo} cor="coral"><b aria-label={`${d.total} estrelas`}>{n.toLocaleString('pt-BR')}</b><small>{d.daLoja ? 'estrelas no GitHub' : 'estrelas nos projetos'}</small></ArcoRiscos><a className="bt forte" href={d.url} target="_blank" rel="noreferrer"><Ic n="estrela" />Dar uma estrela</a>
      {d.projetos.length > 0 && <ul>{d.projetos.map((p) => <li key={p.nome}><a href={p.url} target="_blank" rel="noreferrer"><span>{p.nome}</span><Regua n={26} partes={[{ v: p.estrelas, c: 'r1' }, { v: d.projetos[0].estrelas - p.estrelas, c: '' }]} /><b>{p.estrelas.toLocaleString('pt-BR')}</b></a></li>)}</ul>}</>
      : <p className="at-fora">{erro || 'O GitHub não respondeu. Eu tento de novo em um minuto.'}</p>}</section>;
}

const MARCAS = {
  youtube: 'M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z',
  x: 'M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z',
  instagram: 'M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077',
};
const REDES = [
  { id: 'youtube', diz: 'Quer aprender como eu faço?', faz: 'Ver no YouTube', u: 'https://www.youtube.com/@mongarde' },
  { id: 'x', diz: 'Onde eu solto os projetos', faz: 'Seguir @mongarde', u: 'https://x.com/intent/follow?screen_name=mongarde' },
  { id: 'instagram', diz: 'Onde eu mostro os projetos e solto os spoilers', faz: 'Seguir @mongarde_', u: 'https://instagram.com/mongarde_' },
  { id: 'cafe', diz: 'Te ajudou? Me paga um cafezinho', faz: 'Pagar um café', u: 'https://deidegraca.com.br' },
] as const;
const Cafe = () => <span className="at-cafe" aria-hidden="true"><i /><i /><i /><b /><u /><s /></span>;

/** O que esta versão tem, a próxima quando sair, quem fez e as estrelas ao vivo. */
export function Atualizacoes() {
  const { dono } = usePode(); const { d, indo, andando, procurar, atualizar } = useVersao(dono); const [atual, ...antigas] = novidades; const nova = d?.nova; const i = PASSOS.findIndex(([k]) => k === d?.estado); const recente = d?.ultima && Date.now() - d.ultima.quando < 7 * 864e5 ? d.ultima : null;
  return <><Titulo lado={dono && d?.segue && !nova && !andando && <button type="button" className="bt" disabled={indo} onClick={procurar}>{indo ? 'Procurando' : 'Procurar versão nova'}</button>}>Atualizações</Titulo>
    <div className="at"><section className="cartao at-versao">
      {andando ? <><header><Mascote estado="working" vivo /><b>{nova?.versao ?? d?.atual}</b><span><h2>Atualizando a loja</h2><small>{d?.estado === 'trocando' ? 'Ela volta em alguns segundos' : 'Ela continua vendendo enquanto isso. Leva uns minutos'}</small></span></header><ol className="ve-passos">{PASSOS.map(([k, n], x) => <li key={k} className={x < i ? 'foi' : x === i ? 'agora' : ''}>{n}</li>)}</ol></>
        : nova ? <><header><Mascote estado="waiting" /><b>{nova.versao}</b><span><h2>Saiu versão nova</h2><small>{[`Você está na ${d!.atual}`, nova.quando && `esta saiu ${dataCurta(nova.quando)}`].filter(Boolean).join(', ')}</small></span>{d!.pode && <button type="button" className="bt forte" disabled={indo} onClick={atualizar}>Atualizar a loja</button>}</header>{!d!.pode && <p>Ligue a loja com npm start para atualizar por aqui.</p>}<Itens l={linhas(nova.notas)} /></>
          : <><header><Mascote feliz={recente?.estado === 'atualizou'} /><b>{atual.versao}</b><span><h2>{atual.titulo}</h2>{(atual.data || d?.vista) && <small>{[atual.data && dataDe(atual.data), d?.vista && `conferida ${quando(d.vista)}, é a mais nova`].filter(Boolean).join(', ')}</small>}</span></header><Itens l={atual.itens} /></>}
      {d?.estado === 'erro' && <p className="um-aviso"><span>{d.erro}</span></p>}{recente && !andando && <p className="um-aviso"><span>{recente.estado === 'atualizou' ? `Atualizada da ${recente.de} para a ${recente.para}, ${quando(recente.quando)}.` : `A ${recente.para} não abriu neste computador, então a loja voltou para a ${recente.de} sem perder nada.`}</span></p>}
      {(nova ? novidades : antigas).map((v) => <details key={v.versao}><summary>{v.versao === d?.atual ? 'A sua versão' : 'Versão'} {v.versao}, {v.titulo.toLowerCase()}<Ic n="baixo" /></summary><Itens l={v.itens} /></details>)}
      {dono && <a className="at-copias" {...para('/painel/configuracoes/versao')}><Ic n="nuvem" />Cópias de segurança da loja<Ic n="depois" t={16} /></a>}</section>
      <Estrelas />
      <section className="cartao at-quem" aria-labelledby="quem-fez"><img src="/quem-fez.jpg" alt="" width="132" height="132" /><h2 id="quem-fez"><small>Quem fez</small>Matheus Mongarde</h2>
        <ul>{REDES.map((r) => <li key={r.id}><a href={r.u} target="_blank" rel="noreferrer">{r.id === 'cafe' ? <Cafe /> : <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true"><path d={MARCAS[r.id]} /></svg>}<b>{r.diz}</b><span>{r.faz}<Ic n="fora" t={15} /></span></a></li>)}</ul></section></div></>;
}
