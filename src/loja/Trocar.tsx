import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { TopoDentro } from './Abas';
import { comBonus, daLoja, valorDaTroca } from '../../compartilhado/troca.mjs';
import type { Loja, Pedido, Quer, Troca, Trocavel } from '../modelo';
import { api, copiar, dinheiro, fotoDe, ir, para, srcFoto, zap } from '../util';
import { FotoProduto, Icone } from './comum';
import { Quantos } from './Quantos';
import { useTom } from './tom';

const VIVAS = ['pedida', 'aprovada', 'voltando', 'chegou'];
export const trocaViva = (p: Pedido) => p.trocas.find((t) => VIVAS.includes(t.estado));
/** Ainda sobrou alguma coisa que não foi trocada nem devolvida? */
export const sobrou = (p: Pedido) => p.trocas.filter((t) => !['recusada', 'desistiu'].includes(t.estado)).flatMap((t) => t.itens).reduce((s, i) => s - i.quantidade, p.itens.reduce((s, i) => s + i.quantidade, 0)) > 0;

/** Foto de celular passa de 10 MB: diminui no aparelho e só então manda. */
export async function mandarFoto(url: string, a: File) {
  let b: ImageBitmap; try { b = await createImageBitmap(a, { imageOrientation: 'from-image' }); } catch { throw new Error('Não consegui abrir essa foto. Mande em JPG ou PNG.'); }
  const e = Math.min(1, 1600 / Math.max(b.width, b.height)); const c = document.createElement('canvas'); c.width = Math.round(b.width * e); c.height = Math.round(b.height * e); c.getContext('2d')!.drawImage(b, 0, 0, c.width, c.height); b.close();
  const f = await new Promise<Blob | null>((ok) => { c.toBlob(ok, 'image/jpeg', 0.86); }); if (!f) throw new Error('Não consegui preparar a foto.'); return (await api<{ arquivo: string }>('POST', url, f)).arquivo;
}

type Item = Trocavel['itens'][number];
function Escolher({ i, q, muda }: { i: Item; q: number; muda: (q: number) => void }) {
  const f = i.foto ? fotoDe(i.foto) : undefined; const tom = useTom(f && i.fundo ? { ...f, fundo: i.fundo } : f); const acabou = i.restam < 1;
  return <li className={`tr-item ${q ? 'vai' : ''} ${acabou ? 'ja' : ''}`} style={tom}><button type="button" aria-pressed={q > 0} disabled={acabou} onClick={() => muda(q ? 0 : 1)}><span className="tr-foto">{f && <FotoProduto foto={f} nome="" pressa />}{q > 0 && <i><Icone n="certo" t={22} /></i>}</span><b>{i.nome}</b><small>{acabou ? 'Troca já pedida' : [i.opcao, dinheiro(i.preco)].filter(Boolean).join(', ')}</small></button>
    {q > 0 && i.restam > 1 && <Quantos q={q} max={i.restam} muda={(n) => muda(Math.max(1, n))} nome={i.nome} />}</li>;
}

