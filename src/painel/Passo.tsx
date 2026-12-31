import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { atrasado, passoDe } from '../../compartilhado/preparo.mjs';
import { diaDaqui } from '../../compartilhado/prazo.mjs';
import type { Pedido } from '../modelo';
import { emAnalise, api, dinheiro, guardado, guardar, zap } from '../util';
import { imprimir, pedeEtiqueta, pronta, type Etiquetas } from './Despacho';
import { Faltou, mensagem, Problema } from './UmPedido';
import { faz as fazDias, Ic, Mini, usePainel, usePode } from './comum';

export const semDemo = (n: string) => n.replace(/^Demonstração /, '');
/** Um passo numerado. O da vez é o único com botão preto. */
export const Etapa = ({ n, nome, onde, children }: { n: number; nome: string; onde: 'foi' | 'aqui' | 'depois'; children?: ReactNode }) => <li className={onde} aria-current={onde === 'aqui' ? 'step' : undefined}><i>{onde === 'foi' ? <Ic n="certo" t={14} /> : n}</i><div><h3>{nome}</h3>{children}</div></li>;
export const jaImprimiu = (n: number) => guardado<number[]>('impressos', []).includes(n);
export const anotaImpresso = (l: number[]) => guardar('impressos', [...new Set([...guardado<number[]>('impressos', []), ...l])].slice(-500));

/** Abre a conversa e deixa anotado quem falou, para ninguém falar duas vezes. */
export function Avisar({ p, nome = 'Avisar no WhatsApp', forte = false }: { p: Pedido; nome?: string; forte?: boolean }) {
  const { loja, recarregar } = usePainel(); if (!p.telefone) return null;
  return <a className={`bt ${forte ? 'forte' : ''}`} title={p.avisado ? `Falaram ${fazDias(p.avisado.quando)}` : undefined} href={zap(p.telefone, mensagem(p, loja.nome, `${loja.regras.prefixo}${p.numero}`))} target="_blank" rel="noreferrer" onClick={() => { api('POST', `/painel/pedidos/${p.numero}/avisado`, {}).then(recarregar, () => undefined); }}><Ic n="zap" t={17} />{nome}</a>;
}
/** A folha que vai colada na caixa, igual sai na impressora. */
function Folha({ p }: { p: Pedido }) {
  const [x, setX] = useState<{ html: string; oficial: string | null } | null>(null); const marca = `${p.numero}${p.etapa}${p.envios?.map((e) => e.estado + e.rastreio).join()}`;
  useEffect(() => { let vivo = true; api<{ html: string; oficial: string | null }>('GET', `/painel/pedidos/${p.numero}/previa`).then((r) => vivo && setX(r), () => undefined); return () => { vivo = false; }; }, [p.numero, marca]);
  return <aside className="folha"><div role="img" aria-label={`Etiqueta de ${p.nome}`} dangerouslySetInnerHTML={{ __html: x?.html ?? '' }} />{x?.oficial && <small>Na impressora sai a folha oficial do {x.oficial}</small>}</aside>;
}
export type Pega = { k: string | number; nome: string; foto?: string | null; fundo?: string | null; n: number; det?: string };
/** O que pegar, com a foto grande: quem está na prateleira acha pelo olho e marca com um toque. */
export function Pegar({ itens }: { itens: Pega[] }) {
  const [ok, setOk] = useState<Pega['k'][]>([]); const { mexe } = usePode();
  return <ul className="pega">{itens.map((i) => <li key={i.k}><label className={ok.includes(i.k) ? 'on' : ''}><input type="checkbox" disabled={!mexe('preparo')} checked={ok.includes(i.k)} onChange={() => setOk(ok.includes(i.k) ? ok.filter((x) => x !== i.k) : [...ok, i.k])} /><Mini foto={i.foto} fundo={i.fundo} nome={i.nome} /><strong>{i.n}</strong><span><b>{i.nome}</b>{i.det && <small>{i.det}</small>}</span></label></li>)}</ul>;
}
const dias = (d: string) => Math.round((Date.parse(d) - Date.parse(diaDaqui(Date.now()))) / 864e5);
/** O que falta fazer com o pedido, dito como se fala. */
export function tarefa(p: Pedido, passo: string, valores: boolean) {
  const n = p.itens.reduce((s, i) => s + i.quantidade - (i.faltou ?? 0), 0); const itens = `${n} ${n === 1 ? 'item' : 'itens'}`; const fase = (f: string) => p.envios?.some((e) => e.fase === f); const x = p.chega ? dias(p.chega) : null;
  if (passo === 'pagar') return valores ? `Falta pagar ${dinheiro(p.total)}` : 'Falta pagar'; if (passo === 'separar') return `Pegue ${itens} na prateleira`; if (passo === 'embalar') return `Ponha ${itens} na caixa`; if (passo === 'enviar') return p.endereco ? `Mande para ${p.endereco.cidade}` : 'Avise que está pronto'; if (passo !== 'caminho') return '';
  const pr = p.envios?.find((e) => e.fase === 'problema'); if (pr) return pr.erro || 'A transportadora avisou de um problema'; if (!p.entrega.endereco) return 'Esperando a pessoa buscar'; if (fase('retirar')) return 'Parado na agência, esperando a pessoa'; return x === null ? 'A caminho' : x < 0 ? `${-x} ${x === -1 ? 'dia' : 'dias'} além do prometido` : x === 0 ? 'Chega hoje' : x === 1 ? 'Chega amanhã' : `Chega em ${x} dias`;
}
/** Fora do botão principal, o WhatsApp fica no alto. Quando ele já é o passo da vez, não repete. */
export const avisoNoAlto = (p: Pedido, passo: string) => passo !== 'pagar' && !(passo === 'caminho' && (p.envios?.some((e) => ['problema', 'retirar'].includes(e.fase)) || atrasado(p, diaDaqui(Date.now()))));

