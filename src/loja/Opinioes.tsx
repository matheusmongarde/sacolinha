import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Avaliacao, Loja, ParaAvaliar, Pedido, Produto, Variante } from '../modelo';
import { api, copiar, dinheiro, fotoDe, guardado, srcFoto, zap } from '../util';
import { FotoProduto, Icone } from './comum';
import { letra } from './letra';
import { useTom } from './tom';
import { mandarFoto } from './Trocar';

const D = 'm12 3.200 2.700 5.700 6.100.8-4.500 4.300 1.200 6.200L12 17.100l-5.500 3.100 1.200-6.200L3.200 9.700l6.100-.8z';
/** Nota desenhada: a última estrela enche só o pedaço que a média pede. */
export const Estrelas = ({ nota, t = 18 }: { nota: number; t?: number }) => <span className="es" role="img" aria-label={`${nota.toLocaleString('pt-BR')} de 5 estrelas`}>{[0, 1, 2, 3, 4].map((i) => <svg key={i} viewBox="0 0 24 24" width={t} height={t} aria-hidden="true"><path d={D} opacity=".2" /><path d={D} style={{ clipPath: `inset(0 ${100 - Math.max(0, Math.min(1, nota - i)) * 100}% 0 0)` }} /></svg>)}</span>;

/** Acabou: a pessoa deixa o e-mail e a loja avisa quando chegar. */
export function AviseMe({ loja, p, v, email: dela }: { loja: Loja; p: Produto; v?: Variante; email?: string }) {
  const [email, setEmail] = useState(() => dela || guardado('quem', { email: '' }).email || ''); const [feito, setFeito] = useState<number | null>(null); const [erro, setErro] = useState(''); const [indo, setIndo] = useState(false); const qual = v?.valores.join(', ');
  if (!v || !loja.avisa) return <div className="pg-compra"><button type="button" className="botao" disabled>Acabou</button>{loja.contato.whatsapp && <a className="botao claro" href={zap(loja.contato.whatsapp, `Oi! Quando ${p.nome}${qual ? ` (${qual})` : ''} chegar, você me avisa?`)} target="_blank" rel="noreferrer">Pedir para avisar</a>}</div>;
  if (feito === v.id) return <p className="av-me ok" role="status"><Icone n="certo" /><span>Combinado. Quando {qual ? <b>{qual}</b> : 'ele'} chegar, você recebe um e-mail.</span></p>;
  return <form className="av-me" onSubmit={async (e: FormEvent) => { e.preventDefault(); setIndo(true); setErro(''); try { await api('POST', '/espera', { email, variante: v.id }); setFeito(v.id); } catch (x) { setErro((x as Error).message); } setIndo(false); }}>
    <b>{qual ? `${qual} acabou` : 'Acabou'}</b><div>{dela ? <span>{dela}</span> : <input type="email" required maxLength={120} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@email.com" aria-label="Seu e-mail" />}<button className="botao" disabled={indo}>Me avise quando chegar</button></div>{erro && <p className="erro" role="alert">{erro}</p>}</form>;
}

/** O que contou quem comprou. As fotos de verdade vêm primeiro. */
export function Opinioes({ loja, p }: { loja: Loja; p: Produto }) {
  const [l, setL] = useState<Avaliacao[]>([]); const [todas, setTodas] = useState(false); const [so, setSo] = useState<number | null>(null); const [grande, setGrande] = useState<string | null>(null); const d = useRef<HTMLDialogElement>(null); const total = p.estrelas?.total ?? 0;
  useEffect(() => { if (!total) return undefined; let vivo = true; api<{ avaliacoes: Avaliacao[] }>('GET', `/avaliacoes/${p.id}`).then((r) => { if (vivo) setL(r.avaliacoes); }, () => undefined); return () => { vivo = false; }; }, [p.id, total]);
  useEffect(() => { if (grande) d.current?.showModal(); }, [grande]); if (!p.estrelas || !l.length) return null; const fotos = l.flatMap((a) => a.fotos).slice(0, 12); const vistas = l.filter((a) => so === null || a.nota === so);
  return <section className="parte op-parte" id="opinioes"><header><div><h2 style={letra(loja.visual.fonte)}>{p.estrelas.media.toLocaleString('pt-BR', { minimumFractionDigits: 1 })}</h2><Estrelas nota={p.estrelas.media} t={26} /><p>{total === 1 ? 'Uma pessoa que comprou contou' : `${total} pessoas que compraram contaram`}</p></div>
    {total > 1 && <div className="op-barras" role="group" aria-label="Ver só uma nota">{[5, 4, 3, 2, 1].map((n) => { const q = p.estrelas!.notas[n - 1]; return <button key={n} type="button" disabled={!q} aria-pressed={so === n} aria-label={`${n} ${n === 1 ? 'estrela' : 'estrelas'}: ${q}`} onClick={() => { setSo(so === n ? null : n); setTodas(false); }}><span>{n}<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d={D} /></svg></span><i><i style={{ width: `${(q / total) * 100}%` }} /></i><b>{q}</b></button>; })}</div>}</header>
    {fotos.length > 0 && <ul className="op-fotos">{fotos.map((f) => <li key={f}><button type="button" onClick={() => setGrande(f)} aria-label="Ver a foto grande"><img src={srcFoto(f)} alt="Foto de quem comprou" loading="lazy" /></button></li>)}</ul>}
    <ul className="op-lista">{vistas.slice(0, todas ? 100 : 6).map((a) => <li key={a.id}><Estrelas nota={a.nota} />{a.texto && <p>{a.texto}</p>}<small><b>{a.nome}</b>{a.opcao && `, escolheu ${a.opcao}`}</small>{a.resposta && <blockquote><b>{loja.nome}</b>{a.resposta}</blockquote>}</li>)}</ul>
    {vistas.length > 6 && !todas && <p className="centro"><button type="button" className="botao vazado" onClick={() => setTodas(true)}>Ver todas</button></p>}
    <dialog ref={d} className="op-grande" onClose={() => setGrande(null)} onClick={() => d.current?.close()} aria-label="Foto de quem comprou">{grande && <img src={srcFoto(grande)} alt="Foto de quem comprou" />}</dialog></section>;
}

function Uma({ i, p, premio, mudou }: { i: ParaAvaliar; p: Pedido; premio: number; mudou: (p: Pedido, credito: { codigo: string; valor: number } | null) => void }) {
  const f = i.foto ? fotoDe(i.foto) : undefined; const tom = useTom(f && i.fundo ? { ...f, fundo: i.fundo } : f); const [abre, setAbre] = useState(false); const [nota, setNota] = useState(i.dada?.nota ?? 0); const [sobre, setSobre] = useState(0); const [texto, setTexto] = useState(i.dada?.texto ?? ''); const [fotos, setFotos] = useState<string[]>(i.dada?.fotos ?? []); const [subindo, setSubindo] = useState(0); const [erro, setErro] = useState(''); const [indo, setIndo] = useState(false);
  const subir = async (l: FileList | null) => { const n = [...(l ?? [])].slice(0, 5 - fotos.length); setErro(''); setSubindo(n.length); for (const a of n) { try { const x = await mandarFoto(`/pedidos/${p.codigo}/avaliar/fotos`, a); setFotos((y) => [...y, x]); } catch (e) { setErro((e as Error).message); } setSubindo((y) => y - 1); } setSubindo(0); };
  const enviar = async (e: FormEvent) => { e.preventDefault(); setIndo(true); setErro(''); try { const r = await api<{ pedido: Pedido; credito: { codigo: string; valor: number } | null }>('POST', `/pedidos/${p.codigo}/avaliar`, { produto: i.produto, nota, texto, fotos }); setAbre(false); mudou(r.pedido, r.credito); } catch (x) { setErro((x as Error).message); } setIndo(false); };
  const PALAVRA = ['', 'Não gostei', 'Deixou a desejar', 'É bom', 'Gostei', 'Amei'];
  return <li className="da-um" style={tom}><span className="da-foto">{f && <FotoProduto foto={f} nome="" />}</span><div><b>{i.nome}</b>
    {i.dada && !abre ? <><Estrelas nota={i.dada.nota} t={26} /><button type="button" className="da-muda" onClick={() => setAbre(true)}>Mudar o que contei</button></> : <form onSubmit={enviar}>
      <div className="da-estrelas" role="radiogroup" aria-label={`Sua nota para ${i.nome}`} onPointerLeave={() => setSobre(0)}>{[1, 2, 3, 4, 5].map((n) => <label key={n} onPointerEnter={() => setSobre(n)}><input type="radio" name={`nota-${i.id}`} checked={nota === n} onChange={() => { setNota(n); setAbre(true); }} aria-label={`${n} ${n === 1 ? 'estrela' : 'estrelas'}, ${PALAVRA[n].toLowerCase()}`} /><svg viewBox="0 0 24 24" width="38" height="38" aria-hidden="true"><path d={D} opacity={n <= (sobre || nota) ? 1 : 0.22} /></svg></label>)}</div>
      <span className="da-diz" aria-hidden="true">{PALAVRA[sobre || nota] || 'Toque para dar a nota'}</span>
      {nota > 0 && abre && <><textarea rows={3} maxLength={1000} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Serviu? É como na foto? Conte para quem está em dúvida" aria-label="O que você achou" />
        <div className="tr-fotos">{fotos.map((x) => <span key={x}><img src={srcFoto(x)} alt="Foto que você mandou" /><button type="button" onClick={() => setFotos(fotos.filter((y) => y !== x))} aria-label="Tirar esta foto"><Icone n="fechar" t={16} /></button></span>)}{Array.from({ length: subindo }, (_, n) => <span key={`s${n}`} className="indo" role="status" aria-label="Mandando a foto" />)}{fotos.length + subindo < 5 && <label><input type="file" accept="image/*" multiple onChange={(e) => { subir(e.target.files); e.target.value = ''; }} /><Icone n="mais" t={26} /><span>{fotos.length ? 'Mais uma' : 'Pôr foto'}</span></label>}</div>
        {premio > 0 && !fotos.length && <p>Com foto, você ganha {dinheiro(premio)} de crédito, qualquer que seja a nota.</p>}<button className="botao" disabled={indo || subindo > 0}>{indo ? 'Mandando' : 'Contar'}</button></>}{erro && <p className="erro" role="alert">{erro}</p>}</form>}</div></li>;
}
/** Na página do pedido, depois que chegou. */
export function Contar({ p, mudou }: { p: Pedido; mudou: (p: Pedido) => void }) {
  const [c, setC] = useState<{ codigo: string; valor: number } | null>(null); const [copiou, setCopiou] = useState(false); if (!p.avaliar?.itens.length) return null; const feitas = p.avaliar.itens.every((i) => i.dada);
  return <section className="contar"><h2>{feitas ? 'Obrigado por contar' : 'O que você achou?'}</h2>{c && <button type="button" className="tr-codigo" onClick={async () => setCopiou(await copiar(c.codigo))}><b>{c.codigo}</b><span>{copiou ? 'Copiado' : `Copiar crédito de ${dinheiro(c.valor)}`}</span></button>}
    <ul>{p.avaliar.itens.map((i) => <Uma key={i.id} i={i} p={p} premio={p.avaliar!.premio} mudou={(n, k) => { if (k) setC(k); mudou(n); }} />)}</ul></section>;
}
