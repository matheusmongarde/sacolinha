import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { atrasado, passoDe } from '../../compartilhado/preparo.mjs';
import { diaDaqui } from '../../compartilhado/prazo.mjs';
import type { Cargo, Pedido } from '../modelo';
import { api, dinheiro, Erro, esquecerLugares, guardado, guardar, iconeDaAba, ir, para, sem, telefone, useRota, verComo, falarPeloZapflow } from '../util';
import { esquecerFila, filaDe } from './filaFundo';
import { endereco, menuDe, MENU, novoEndereco, sabe } from './areas';
import { Arte } from './Arte';
import { Avaliacoes } from './Avaliacoes';
import { Sacolas } from './Sacolas';
import { Analises } from './Analises';
import { Clientes } from './Clientes';
import { Clube } from './Clube';
import { Colecoes } from './Colecoes';
import { acabando, Contexto, Ic, iniciais, Janela, Lugar, situacao, Titulo, Vazio, type Cliente, type NomeIcone, type Tudo } from './comum';
import { Comecar } from './Comecar';
import { Configuracoes } from './Configuracoes';
import { Descontos } from './Descontos';
import { Devolucoes } from './Devolucoes';
import { Editor } from './Editor';
import { Entrar } from './Entrar';
import { Estoque } from './Estoque';
import { Calendario } from './Agenda';
import { Conversas } from './Conversas';
import { Mural } from './Mural';
import { Atualizacoes } from './Atualizacoes';
import { Ranking } from './Ranking';
import { Inicio } from './Inicio';
import { Notas } from './Notas';
import { PaginaDaLoja } from './PaginaDaLoja';
import { Pedidos, PedidoAberto } from './Pedidos';
import { Produtos } from './Produtos';
import { TirarFundo } from './TirarFundo';
import { MOTIVO, TrocaAberta, trocaPendente } from './Trocas';
import './painel.css';
import './leve.css';
import './equipe.css';
import './comunidade.css';

const NO_CELULAR = ['', 'pedidos', 'clientes', 'produtos'];
/** Pedido e troca têm tela própria. A tela de antes fica guardada atrás, com filtro, página e rolagem, e voltar devolve ela igual. */
const PROPRIA = /^\/painel\/(pedidos|trocas)\/(\d+)$/;

/** Ir para qualquer tela, produto, pedido ou cliente. Abre com ⌘K ou Ctrl K. */
function IrPara({ tudo, fechar }: { tudo: Tudo; fechar: () => void }) {
  const d = useRef<HTMLDialogElement>(null); const [q, setQ] = useState(''); const [i, setI] = useState(0); useEffect(() => { d.current?.showModal(); }, []); const b = sem(q.trim());
  const [achou, setAchou] = useState<{ pedidos: Pedido[]; clientes: Cliente[] }>({ pedidos: [], clientes: [] });
  useEffect(() => { if (!b) { setAchou({ pedidos: [], clientes: [] }); return undefined; } let vivo = true; const t = setTimeout(() => api('GET', `/painel/procurar?q=${encodeURIComponent(q.trim())}`).then((x) => vivo && setAchou(x), () => undefined), 140); return () => { vivo = false; clearTimeout(t); }; }, [b]); // eslint-disable-line react-hooks/exhaustive-deps
  const l = useMemo(() => { const telas = menuDe(tudo.conta.cargo).flatMap((m) => m.abas.map((a) => ({ u: endereco(m.k, a.u), n: a.u || m.abas.length === 1 ? a.nome : m.nome, s: a.u ? m.nome : '', ic: m.ic }))); if (!b) return telas; const tem = (...x: string[]) => x.some((y) => sem(y).includes(b));
    return [...telas.filter((t) => tem(t.n)), ...tudo.produtos.filter((p) => tem(p.nome, p.categoria, p.marca, ...p.variantes.map((v) => v.sku ?? ''))).slice(0, 5).map((p) => ({ u: `/painel/produtos/${p.id}`, n: p.nome, s: dinheiro(p.preco), ic: 'produtos' as NomeIcone })), ...achou.clientes.map((c) => ({ u: `/painel/clientes/${c.telefone}`, n: c.nome, s: telefone(c.telefone), ic: 'clientes' as NomeIcone })), ...achou.pedidos.map((p) => ({ u: `/painel/pedidos/${p.numero}`, n: `Pedido ${tudo.loja.regras.prefixo}${p.numero}, ${p.nome}`, s: situacao(p, tudo.loja.regras.preparo), ic: 'pedidos' as NomeIcone }))]; }, [b, tudo, achou]);
  const vai = (u: string) => { d.current?.close(); ir(u); };
  return <dialog ref={d} className="ir-para" aria-label="Ir para" onClose={fechar} onClick={(e) => { if (e.target === d.current) d.current.close(); }}><div><label><Ic n="busca" t={22} /><input autoFocus value={q} placeholder="Nome, telefone, e-mail, rastreio, produto ou tela" aria-label="Ir para" role="combobox" aria-expanded="true" aria-controls="ir-lista" aria-activedescendant={l[i] ? `ir-${i}` : undefined} onChange={(e) => { setQ(e.target.value); setI(0); }} onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setI((x) => (l.length ? (x + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length : 0)); } if (e.key === 'Enter') { e.preventDefault(); if (l[i]) vai(l[i].u); } }} /></label>
    <ul id="ir-lista" role="listbox">{l.map((x, n) => <li key={x.u} id={`ir-${n}`} role="option" aria-selected={n === i} onPointerEnter={() => setI(n)} onClick={() => vai(x.u)}><Ic n={x.ic} /><b>{x.n}</b><span>{x.s}</span></li>)}</ul>{!l.length && <p>Nada com esse nome.</p>}</div></dialog>;
}