/** Comprar, imprimir, entregar: os três passos de mandar um pedido, na ordem. */
function Mandar({ p, anda, indo }: { p: Pedido; anda: (a: string, d?: object) => void; indo: boolean }) {
  const { tentar } = usePainel(); const { faz } = usePode(); const pede = pedeEtiqueta(p); const levar = p.entrega.endereco; const tem = pronta(p); const [o, setO] = useState<Etiquetas | null>(null); const [erro, setErro] = useState(''); const [vez, setVez] = useState(0); const [qual, setQual] = useState<string | null>(null); const [cpf, setCpf] = useState(''); const [nota, setNota] = useState<string | null>(null); const [fora, setFora] = useState(false); const [rastreio, setRastreio] = useState(p.rastreio); const [compra, setCompra] = useState(false); const [impresso, setImpresso] = useState(() => jaImprimiu(p.numero));
  useEffect(() => { if (!pede) return; let vivo = true; setErro(''); api<Etiquetas>('GET', `/painel/pedidos/${p.numero}/etiqueta`).then((x) => vivo && setO(x), (e) => vivo && setErro(e.message)); return () => { vivo = false; }; }, [p.numero, pede, vez]);
  const x = o?.opcoes.find((y) => y.id === qual) ?? o?.opcoes[0]; const sobra = x ? p.frete - x.preco : 0; const presa = p.envios?.find((e) => ['carrinho', 'paga'].includes(e.estado));
  const comprar = async (e: FormEvent) => { e.preventDefault(); if (!x) return; setCompra(true); if (!(await tentar(() => api('POST', `/painel/pedidos/${p.numero}/etiqueta`, { servico: x.id, visto: x.preco, nota: nota ?? '', documento: cpf }), 'Etiqueta comprada'))) setVez((n) => n + 1); setCompra(false); };
  const print = <button type="button" className={`bt ${impresso ? '' : 'forte'}`} onClick={() => { imprimir([p.numero], tentar); anotaImpresso([p.numero]); setImpresso(true); }}><Ic n="imprimir" t={17} />{impresso ? 'Imprimir de novo' : 'Imprimir'}</button>; const sai = (nome: string) => <button type="button" className={`bt ${impresso || fora ? 'forte' : ''}`} disabled={indo} onClick={() => anda('enviado', levar ? { rastreio } : {})}>{nome}</button>;
  const link = <label>{fora ? 'Código de rastreio, se tiver' : 'Link da entrega, se tiver'}<input value={rastreio} maxLength={200} onChange={(y) => setRastreio(y.target.value)} placeholder={fora ? 'O cliente acompanha por ele' : 'Uber, 99, Loggi'} /></label>;
  if (fora) return <ol className="ro"><Etapa n={1} nome="Poste do seu jeito e avise" onde="aqui">{link}<div className="ro-bt">{sai('Já postei')}<button type="button" className="bt" onClick={() => setFora(false)}>Voltar para a etiqueta</button></div></Etapa></ol>;
  const envio = p.envios?.find((e) => e.estado === 'pronta'); const d = pede || tem ? 1 : 0; const ja = !pede;
  return <div className="mandar"><ol className="ro">
    {pede && <Etapa n={1} nome="Escolha quem leva" onde="aqui">{presa?.erro && <p className="quente">{presa.erro}</p>}{erro ? <><p className="quente">{erro}</p><div className="ro-bt"><button type="button" className="bt" onClick={() => setVez(vez + 1)}>Tentar de novo</button><button type="button" className="bt" onClick={() => setFora(true)}>Vou postar por fora</button></div></> : !o ? <p role="status">Vendo os preços</p> : <form onSubmit={comprar}>
      {!x && <p className="quente">Nenhuma transportadora atende este CEP com este peso e tamanho.</p>}<div className="ro-op">{o.opcoes.map((y) => <label key={y.id} className={y === x ? 'on' : ''}><input type="radio" name={`et-${p.numero}`} checked={y === x} onChange={() => setQual(y.id)} /><span><b>{semDemo(y.nome)}</b><small>{[y.dias && `${y.dias} ${y.dias === 1 ? 'dia útil' : 'dias úteis'}`, y.pacotes > 1 && `${y.pacotes} pacotes`, y.escolhida && 'escolha do cliente'].filter(Boolean).join(', ')}</small></span>{faz('valores') && <b>{dinheiro(y.preco)}</b>}</label>)}</div>
      {x && faz('valores') && <p>{p.frete ? <>O cliente pagou {dinheiro(p.frete)} de frete. {sobra >= 0 ? `Sobram ${dinheiro(sobra)}.` : <b>Você completa {dinheiro(-sobra)}.</b>}</> : 'O frete foi grátis para o cliente. Quem paga é a loja.'}</p>}
      {x && !p.documento && <label>CPF do cliente<input required inputMode="numeric" maxLength={20} value={cpf} placeholder="A transportadora pede" onChange={(e) => setCpf(e.target.value)} /></label>}{nota !== null && <label>Chave da nota fiscal<input inputMode="numeric" maxLength={60} value={nota} placeholder="Os 44 números" onChange={(e) => setNota(e.target.value)} /></label>}
      <div className="ro-bt">{x && <button className="bt forte" disabled={compra}>{compra ? 'Comprando' : `Comprar etiqueta${faz('valores') ? `, ${dinheiro(x.preco)}` : ''}`}</button>}<button type="button" className="bt" onClick={() => setFora(true)}>Vou postar por fora</button>{x && nota === null && !p.notas.some((n) => n.estado === 'autorizada') && <button type="button" className="liga" onClick={() => setNota('')}>Tenho nota de outro sistema</button>}</div></form>}</Etapa>}
    {tem && <Etapa n={1} nome="Etiqueta comprada" onde="foi"><p>{semDemo(envio?.nome ?? '')}{faz('valores') && `, ${dinheiro(p.envios!.reduce((s, e) => s + e.preco, 0))}`} <button type="button" className="liga" disabled={indo || compra} onClick={async () => { setCompra(true); await tentar(() => api('DELETE', `/painel/pedidos/${p.numero}/etiqueta`), 'Etiqueta cancelada'); setCompra(false); }}>Cancelar</button></p></Etapa>}
    <Etapa n={d + 1} nome={levar ? 'Imprima e cole na caixa' : 'Imprima e cole na sacola'} onde={!ja ? 'depois' : impresso ? 'foi' : 'aqui'}>{ja && <div className="ro-bt">{print}</div>}</Etapa>
    <Etapa n={d + 2} nome={!levar ? 'Avise que está pronto' : pede || tem ? 'Leve para postar' : 'Entregue para quem vai levar'} onde={ja && impresso ? 'aqui' : 'depois'}>{ja && <>{levar && !tem && link}<div className="ro-bt">{sai(!levar ? 'Avisar o cliente' : tem ? 'Já postei' : 'Saiu para entrega')}</div></>}</Etapa></ol><Folha p={p} /></div>;
}