export function Trocar({ loja, codigo, dela, selos }: { dela: boolean; selos: number; loja: Loja; codigo: string }) {
  const [a, setA] = useState<Trocavel | null>(null); const [ruim, setRuim] = useState(''); const [vai, setVai] = useState<Record<number, number>>({}); const [motivo, setMotivo] = useState<Troca['motivo'] | null>(null); const [texto, setTexto] = useState(''); const [fotos, setFotos] = useState<string[]>([]); const [subindo, setSubindo] = useState(0);
  const [quer, setQuer] = useState<Quer | null>(null); const [por, setPor] = useState<Record<number, number>>({}); const [chave, setChave] = useState(''); const [erro, setErro] = useState(''); const [indo, setIndo] = useState(false); const fim = useRef<HTMLParagraphElement>(null);
  useEffect(() => { api<Trocavel>('GET', `/pedidos/${codigo}/troca`).then((x) => { setA(x); const so = x.itens.filter((i) => i.restam > 0); if (so.length === 1) setVai({ [so[0].id]: 1 }); }, (e) => setRuim(e.message)); }, [codigo]);
  const itens = useMemo(() => a?.itens.filter((i) => vai[i.id]) ?? [], [a, vai]);
  if (!a) return <main className="so-aviso">{ruim && <><h1>Não dá para trocar agora</h1><p>{ruim}</p><a className="botao" {...para(`/pedido/${codigo}`)}>Voltar ao pedido</a></>}</main>;
  const m = a.motivos.find((x) => x.id === motivo); const agora = itens.reduce((s, i) => s + i.preco * vai[i.id], 0); const culpa = Boolean(motivo && daLoja(motivo));
  const conta = (comFrete: boolean) => valorDaTroca({ subtotal: a.subtotal, desconto: a.desconto, frete: a.frete, antes: a.antes, agora, comFrete }) as { itens: number; frete: number; total: number }; const v = conta(a.antes + agora === a.subtotal && a.freteVolta && (a.arrependeu || culpa));
  // Com defeito, pode vir outro igual. Nos outros casos, só opção diferente.
  const pelo = (i: Item) => i.opcoes.filter((o) => culpa || !o.mesma); const tem = (i: Item, o: Item['opcoes'][number]) => o.restam === null || o.restam >= vai[i.id]; const daPraTrocar = itens.length > 0 && itens.every((i) => pelo(i).some((o) => tem(i, o)));
  const mexe = (f: () => void) => { setErro(''); f(); }; const certo = quer === 'troca' ? daPraTrocar && itens.every((i) => pelo(i).some((o) => o.id === por[i.id] && tem(i, o))) : Boolean(quer) && (quer !== 'dinheiro' || !a.porFora || chave.trim());
  const falta = !itens.length ? 'Escolha o que vai voltar' : !m ? 'Diga o que aconteceu' : m.foto && !fotos.length ? 'Mande uma foto' : culpa && !texto.trim() ? 'Conte o que aconteceu' : !quer ? 'Escolha o que você quer' : !certo ? (quer === 'troca' ? 'Escolha pelo que trocar' : 'Escreva a sua chave Pix') : '';
  const subir = async (l: FileList | null) => { const n = [...(l ?? [])].slice(0, 6 - fotos.length); if (!n.length) return; setErro(''); setSubindo(n.length); for (const f of n) { try { const x = await mandarFoto(`/pedidos/${codigo}/fotos`, f); setFotos((y) => [...y, x]); } catch (e) { setErro((e as Error).message); } setSubindo((y) => y - 1); } setSubindo(0); };
  const enviar = async (e: FormEvent) => {
    e.preventDefault(); if (indo || falta) return; setIndo(true); setErro('');
    try { await api('POST', `/pedidos/${codigo}/trocas`, { motivo, texto, fotos: m!.foto ? fotos : [], quer, devolverPara: chave, itens: itens.map((i) => ({ id: i.id, quantidade: vai[i.id], variante: por[i.id] })) }); ir(`/pedido/${codigo}`, true); }
    catch (x) { setErro((x as Error).message); setIndo(false); api<Trocavel>('GET', `/pedidos/${codigo}/troca`).then(setA, () => undefined); setTimeout(() => fim.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50); }
  };
  return <main className="trocar"><TopoDentro dela={dela} selos={selos} area={`/pedido/${codigo}`} reserva={`/pedido/${codigo}`} /><h1>Trocar ou devolver</h1><form onSubmit={enviar}>
    <section><h2>O que vai voltar?</h2><ul className={`tr-itens n${Math.min(a.itens.length, 4)}`}>{a.itens.map((i) => <Escolher key={i.id} i={i} q={vai[i.id] ?? 0} muda={(n) => mexe(() => setVai({ ...vai, [i.id]: n }))} />)}</ul></section>
    {itens.length > 0 && <section><h2>O que aconteceu?</h2><div className="tr-motivos" role="group" aria-label="O que aconteceu">{a.motivos.map((x) => <button key={x.id} type="button" aria-pressed={motivo === x.id} disabled={!x.vale} onClick={() => mexe(() => { setMotivo(x.id); setPor({}); setQuer(null); })}><b>{x.nome}</b><small>{x.vale ? `Até ${x.dias} dias depois de chegar` : `O prazo era de ${x.dias} dias`}</small></button>)}</div>
      {a.motivos.every((x) => !x.vale) && loja.contato.whatsapp && <a className="botao claro" href={zap(loja.contato.whatsapp, 'Oi! Preciso de ajuda com um pedido que já chegou.')} target="_blank" rel="noreferrer">Falar com a loja no WhatsApp</a>}
      {m && <div className="tr-conta"><label>{culpa ? 'Conte o que veio de errado' : 'Quer contar mais?'}<textarea rows={3} maxLength={1000} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={culpa ? 'Ex.: a sola descolou no primeiro dia' : 'Se quiser'} /></label>
        {m.foto && <div className="tr-fotos">{fotos.map((f) => <span key={f}><img src={srcFoto(f)} alt="Foto que você mandou" /><button type="button" onClick={() => setFotos(fotos.filter((x) => x !== f))} aria-label="Tirar esta foto"><Icone n="fechar" t={16} /></button></span>)}{Array.from({ length: subindo }, (_, n) => <span key={`s${n}`} className="indo" role="status" aria-label="Mandando a foto" />)}{fotos.length + subindo < 6 && <label><input type="file" accept="image/*" multiple onChange={(e) => { subir(e.target.files); e.target.value = ''; }} /><Icone n="mais" t={26} /><span>{fotos.length ? 'Mais uma' : 'Pôr foto'}</span></label>}</div>}</div>}</section>}
    {m && <section><h2>O que você quer?</h2><div className="tr-quer" role="group" aria-label="O que você quer">
      {itens.some((i) => pelo(i).length) && <button type="button" aria-pressed={quer === 'troca'} disabled={!daPraTrocar} onClick={() => mexe(() => { setQuer('troca'); setPor(Object.fromEntries(itens.flatMap((i) => { const l = pelo(i).filter((o) => tem(i, o)); return l.length === 1 ? [[i.id, l[0].id]] : []; }))); })}><span>Outro no lugar</span><b>{daPraTrocar ? 'Sem pagar mais' : 'Acabou'}</b></button>}
      <button type="button" aria-pressed={quer === 'credito'} onClick={() => mexe(() => setQuer('credito'))}><span>Crédito na loja</span><b>{dinheiro(comBonus(v.total, a.bonus))}</b>{a.bonus > 0 && <small>{a.bonus}% a mais</small>}</button>
      <button type="button" aria-pressed={quer === 'dinheiro'} onClick={() => mexe(() => setQuer('dinheiro'))}><span>Dinheiro de volta</span><b>{dinheiro(v.total)}</b>{v.frete > 0 && <small>com o frete</small>}</button></div>
      {quer === 'troca' && itens.map((i) => <div key={i.id} className="tr-por" role="group" aria-label={`Trocar ${i.nome} por`}><b>{i.nome}{i.opcao && `, ${i.opcao}`}, por:</b><div>{pelo(i).map((o) => <button key={o.id} type="button" className="op" aria-pressed={por[i.id] === o.id} disabled={!tem(i, o)} title={tem(i, o) ? undefined : 'Acabou'} onClick={() => mexe(() => setPor({ ...por, [i.id]: o.id }))}>{o.mesma ? `Outro igual${o.nome ? `, ${o.nome}` : ''}` : o.nome}</button>)}</div></div>)}
      {quer === 'dinheiro' && a.porFora && <label className="tr-chave">Sua chave Pix, para a loja devolver<input value={chave} maxLength={200} onChange={(e) => setChave(e.target.value)} placeholder="CPF, celular, e-mail ou chave aleatória" /></label>}</section>}
    {erro && <p ref={fim} className="erro" role="alert">{erro}</p>}
    <footer><button className="botao" disabled={Boolean(falta) || indo || subindo > 0}>{indo ? 'Enviando' : falta || (quer === 'troca' ? 'Pedir a troca' : quer === 'credito' ? `Pedir ${dinheiro(comBonus(v.total, a.bonus))} de crédito` : `Pedir ${dinheiro(v.total)} de volta`)}</button></footer>
  </form></main>;
}

