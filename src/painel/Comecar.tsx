import { Fragment, useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { TIPOS, tipoDe } from '../../compartilhado/tipos.mjs';
import { api } from '../util';
import { exemplosDe, lojaDeExemplo } from './exemplos';
import { Mascote } from './Mascote';
import { Quadro } from './Quadro';
import './painel.css';
import './leve.css';
import './comecar.css';

const SEGUIR = 'https://x.com/intent/follow?screen_name=mongarde'; const calmo = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches; const espera = (ms: number) => new Promise((ok) => { setTimeout(ok, ms); });
const PASSOS = ['Seguir no X', 'Montar a loja', 'Criar o login']; const FITAS = Array.from({ length: 26 }, (_, i) => i);
/** O que voa em volta da Sacolinha: foto, lugar na tela (em % a partir do meio), tamanho e giro. */
const VOAM = [['tenis7', -39, -25, 19, -14], ['urso', 38, -27, 14, 8], ['relogio2', -43, 13, 11, 10], ['som', 42, 12, 15, -8], ['bolsa', -28, 36, 12, -7], ['cadeira4', 28, 35, 15, 6], ['camera', -19, -39, 11, 9], ['guia', 19, -40, 10, -12], ['perfume', 47, -8, 7, 12], ['carrinho', -48, -7, 10, -6]] as const;
const ENTRAM = ['Colocando os produtos na vitrine', 'Chamando os clientes', 'Recebendo os pedidos', 'Imprimindo as etiquetas', 'Abrindo a porta'];

/** A trilha: a Sacolinha anda até o passo de agora. */
function Trilha({ atual }: { atual: number }) {
  const pc = (i: number) => (i / (PASSOS.length - 1)) * 100; const antes = Math.max(0, atual - 1);
  return <ol className="pa-trilha" style={{ '--ate': `${pc(atual)}%`, '--de': `${pc(antes)}%`, '--cheio': pc(atual) / 100, '--antes': pc(antes) / 100 } as CSSProperties} aria-label="Passos">
    {PASSOS.map((p, i) => <li key={p} className={i < atual ? 'feito' : ''} style={{ left: `${pc(i)}%` }} aria-current={i === atual ? 'step' : undefined}><span className="so-voz">{p}</span></li>)}<span key={`v${atual}`} className="pa-veio" aria-hidden="true" /><span key={atual} className="pa-anda" aria-hidden="true"><i><Mascote vivo estado="working" /></i></span></ol>;
}
/** Título que sobe palavra por palavra. */
const Titulo = ({ children }: { children: string }) => <h1 className="pa-titulo">{children.split(' ').map((p, i) => <Fragment key={`${p}${i}`}>{i > 0 && ' '}<span><span style={{ '--i': i } as CSSProperties}>{p}</span></span></Fragment>)}</h1>;
const Festa = ({ chuva = false }: { chuva?: boolean }) => <span className={chuva ? 'pa-chuva' : 'pa-estouro'} aria-hidden="true">{FITAS.map((i) => <i key={i} style={{ '--g': `${(i * 97) % 540 - 270}deg`, '--t': `${8 + ((i * 7) % 9)}px`, ...(chuva ? { left: `${(i * 37 + 4) % 100}%`, animationDelay: `${(i * 131) % 900}ms` } : { '--a': `${(i * 360) / 26}deg`, '--d': `${90 + ((i * 53) % 110)}px` }) } as unknown as CSSProperties} />)}</span>;

/** Primeiro acesso: testar uma loja cheia ou criar a sua, um passo por tela. `teste`: já tem uma loja de teste aberta e quem chegou saiu dela. */
export function Comecar({ pronto, teste }: { pronto: () => void; teste: boolean }) {
  const [busca] = useState(() => new URLSearchParams(window.location.search)); const [codigo, setCodigo] = useState(busca.get('codigo') ?? ''); const [veio] = useState(Boolean(codigo));
  const [passo, setPasso] = useState<-1 | 0 | 1 | 2>(busca.has('criar') ? 0 : -1); const [saindo, setSaindo] = useState(false); const [abriu, setAbriu] = useState(false); const [enche, setEnche] = useState(-1); const [festa, setFesta] = useState(false);
  const [tipo, setTipo] = useState('calcados'); const [nome, setNome] = useState(''); const [erro, setErro] = useState(''); const [indo, setIndo] = useState(false); const [ok, setOk] = useState(0); const q = useRef<HTMLIFrameElement>(null); const t = tipoDe(tipo);
  useEffect(() => { const f = (e: MessageEvent) => { if (e.origin === window.location.origin && e.data?.pronta) setOk((n) => n + 1); }; window.addEventListener('message', f); return () => window.removeEventListener('message', f); }, []);
  useEffect(() => { if (ok && passo === 1) q.current?.contentWindow?.postMessage({ tudo: lojaDeExemplo(tipo, nome) }, window.location.origin); }, [ok, tipo, nome, passo]);
  // A tela de agora sai antes de a próxima entrar.
  const vai = (p: typeof passo) => { setErro(''); setSaindo(true); setTimeout(() => { setSaindo(false); setPasso(p); window.scrollTo(0, 0); }, calmo() ? 0 : 200); };
  const falhou = (x: unknown) => { setErro((x as Error).message); setIndo(false); setEnche(-1); };
  const testar = async (e: FormEvent) => {
    e.preventDefault(); setErro(''); setIndo(true); setEnche(0); const passa = setInterval(() => setEnche((n) => Math.min(n + 1, ENTRAM.length - 1)), 620);
    try { await Promise.all([api('POST', '/testar', { codigo }), espera(calmo() ? 0 : 3100)]); setFesta(true); await espera(calmo() ? 0 : 700); pronto(); } catch (x) { falhou(x); } finally { clearInterval(passa); }
  };
  const criar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const d = Object.fromEntries(new FormData(e.currentTarget)); setIndo(true); setErro('');
    try { if (teste) await api('POST', '/teste/sair', { codigo }).catch((x) => { if (x.status !== 409) throw x; }); await api('POST', '/comecar', { ...d, codigo, loja: nome, tipo, exemplos: true }); setFesta(true); await espera(calmo() ? 0 : 1300); pronto(); } catch (x) { falhou(x); }
  };
  const doTerminal = (!veio || erro.includes('código')) && <label className="pa-codigo">Código que apareceu no terminal<input value={codigo} onChange={(e) => setCodigo(e.target.value)} required autoComplete="off" /></label>; const ruim = erro && <p className="ruim" role="alert">{erro}</p>;
  const volta = (p: typeof passo): ReactNode => <button type="button" className="pa-volta" disabled={indo} onClick={() => vai(p)}>Voltar</button>;

  return <main className={`comecar pa ${passo < 0 ? 'pa-abre' : ''}`} data-enche={enche >= 0 || undefined}>
    {passo >= 0 && <header><p className="cm-marca"><img src="/sacolinha.svg" alt="" width="30" height="30" />sacolinha</p><Trilha atual={passo} /><span /></header>}
    {festa && <Festa chuva />}
    <section data-saindo={saindo || undefined}>
      {passo < 0 && <div className="pa-passo">
        <span className="pa-voam" aria-hidden="true">{VOAM.map(([f, x, y, w, g], i) => <span key={f} style={{ '--x': `${x}vw`, '--y': `${y}dvh`, '--g': `${g}deg`, '--w': `${w}vw`, '--i': i } as CSSProperties}><img src={`/exemplos/${f}.webp`} alt="" /></span>)}</span>
        <span className="pa-grande"><Mascote vivo feliz={enche >= 0} estado={enche >= 0 ? 'working' : 'idle'} /></span>
        {enche >= 0 ? <p className="pa-indo" role="status" key={enche}>{ENTRAM[enche]}</p> : <><Titulo>Bora abrir a sua loja?</Titulo>
          <form onSubmit={testar}>{doTerminal}{ruim}<div className="pa-botoes"><button className="bt forte pa-x" disabled={indo}>{teste ? 'Voltar para a loja de teste' : 'Testar a loja antes de usar'}</button><button type="button" className="bt" disabled={indo} onClick={() => vai(0)}>Criar a minha loja</button></div></form></>}
      </div>}
      {passo === 0 && <div className="pa-passo">
        <img className="pa-foto" src="/quem-fez.jpg" alt="" width="132" height="132" /><Titulo>Me segue no X para abrir a loja</Titulo><p>É lá que eu solto os projetos.</p>
        <a href={SEGUIR} target="_blank" rel="noopener noreferrer" className={`bt forte pa-x ${abriu ? 'aberto' : ''}`} onClick={() => setAbriu(true)} onAuxClick={() => setAbriu(true)}><svg viewBox="0 0 24 24" width="19" fill="currentColor" aria-hidden="true"><path d="M17.8 3h3.100l-6.800 7.800L22 21h-6.300l-4.900-6.400L5.200 21H2.100l7.300-8.300L2 3h6.400l4.400 5.900L17.800 3Zm-1.100 16.200h1.700L7.500 4.700H5.600l11.100 14.500Z" /></svg>{abriu ? 'Abrir o X de novo' : 'Seguir @mongarde'}{abriu && <Festa />}</a>
        <div className="pa-botoes">{volta(-1)}<button type="button" className={`bt ${abriu ? 'forte acordou' : ''}`} disabled={!abriu} onClick={() => vai(1)}>{abriu ? 'Valeu! Continuar' : 'Continuar'}</button></div>
      </div>}
      {passo === 1 && <div className="pa-passo pa-monta"><form onSubmit={(e) => { e.preventDefault(); vai(2); }}><Titulo>O que você vai vender?</Titulo>
        <div className="cm-tipos" role="group" aria-label="Tipo de loja">{TIPOS.map((x) => { const f = exemplosDe(x.id).produtos[0].fotos[0]; return <button key={x.id} type="button" aria-pressed={x.id === tipo} onClick={() => setTipo(x.id)}><img src={`/${f.arquivo}`} alt="" /><span>{x.nome}</span></button>; })}</div>
        <label>Nome da loja<input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={40} required placeholder={t.palavra} /></label><div className="pa-botoes">{volta(0)}<button className="bt forte">Continuar</button></div></form><Quadro quadro={q} /></div>}
      {passo === 2 && <div className="pa-passo pa-login"><Titulo>Agora o seu login</Titulo><form onSubmit={criar}>
        <label>Seu nome<input name="nome" required maxLength={80} autoComplete="name" autoFocus /></label><label>E-mail<input name="email" type="email" required autoComplete="username" /></label><label>Crie uma senha<input name="senha" type="password" required minLength={8} autoComplete="new-password" placeholder="8 letras ou mais" /></label>{doTerminal}{ruim}
        <div className="pa-botoes">{volta(1)}<button className="bt forte" disabled={indo}>{indo ? 'Abrindo' : `Abrir ${nome || 'a loja'}`}</button></div></form></div>}
    </section>
  </main>;
}