/** O que fazer com este pedido agora. É a mesma peça na fila e no pedido aberto. */
export function Passo({ p, feito }: { p: Pedido; feito?: () => void }) {
  const { loja, tentar } = usePainel(); const { mexe, faz } = usePode(); const passo = passoDe(p, loja.regras.preparo); const [indo, setIndo] = useState(false); const [faltou, setFaltou] = useState(false); const levar = p.entrega.endereco; const nome = p.nome.split(' ')[0];
  const DISSE: Record<string, string> = { separado: 'Separado', embalado: 'Embalado', enviado: levar ? 'Saiu. O cliente foi avisado' : 'O cliente foi avisado', entregue: 'Entregue', pago: 'Pagamento confirmado' };
  const anda = async (acao: string, d: object = {}) => { if (indo) return; setIndo(true); const r = await tentar(() => api('POST', `/painel/pedidos/${p.numero}/${acao}`, d), DISSE[acao]); setIndo(false); if (r) feito?.(); };
  if (faltou) return <Faltou p={p} fechar={() => setFaltou(false)} />;
  if (passo === 'pagar') return p.pix ? <div className="fazer-b"><p>O Pix de <b>{dinheiro(p.total)}</b> caiu na sua conta? Confira no app do banco, não só no comprovante.</p>{faz('receber') && <div className="ro-bt"><button type="button" className="bt forte" disabled={indo} onClick={() => anda('pago')}>Caiu, confirmar</button></div>}</div> : <div className="fazer-b"><p>{emAnalise(p) ? 'O banco está conferindo o cartão e pode levar até 2 dias úteis. Se aprovar, o pedido anda sozinho.' : p.cobranca?.recado || 'Quando o pagamento entrar, o pedido anda sozinho.'}</p>{!emAnalise(p) && <div className="ro-bt"><Avisar p={p} forte nome={p.avisado ? 'Cobrar de novo no WhatsApp' : 'Cobrar no WhatsApp'} /></div>}</div>;
  if (passo === 'separar' || passo === 'embalar') { const s = passo === 'separar'; return <div className="fazer-b"><Pegar itens={p.itens.filter((i) => i.quantidade > (i.faltou ?? 0)).map((i, k) => ({ k: i.id ?? k, nome: i.nome, foto: i.foto, fundo: i.fundo, n: i.quantidade - (i.faltou ?? 0), det: i.opcao }))} /><div className="ro-bt">{mexe('preparo') && <button type="button" className="bt forte" disabled={indo} onClick={() => anda(s ? 'separado' : 'embalado')}>{s ? 'Já separei' : 'Fechei a caixa'}</button>}{mexe('pedidos', 'preparo') && p.itens.some((i) => i.quantidade > (i.faltou ?? 0)) && <button type="button" className="bt" onClick={() => setFaltou(true)}>Faltou produto</button>}</div></div>; }
  if (passo === 'enviar') return mexe('envio') ? <Mandar p={p} anda={anda} indo={indo} /> : null;
  if (passo === 'caminho') { const ruim = p.envios?.some((e) => e.fase === 'problema'); const espera = p.envios?.some((e) => e.fase === 'retirar'); const tarde = atrasado(p, diaDaqui(Date.now()));
    return <div className="fazer-b">{!ruim && (espera ? <p>O pacote está na agência. Avise {nome} para ir buscar, senão ele volta para a loja.</p> : tarde && <p>Passou do dia prometido. Fale com {nome} antes que venha reclamar.</p>)}{p.avisado && <p>Falaram com {nome} {fazDias(p.avisado.quando)}{p.avisado.por && `, ${p.avisado.por}`}.</p>}
      {!ruim && <div className="ro-bt">{(espera || tarde) && <Avisar p={p} forte={!p.avisado} nome={p.avisado ? 'Avisar de novo' : `Avisar ${nome}`} />}{mexe('envio') && <button type="button" className={`bt ${(espera || tarde) && !p.avisado ? '' : 'forte'}`} disabled={indo} onClick={() => anda('entregue', { recebeu: true })}>{p.pago ? 'Foi entregue' : faz('valores') ? `Foi entregue e recebi ${dinheiro(p.total)}` : 'Foi entregue e recebi'}</button>}{levar && mexe('envio', 'trocas') && <Problema p={p} anda={anda} indo={indo} />}</div>}{ruim && mexe('envio', 'trocas') && <Problema p={p} anda={anda} indo={indo} />}</div>; }
  return null;
}