const DIZ: Record<Troca['estado'], (t: Troca) => string> = {
  pedida: () => 'A loja já vai responder', aprovada: (t) => (t.como === 'etiqueta' ? 'Leve aos Correios' : t.como === 'loja' ? 'Traga na loja' : 'Pode mandar de volta'), voltando: () => 'Está voltando para a loja', chegou: () => 'A loja está conferindo',
  feita: (t) => (t.novo ? 'Estamos separando o novo' : t.credito && !t.devolvido ? `${dinheiro(t.credito.valor)} de crédito` : `${dinheiro(t.devolvido)} de volta`), recusada: () => 'A loja não aceitou a troca', desistiu: () => '',
};
/** Uma troca dentro da página do pedido: o que fazer agora, e só. */
export function VerTroca({ t, p, loja, mudou }: { t: Troca; p: Pedido; loja: Loja; mudou: () => void }) {
  const i = t.itens.find((x) => x.foto); const f = i?.foto ? fotoDe(i.foto) : undefined; const tom = useTom(f && i?.fundo ? { ...f, fundo: i.fundo } : f); const [copiou, setCopiou] = useState(false); const [erro, setErro] = useState(''); const [indo, setIndo] = useState(false); const [certeza, setCerteza] = useState(false);
  const faz = async (acao: string, d: object = {}) => { setIndo(true); setErro(''); try { await api('POST', `/pedidos/${p.codigo}/trocas/${t.id}/${acao}`, d); setCerteza(false); mudou(); } catch (e) { setErro((e as Error).message); } setIndo(false); };
  const codigo = t.estado === 'aprovada' ? t.codigo : t.credito?.codigo ?? ''; const feitos = { pedida: 1, aprovada: 2, voltando: 3, chegou: 3, feita: 4, recusada: 0, desistiu: 0 }[t.estado]; const w = loja.contato.whatsapp;
  const troca = t.itens.map((x) => `${x.quantidade > 1 ? `${x.quantidade}× ` : ''}${x.nome}${x.opcao ? ` ${x.opcao}` : ''}${x.nova ? ` por ${x.nova}` : ''}`).join(', '); const total = t.valor + t.frete;
  return <section className={`tr-vivo e-${t.estado}`} style={tom}><div className="tr-lado">{f && <FotoProduto foto={f} nome="" />}</div><div className="tr-diz"><small>{t.quer === 'troca' ? 'Troca' : 'Devolução'}: {troca}</small><h2>{DIZ[t.estado](t)}</h2>
    {t.estado === 'pedida' && <p>{t.quer === 'troca' ? 'O produto novo fica guardado para você quando ela aprovar.' : `Você pediu ${dinheiro(total + t.bonus)} ${t.quer === 'credito' ? 'em crédito' : 'de volta'}.`} Avisamos no seu e-mail.</p>}
    {t.estado === 'aprovada' && <>{t.como === 'etiqueta' && <p>{t.codigo ? 'Mostre este código no balcão. Já está pago.' : 'O código está chegando no seu e-mail. Já está pago.'}</p>}{t.como === 'loja' && loja.contato.endereco && <p>{loja.contato.endereco}</p>}{t.recado && <p className="tr-recado">{t.recado}</p>}</>}
    {codigo && <button type="button" className="tr-codigo" onClick={async () => { if (await copiar(codigo)) { setCopiou(true); setTimeout(() => setCopiou(false), 2500); } }}><b>{codigo}</b><span>{copiou ? 'Copiado' : 'Copiar'}</span></button>}
    {t.estado === 'recusada' && <p className="tr-recado">{t.resposta}</p>}
    {t.estado === 'feita' && t.credito && <p>{t.devolvido > 0 ? `Mais ${dinheiro(t.credito.valor)} de crédito: use o código` : 'Use o código'} na hora de fechar o próximo pedido.</p>}{t.estado === 'feita' && t.devolvido > 0 && <p>No cartão, aparece na fatura. No Pix, volta para a conta que pagou.</p>}
    {feitos > 0 && <ol aria-label={`Passo ${feitos} de 4`}>{[1, 2, 3, 4].map((n) => <li key={n} className={n <= feitos ? 'ok' : ''} />)}</ol>}
    <div className="tr-bts">{t.novo && <a className="botao" {...para(`/pedido/${t.novo.codigo}`)}>Acompanhar o novo</a>}{t.estado === 'feita' && t.credito && !t.devolvido && <a className="botao" {...para('/produtos')}>Escolher outro</a>}{t.estado === 'recusada' && w && <a className="botao" href={zap(w, `Oi! É sobre a troca do pedido ${loja.regras.prefixo}${p.numero}.`)} target="_blank" rel="noreferrer">Falar com a loja</a>}
      {VIVAS.includes(t.estado) && (['dinheiro', 'credito'] as const).filter((q) => q !== t.quer).filter((q) => q === 'credito' || p.cobranca).map((q) => <button key={q} type="button" disabled={indo} onClick={() => faz('mudar', { quer: q })}>Prefiro {q === 'dinheiro' ? 'o dinheiro' : loja.trocas.bonus ? `crédito, com ${loja.trocas.bonus}% a mais` : 'crédito'}</button>)}
      {['pedida', 'aprovada'].includes(t.estado) && (certeza ? <button type="button" disabled={indo} onClick={() => faz('desistir')}>Vou ficar com ele</button> : <button type="button" onClick={() => setCerteza(true)}>Desistir</button>)}</div>
    {erro && <p className="erro" role="alert">{erro}</p>}</div></section>;
}