/** O que está esperando esta pessoa, por lugar do menu. */
export function esperando(tudo: Tudo) {
  const hoje = diaDaqui(Date.now()); const pre = tudo.loja.regras.preparo; const s = sabe(tudo.conta.cargo); const passo = (p: Pedido) => passoDe(p, pre); const fila = tudo.pedidos.filter((p) => (['separar', 'embalar'].includes(passo(p)) && s.mexe('preparo')) || (passo(p) === 'enviar' && s.mexe('envio')));
  return { fila, atrasados: tudo.pedidos.filter((p) => atrasado(p, hoje)), trocas: s.mexe('trocas') ? tudo.trocas.filter(trocaPendente) : [], avaliar: s.mexe('avaliacoes') ? tudo.avaliacoes.filter((a) => a.estado === 'nova') : [], falhou: s.mexe('clube') ? tudo.clube.pessoas.filter((a) => a.estado === 'atrasada') : [], baixo: s.mexe('estoque') ? acabando(tudo.loja, tudo.produtos) : [] };
}
/** Janela apertada: o menu fica só nos ícones para as telas respirarem. */
const APERTO = '(min-width: 901px) and (max-width: 1360px)';
function useAperto() {
  const [sim, setSim] = useState(() => window.matchMedia(APERTO).matches); useEffect(() => { const m = window.matchMedia(APERTO); const f = () => setSim(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []); return sim;
}
function Menu({ tudo, parte, mini, fechar, sair }: { tudo: Tudo; parte: string; mini: boolean; fechar: () => void; sair: () => void }) {
  const r = useRef<HTMLElement>(null); const m = useRef<HTMLElement>(null); const e = esperando(tudo); const menu = menuDe(tudo.conta.cargo);
  const n: Record<string, number> = { pedidos: e.fila.length + e.trocas.length, clientes: e.avaliar.length + e.falhou.length, produtos: e.baixo.length, dinheiro: tudo.dinheiro.notas + tudo.dinheiro.devolucoes, equipe: tudo.equipe.conversas + tudo.equipe.mural + tudo.equipe.convites, atualizacoes: tudo.novaVersao ? 1 : 0 };
  // O cartão branco desliza até o item aberto.
  useLayoutEffect(() => { const a = r.current?.querySelector<HTMLElement>('[aria-current]'); const x = m.current!; if (!a) { x.style.opacity = '0'; return; } x.style.opacity = '1'; x.style.transform = `translateY(${a.offsetTop}px)`; x.style.height = `${a.offsetHeight}px`; }, [parte, mini, menu.length]);
  return <aside className={`menu ${mini ? 'mini' : ''}`}><a className="m-logo" {...para('/painel', fechar)} title="Sacolinha"><img src="/sacolinha.svg" alt="" width="30" height="30" /><span>sacolinha</span></a><a className="m-loja" href="/" target="_blank" rel="noreferrer" title="Ver a loja"><i style={{ background: tudo.loja.visual.fundo, color: tudo.loja.visual.tinta }}>{tudo.loja.nome.slice(0, 1).toUpperCase()}</i><span><b>{tudo.loja.nome}</b><small>Ver a loja</small></span><Ic n="fora" t={16} /></a>
    <nav ref={r} aria-label="Painel"><i ref={m} className="m-marca" aria-hidden="true" />{menu.map((x) => <a key={x.k} {...para(endereco(x.k, x.abas[0].u), fechar)} aria-current={parte === x.k ? 'page' : undefined} title={mini ? x.nome : undefined}><i><Ic n={x.ic} /></i><span>{x.nome}</span>{n[x.k] > 0 && <b className="m-chama">{n[x.k]}</b>}</a>)}</nav>
    <div className="m-voce"><a {...para('/painel/configuracoes/conta', fechar)} title="Seu login"><i style={tudo.conta.cargo ? { background: tudo.conta.cargo.cor, color: '#fff' } : undefined}>{iniciais(tudo.conta.nome)}</i><span><b>{tudo.conta.nome}</b><small>{tudo.conta.cargo?.nome ?? 'Dono da loja'}</small></span></a><button type="button" className="bt-ic" onClick={sair} aria-label="Sair do painel" title="Sair"><svg viewBox="0 0 24 24" width="17" fill="none" stroke="currentColor" strokeWidth="1.700" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 4.500H6.500a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1H14M10.500 12h9.500M16.500 8.500 20 12l-3.500 3.500" /></svg></button></div></aside>;
}

/** O sino: só o que é novo desde a última olhada. O trabalho do dia mora em Hoje. */
function Sino({ tudo }: { tudo: Tudo }) {
  const [on, setOn] = useState(false); const c = useRef<HTMLDivElement>(null); const [visto, setVisto] = useState(() => guardado('sino-visto', 0)); const fecha = () => setOn(false); const pre = tudo.loja.regras.preparo; const valores = sabe(tudo.conta.cargo).faz('valores');
  useEffect(() => { if (!on) return undefined; const f = (e: Event) => { if (!c.current?.contains(e.target as Node)) setOn(false); }; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOn(false); }; document.addEventListener('pointerdown', f); document.addEventListener('keydown', k); return () => { document.removeEventListener('pointerdown', f); document.removeEventListener('keydown', k); }; }, [on]);
  const l = [...tudo.pedidos.map((p) => ({ k: `p${p.numero}`, t: p.criadoEm, u: `/painel/pedidos/${p.numero}`, n: p.nome, s: `Pedido novo${valores ? ` de ${dinheiro(p.total)}` : ''}, ${situacao(p, pre).toLowerCase()}` })), ...tudo.trocas.filter(trocaPendente).map((t) => ({ k: `t${t.id}`, t: t.passos.at(-1)!.quando, u: `/painel/trocas/${t.id}`, n: t.nome, s: t.estado === 'chegou' ? 'Voltou, falta conferir' : `Pediu ${t.quer === 'troca' ? 'troca' : 'devolução'}: ${MOTIVO[t.motivo].toLowerCase()}` })), ...tudo.avaliacoes.filter((a) => a.estado === 'nova').map((a) => ({ k: `a${a.id}`, t: a.quando, u: '/painel/clientes/avaliacoes', n: a.cliente, s: `Deu ${a.nota} ${a.nota === 1 ? 'estrela' : 'estrelas'} para ${a.produtoNome}` })), ...tudo.equipe.novos].sort((a, b) => b.t - a.t); const novos = l.filter((x) => x.t > visto).length;
  return <div className="sino" ref={c}><button type="button" className="bt-ic" aria-label={`Avisos${novos ? `, ${novos} novos` : ''}`} aria-expanded={on} onClick={() => { setOn(!on); const t = Date.now(); setVisto(t); guardar('sino-visto', t); }}><Ic n="sino" />{novos > 0 && <b>{novos > 99 ? '99+' : novos}</b>}</button>
    {on && <div className="s-caixa">{tudo.novaVersao && <a {...para('/painel/atualizacoes', fecha)}><b>Versão {tudo.novaVersao} da loja</b><span>Dá para atualizar em um botão</span></a>}{l.slice(0, 12).map((x) => <a key={x.k} {...para(x.u, fecha)}><b>{x.n}</b><span>{x.s}</span></a>)}{!l.length && !tudo.novaVersao && <p>Nada de novo.</p>}</div>}</div>;
}

/** Cada pessoa vê só as fotos dela no tira-fundo, e a loja de teste não se mistura com a de verdade. */
const donoDaFila = (t: Tudo) => `${t.teste ? 'teste' : 'loja'}|${t.conta.email}`;
export default function Painel() {
  const rota = useRota(); const [quem, setQuem] = useState<{ conta: { nome: string; email: string; cargo: Cargo | null } | null; nova: boolean; teste: boolean; porEmail?: boolean } | null>(null);
  const [tudo, setTudo] = useState<Tudo | null>(null); const [aviso, setAviso] = useState<{ t: string; ruim: boolean; n: number } | null>(null); const [falha, setFalha] = useState('');
  const [noite, setNoite] = useState(() => guardado<boolean>('noite', window.matchMedia('(prefers-color-scheme: dark)').matches)); const [recolhido, setRecolhido] = useState(() => guardado('menu-fino', false)); const aperto = useAperto(); const [solto, setSolto] = useState(false); useEffect(() => setSolto(false), [aperto]); const mini = aperto ? !solto : recolhido; const [gaveta, setGaveta] = useState(false); const [busca, setBusca] = useState(false); const [largar, setLargar] = useState(false); const [vez, setVez] = useState(0); const [olha, setOlha] = useState<number | null>(null); const tras = useRef(''); const pilha = useRef<string[]>([]); const altura = useRef(0); const atras = useRef<HTMLDivElement>(null);
  useEffect(() => { document.documentElement.dataset.noite = noite ? '1' : ''; guardar('noite', noite); return () => { delete document.documentElement.dataset.noite; }; }, [noite]); useEffect(() => guardar('menu-fino', recolhido), [recolhido]);

  const ver = useCallback(() => api('GET', '/eu').then((d) => { setQuem(d); setFalha(''); }, (e) => setFalha(e.message)), []);
  useEffect(() => { ver(); }, [ver]);
  const avisar = useCallback((t: string, ruim = false) => setAviso({ t, ruim, n: Date.now() }), []);
  useEffect(() => { if (!aviso) return undefined; const t = setTimeout(() => setAviso(null), aviso.ruim ? 6000 : 2600); return () => clearTimeout(t); }, [aviso]);
  const maior = useRef<number | null>(null); const papo = useRef<number | null>(null); const [fechou, setFechou] = useState(() => guardado('versao-fechada', ''));
  /** A entrada venceu ou foi derrubada: nada do que esta pessoa via fica para quem entrar depois. */
  const fora = useCallback(() => { esquecerLugares(); setTudo(null); maior.current = null; papo.current = null; ver(); }, [ver]);
  const recarregar = useCallback(async () => {
    try {
      const d = await api<Tudo>('GET', '/painel/tudo'); const n = d.pedidos[0]?.numero ?? 0;
      if (maior.current !== null && n > maior.current) { const p = d.pedidos[0]; setAviso({ t: `Pedido novo de ${p.nome}, ${dinheiro(p.total)}`, ruim: false, n: Date.now() }); if (guardado('avisar', false) && 'Notification' in window && Notification.permission === 'granted') new Notification(`Pedido novo: ${dinheiro(p.total)}`, { body: `${p.nome}, ${p.itens.map((i) => `${i.quantidade}x ${i.nome}`).join(', ')}`, tag: `pedido-${p.numero}` }); }
      const c = d.equipe.conversas; const de = d.equipe.novos.find((x) => x.k[0] === 'm'); if (papo.current !== null && c > papo.current && de && !(window.location.pathname.startsWith('/painel/equipe/conversas') && !document.hidden)) { setAviso({ t: `${de.n}: ${de.s}`.slice(0, 120), ruim: false, n: Date.now() }); if (guardado('avisar', false) && 'Notification' in window && Notification.permission === 'granted') new Notification(de.n, { body: de.s, tag: `conversa-${de.k}` }); }
      papo.current = c; maior.current = Math.max(maior.current ?? 0, n); setTudo(d); setVez((x) => x + 1); setFalha('');
    } catch (e) { if (e instanceof Erro && e.status === 401) { fora(); } else if (e instanceof Erro && e.status === 404) { verComo(null); setOlha(null); } else setFalha((e as Error).message); }
  }, [ver, fora]);
  const logado = Boolean(quem?.conta); useEffect(() => iconeDaAba('/icone.svg'), []);
  useEffect(() => { if (!logado) return undefined; recarregar(); const t = setInterval(recarregar, 20000); const f = () => { if (!document.hidden) recarregar(); }; document.addEventListener('visibilitychange', f); return () => { clearInterval(t); document.removeEventListener('visibilitychange', f); }; }, [logado, recarregar]);
  useEffect(() => { const f = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setBusca((x) => !x); } }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, []);
  const tentar = useCallback(async <T,>(f: () => Promise<T>, ok?: string) => {
    try { const r = await f(); await recarregar(); if (ok) avisar(ok); return r; } catch (e) { avisar((e as Error).message, true); if (e instanceof Erro && e.status === 401) fora(); return undefined; }
  }, [avisar, recarregar, fora]);
  const trocaOlhos = useCallback((id: number | null) => { verComo(id); esquecerLugares(); setOlha(id); setTudo(null); maior.current = null; papo.current = null; if (id) ir('/painel'); else ir('/painel/configuracoes/equipe'); recarregar(); }, [recarregar]);
  const novo = novoEndereco(rota); useEffect(() => { if (novo) ir(novo, true); }, [novo]);
  const gav = rota.match(PROPRIA); if (!gav && !novo) tras.current = rota; const fundo = gav ? tras.current || (gav[1] === 'trocas' ? '/painel/pedidos/trocas' : '/painel/pedidos') : novo ?? rota; const [, , parte = '', qual, resto] = fundo.split('/');
  // Do pedido para a troca dele e de volta: a seta refaz o caminho.
  if (!gav) pilha.current = []; else { const i = pilha.current.indexOf(rota); pilha.current = i < 0 ? [...pilha.current, rota] : pilha.current.slice(0, i + 1); } const volta = pilha.current.at(-2) ?? fundo;
  useEffect(() => { const f = () => { if (!PROPRIA.test(window.location.pathname)) altura.current = window.scrollY; }; window.addEventListener('scroll', f, { passive: true }); return () => window.removeEventListener('scroll', f); }, []);
  const lugar = MENU.find((m) => m.k === parte); const aba = lugar && (lugar.abas.find((a) => a.u && a.u === qual) ?? lugar.abas[0]);
  useEffect(() => { window.scrollTo(0, 0); }, [parte, qual]); useEffect(() => { document.title = `${gav ? `${gav[1] === 'pedidos' ? 'Pedido' : 'Troca'} ${gav[2]}` : aba ? (aba.u ? aba.nome : lugar!.nome) : 'Painel'}${tudo ? ` | ${tudo.loja.nome}` : ''}`; }, [aba, lugar, gav?.[0], tudo?.loja.nome]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => { if (gav) { atras.current?.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((d) => d.close()); window.scrollTo(0, 0); } else window.scrollTo(0, altura.current); }, [gav?.[0]]); // eslint-disable-line react-hooks/exhaustive-deps

  const daFila = tudo && !quem?.nova ? donoDaFila(tudo) : quem && !quem.conta ? '' : null; useEffect(() => { if (daFila !== null) void filaDe(daFila); }, [daFila]);

  if (falha && !tudo) return <main className="entrar"><form onSubmit={(e) => { e.preventDefault(); ver(); if (logado) recarregar(); }}><h1>O painel não abriu</h1><p>{falha}</p><button className="bt forte">Tentar de novo</button></form></main>;
  if (!quem) return null;
  if (quem.nova) return <Comecar teste={quem.teste} pronto={() => { ir('/painel', true); ver(); }} />;
  if (!quem.conta) return <Entrar pronto={ver} porEmail={Boolean(quem.porEmail)} />;
  if (!tudo) return null;
  const sair = () => { api('POST', '/sair', {}).then(() => { esquecerLugares(); setTudo(null); maior.current = null; papo.current = null; ver(); }, (e) => avisar(e.message, true)); };
  const criarAMinha = () => api('POST', '/teste/sair', {}).then(async (r) => { await esquecerFila(donoDaFila(tudo)); esquecerLugares(); window.location.assign(`/painel?criar=1&codigo=${r.codigo}`); }, (e) => { setLargar(false); avisar(e.message, true); });
  const { cargo } = tudo.conta; const meu = menuDe(cargo).find((m) => m.k === parte); const numero = qual && /^\d+$/.test(qual) ? Number(qual) : null;
  const telas: Record<string, () => ReactNode> = { '': () => <Inicio />, pedidos: () => <Pedidos qual={qual} />, clientes: () => <Clientes qual={qual} />, 'clientes/sacolas': () => <Sacolas />, 'clientes/avaliacoes': () => <Avaliacoes />, 'clientes/clube': () => <Clube />, produtos: () => (qual ? <Editor key={qual} id={qual === 'novo' ? null : numero} /> : <Produtos />), 'produtos/estoque': () => <Estoque />, 'produtos/colecoes': () => <Colecoes />, 'produtos/tirar-fundo': () => <TirarFundo />, 'produtos/arte': () => <Arte key={resto} id={resto ? Number(resto) : null} />,
    promocoes: () => <Descontos qual={qual} />, dinheiro: () => <Analises />, 'dinheiro/devolucoes': () => <Devolucoes />, 'dinheiro/notas': () => <Notas />, 'equipe/calendario': () => <Calendario id={resto && /^\d+$/.test(resto) ? Number(resto) : null} />, 'equipe/mural': () => <Mural />, 'equipe/conversas': () => <Conversas sala={resto} />, pagina: () => <PaginaDaLoja />, configuracoes: () => <Configuracoes qual={qual} sair={sair} />, ranking: () => <Ranking />, atualizacoes: () => <Atualizacoes /> };
  const proibida = lugar && !(parte === 'configuracoes' && qual === 'conta') && !meu?.abas.some((a) => a.u === aba!.u); const abre = telas[aba?.u ? `${parte}/${aba.u}` : parte] ?? telas[parte];
  const e = esperando(tudo); const nPed = e.fila.length + e.trocas.length; const nEquipe = tudo.equipe.conversas + tudo.equipe.mural + tudo.equipe.convites;

  falarPeloZapflow(tudo.comZap);
  return <Contexto.Provider value={{ ...tudo, vez, verComo: trocaOlhos, recarregar, avisar, tentar }}>
    <div className={`painel p-${parte || 'inicio'} ${aba?.u ? `p-${aba.u}` : ''} ${mini ? 'fino' : ''} ${gaveta ? 'gaveta' : ''}`}>
      <div className="p-menu"><Menu tudo={tudo} parte={parte} mini={mini && !gaveta} fechar={() => setGaveta(false)} sair={sair} /><button type="button" className="m-alca" onClick={() => (aperto ? setSolto(!solto) : setRecolhido(!recolhido))} aria-label={mini ? 'Abrir o menu' : 'Recolher o menu'}><Ic n={mini ? 'depois' : 'antes'} t={15} /></button></div>
      <button type="button" className="p-fundo" aria-label="Fechar o menu" onClick={() => setGaveta(false)} />
      <div className="p-tela">
        <div className="topo-p"><button type="button" className="ir-bt" onClick={() => setBusca(true)}><Ic n="busca" /><span>Ir para…</span><kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'} K</kbd></button>
          <div className="tema" role="group" aria-label="Tema"><button type="button" aria-pressed={noite} onClick={() => setNoite(true)} aria-label="Escuro"><Ic n="lua" t={16} /></button><button type="button" aria-pressed={!noite} onClick={() => setNoite(false)} aria-label="Claro"><Ic n="sol" t={16} /></button></div>
          <div className="tp-lado">{tudo.teste && !cargo && <button type="button" className="tp-teste" onClick={() => setLargar(true)}><i />Loja de teste<b>Criar a minha</b></button>}<Sino tudo={tudo} /></div></div>
        {largar && <Janela nome="Criar a sua loja?" fechar={() => setLargar(false)}><div className="campos-p"><p>A loja de teste some, com tudo que você mexeu nela. A sua começa limpa.</p><div className="tp-bts"><button type="button" className="bt" onClick={() => setLargar(false)}>Continuar testando</button><button type="button" className="bt forte" onClick={criarAMinha}>Criar a minha loja</button></div></div></Janela>}
        {olha !== null && cargo && <div className="olhando" role="status"><i style={{ background: cargo.cor }} /><span>Você está vendo o painel como <b>{cargo.nome}</b>. Nada que você clicar é gravado.</span><button type="button" className="bt pequeno" onClick={() => trocaOlhos(null)}>Voltar para a minha conta</button></div>}
        {tudo.novaVersao && fechou !== tudo.novaVersao && parte !== 'atualizacoes' && <div className="nova-p" role="status"><span>Saiu a versão <b>{tudo.novaVersao}</b> da loja</span><a className="bt forte pequeno" {...para('/painel/atualizacoes')}>Ver o que mudou</a><button type="button" className="bt-ic" aria-label="Fechar o aviso" onClick={() => { setFechou(tudo.novaVersao!); guardar('versao-fechada', tudo.novaVersao!); }}><Ic n="fechar" t={16} /></button></div>}
        <main>{gav && (gav[1] === 'pedidos' ? <PedidoAberto key={`p${gav[2]}`} n={Number(gav[2])} volta={volta} /> : <TrocaAberta key={`t${gav[2]}`} id={Number(gav[2])} volta={volta} />)}<div ref={atras} className="p-atras" hidden={Boolean(gav)}>{!lugar ? <Titulo>Essa página não existe</Titulo> : proibida ? <Vazio titulo="Esta parte não é do seu cargo"><p>Quem cuida da loja pode liberar em Configurações, Equipe.</p><a className="bt forte" {...para('/painel')}>Voltar para Hoje</a></Vazio> : <Lugar.Provider value={meu ? { k: meu.k, nome: meu.nome, abas: parte === 'pedidos' ? [] : parte === 'equipe' ? meu.abas.map((x) => ({ ...x, n: { calendario: tudo.equipe.convites, mural: tudo.equipe.mural, conversas: tudo.equipe.conversas }[x.u] })) : meu.abas, atual: aba!.u } : null}>{abre()}</Lugar.Provider>}</div></main>
      </div>
      <nav className="p-baixo" aria-label="Atalhos">{menuDe(cargo).filter((m) => NO_CELULAR.includes(m.k)).map((m) => <a key={m.k} {...para(endereco(m.k, m.abas[0].u))} aria-current={parte === m.k ? 'page' : undefined}><Ic n={m.ic} t={21} /><span>{m.nome}</span>{m.k === 'pedidos' && nPed > 0 && <b>{nPed}</b>}</a>)}<button type="button" onClick={() => setGaveta(true)}><Ic n="menu" t={21} /><span>Menu</span>{nEquipe > 0 && <b>{nEquipe}</b>}</button></nav>
      {busca && <IrPara tudo={tudo} fechar={() => setBusca(false)} />}
      <div className="avisos" aria-live="polite">{aviso && <p key={aviso.n} className={aviso.ruim ? 'ruim' : ''}>{aviso.t}</p>}</div>
    </div>
  </Contexto.Provider>;
}
