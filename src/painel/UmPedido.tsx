import { useEffect, useState, type FormEvent } from 'react';
import { atrasado, passoDe } from '../../compartilhado/preparo.mjs';
import { diaDaqui, diaEscrito } from '../../compartilhado/prazo.mjs';
import type { Pedido } from '../modelo';
import { Quantos } from '../loja/Quantos';
import { api, dinheiro, ir, para, zap } from '../util';
import { CaminhoDoPedido } from './Despacho';
import { Dinheiro } from './Dinheiro';
import { LucroDoPedido } from './Lucro';
import { Nota } from './Nota';
import { Cupom } from './Cupom';
import { Avisar, avisoNoAlto, Passo, tarefa } from './Passo';
import { ResolverDevolucao } from './Resolver';
import { AbrirTroca, ESTADO, MOTIVO } from './Trocas';
import { Chave, Escolher, Ic, Mini, NaoAbriu, pagoOuCombinado, quando, Titulo, useBusca, usePainel, usePode } from './comum';

export const PAGAR = { pix: 'Pix', cartao: 'Cartão', whatsapp: 'Direto com você', entrega: 'Paga ao receber', credito: 'Crédito na loja', troca: 'Saiu de uma troca' };
export const PASSO: Record<string, string> = { novo: 'Pedido feito', pago: 'Pagamento confirmado', 'nao-pago': 'Pagamento desmarcado', separado: 'Separado', embalado: 'Embalado', desfazer: 'Voltou um passo', enviado: 'Saiu', entregue: 'Entregue', voltar: 'Voltou um passo', cancelado: 'Cancelado', reaberto: 'Reaberto', devolvido: 'Dinheiro devolvido', chegando: 'Saiu para a casa do cliente', avisado: 'Falaram com o cliente', prazo: 'Dia da entrega mudou', contestado: 'O cliente contestou no banco', 'pago-tarde': 'Pagou depois do prazo e sem estoque: o dinheiro volta', 'pago-dobrado': 'Pagou duas vezes: a segunda volta', nota: 'Nota fiscal emitida', 'nota-volta': 'Nota da devolução emitida', faltou: 'Faltou produto', outro: 'Produto trocado por outro', esperando: 'Esperando produto chegar', endereco: 'Endereço corrigido', problema: 'Problema na entrega', resolvido: 'Problema resolvido' };
export const PROBLEMAS = ['Ninguém em casa', 'Endereço não encontrado', 'Pacote perdido', 'Chegou danificado', 'Voltou para a loja'];

export function mensagem(p: Pedido, loja: string, n: string) {
  const oi = `Oi, ${p.nome.split(' ')[0]}! Aqui é da ${loja}.`; const link = `${window.location.origin}/pedido/${p.codigo}`;
  if (p.etapa === 'cancelado') return `${oi} O pedido ${n} foi cancelado.`;
  if (p.etapa === 'entregue') return `${oi} Deu tudo certo com o pedido ${n}?`;
  if (p.etapa === 'enviado' && p.envios?.some((e) => e.fase === 'problema')) return `${oi} A entrega do pedido ${n} teve um problema e já estou resolvendo. Pode me confirmar o endereço?`;
  if (p.etapa === 'enviado' && p.envios?.some((e) => e.fase === 'retirar')) return `${oi} O pedido ${n} está esperando você na agência${p.endereco ? ` dos Correios em ${p.endereco.cidade}` : ''}. Leve um documento com foto.${p.rastreio ? ` Rastreio: ${p.rastreio}.` : ''}`;
  if (atrasado(p, diaDaqui(Date.now()))) return `${oi} O pedido ${n} está demorando mais do que eu prometi, desculpa por isso. Já estou vendo o que houve e te falo assim que tiver novidade. Acompanhe: ${link}`;
  if (p.etapa === 'enviado') return `${oi} O pedido ${n} ${p.entrega.endereco ? 'saiu para entrega' : 'está pronto para você buscar'}.${p.rastreio ? ` Rastreio: ${p.rastreio}.` : ''} Acompanhe: ${link}`;
  if (!pagoOuCombinado(p)) return `${oi} Seu pedido ${n} está guardado, falta só o pagamento de ${dinheiro(p.total)}. Dá para pagar aqui: ${link}`;
  return `${oi} Seu pedido ${n} está confirmado e já vamos preparar. Acompanhe: ${link}`;
}
/** O caminho do pedido desenhado: o que já foi, onde está e o que falta. */
function Andamento({ p }: { p: Pedido }) {
  const { loja } = usePainel(); const pre = loja.regras.preparo; const s = passoDe(p, pre); if (s === 'cancelado') return null;
  const l: [string, string][] = [['pagar', 'Pago'], ...(pre === 'direto' ? [] : [['separar', 'Separado'] as [string, string]]), ...(pre === 'completo' ? [['embalar', 'Embalado'] as [string, string]] : []), ['enviar', p.entrega.endereco ? 'Saiu' : 'Pronto'], ['caminho', 'Entregue']]; const AGORA: Record<string, string> = { pagar: 'Falta pagar', separar: 'Separar', embalar: 'Embalar', enviar: p.entrega.endereco ? 'Enviar' : 'Avisar', caminho: p.entrega.endereco ? 'A caminho' : 'Vem buscar' }; const i = s === 'entregue' ? l.length : l.findIndex(([k]) => k === s);
  const PASSOS: Record<string, string[]> = { pagar: ['pago', 'novo'], separar: ['separado'], embalar: ['embalado'], enviar: ['enviado'], caminho: ['entregue'] }; const dia = (k: string) => { for (const z of PASSOS[k]) { const x = p.passos?.filter((y) => y.passo === z).at(-1); if (x) return quando(x.quando); } return ''; };
  return <ol className="cartao anda" aria-label="Andamento">{l.map(([k, n], x) => { const nome = x === i ? AGORA[k] : k === 'pagar' && !p.pago && x < i ? 'Combinado' : n; return <li key={k} className={x < i ? 'foi' : x === i ? `aqui ${atrasado(p, diaDaqui(Date.now())) ? 'tarde' : ''}` : ''} aria-current={x === i ? 'step' : undefined}><i>{x < i ? <Ic n="certo" t={14} /> : x + 1}</i><span>{nome}<small>{x < i ? dia(k) : ''}</small></span></li>; })}</ol>;
}

const COMO = [['devolver', 'Devolver o dinheiro', 'O resto do pedido segue'], ['credito', 'Dar crédito na loja', 'Sai um código para ele usar'], ['outro', 'Mandar outro no lugar', 'Pelo mesmo preço'], ['esperar', 'Esperar chegar', 'O pedido fica guardado']] as const;
/** Foi separar e o produto não estava lá. */
export function Faltou({ p, fechar }: { p: Pedido; fechar: () => void }) {
  const { tentar, produtos, loja } = usePainel(); const { faz } = usePode(); const itens = p.itens.filter((i) => i.quantidade > (i.faltou ?? 0)); const [item, setItem] = useState(itens.length === 1 ? itens[0].id! : null); const i = itens.find((x) => x.id === item); const [n, setN] = useState(1); const [como, setComo] = useState<(typeof COMO)[number][0] | null>(null); const [ate, setAte] = useState(''); const [outro, setOutro] = useState<number | null>(null); const [zerar, setZerar] = useState(true); const [indo, setIndo] = useState(false); const [recado, setRecado] = useState('');
  const porFora = p.pago && p.pagamento === 'whatsapp' && como === 'devolver'; const valor = i && p.subtotal ? Math.round((i.preco * n * (p.subtotal - p.desconto)) / p.subtotal) : 0;
  const mandar = async (e: FormEvent) => { e.preventDefault(); setIndo(true); const r = await tentar(() => api<{ recado: string }>('POST', `/painel/pedidos/${p.numero}/faltou`, { item, quantidade: n, como, ate, variante: outro, zerar, porFora }), 'Resolvido'); setIndo(false); if (r) setRecado(r.recado); };
  if (recado) return <div className="um-proximo fa"><b>Agora avise o cliente</b><blockquote>{recado}</blockquote><div className="um-acoes">{p.telefone && <a className="bt forte" href={zap(p.telefone, `Oi, ${p.nome.split(' ')[0]}! Aqui é da ${loja.nome}, sobre o pedido ${loja.regras.prefixo}${p.numero}. ${recado}`)} target="_blank" rel="noreferrer" onClick={fechar}><Ic n="zap" t={17} />Avisar no WhatsApp</a>}<button type="button" className="bt" onClick={fechar}>Fechar</button></div></div>;
  const opcoes = produtos.filter((x) => x.situacao === 'ativo').flatMap((x) => x.variantes.filter((v) => v.id !== i?.variante && (v.estoque === null || v.estoque >= n)).map((v) => [v.id, `${x.nome}${v.valores.length ? `, ${v.valores.join(', ')}` : ''}`] as const));
  return <form className="um-proximo fa" onSubmit={mandar}><b>O que faltou</b><ul className="fa-itens">{itens.map((x) => <li key={x.id}><label className={`fa-um ${x.id === item ? 'on' : ''}`}><input type="radio" name="fa" checked={x.id === item} onChange={() => { setItem(x.id!); setN(1); }} /><Mini foto={x.foto} fundo={x.fundo} nome={x.nome} /><span><b>{x.nome}</b>{x.opcao && <small>{x.opcao}</small>}</span></label>{x.id === item && x.quantidade - (x.faltou ?? 0) > 1 && <Quantos q={n} max={x.quantidade - (x.faltou ?? 0)} muda={(q) => setN(Math.max(1, q))} nome={x.nome} />}</li>)}</ul>
    {i && <><b>O que você combina com {p.nome.split(' ')[0]}</b><div className="fa-como">{COMO.filter(([k]) => faz('devolver') || !['devolver', 'credito'].includes(k)).map(([k, nome, d]) => <button key={k} type="button" aria-pressed={como === k} onClick={() => setComo(k)}><b>{!p.pago && k === 'devolver' ? 'Tirar do pedido' : nome}</b><small>{!p.pago && k === 'devolver' ? 'Ele paga menos' : ['devolver', 'credito'].includes(k) && valor > 0 ? `${dinheiro(valor)}. ${d}` : d}</small></button>)}</div>
      {como === 'outro' && <div className="rotulo">Mandar no lugar<span><Escolher nome="Escolher o produto" valor={outro} opcoes={opcoes} muda={setOutro} /></span></div>}
      {como === 'esperar' && <label>Chega até que dia<input type="date" required min={diaDaqui(Date.now())} value={ate} onChange={(e) => setAte(e.target.value)} /></label>}
      {porFora && <p className="um-aviso"><span>Este pedido foi pago direto para você. Devolva {dinheiro(valor)} e depois confirme.</span></p>}
      <Chave liga={zerar} muda={setZerar}>Acabou de vez: zerar no estoque e tirar da loja</Chave></>}
    <div className="um-acoes"><button className="bt forte" disabled={indo || !i || !como || (como === 'outro' && !outro)}>{porFora ? 'Já devolvi, confirmar' : 'Confirmar'}</button><button type="button" className="bt" onClick={fechar}>Voltar</button></div></form>;
}
/** O pacote travou no caminho: diz o motivo, e a tela mostra as saídas. */
export function Problema({ p, anda, indo }: { p: Pedido; anda: (a: string, d?: object) => void; indo: boolean }) {
  const { loja, tentar } = usePainel(); const e = p.envios?.find((x) => x.fase === 'problema'); const [abre, setAbre] = useState(false); const [m, setM] = useState(''); const marca = (motivo: string | null) => tentar(() => api('POST', `/painel/pedidos/${p.numero}/problema`, { motivo }), motivo ? 'O pedido subiu para o topo da fila' : 'Resolvido').then(() => setAbre(false));
  if (e) return <div className="um-proximo pr"><div className="um-acoes">{p.telefone && <a className="bt forte" href={zap(p.telefone, mensagem(p, loja.nome, `${loja.regras.prefixo}${p.numero}`))} target="_blank" rel="noreferrer"><Ic n="zap" t={17} />Falar com o cliente</a>}<button type="button" className="bt" disabled={indo} onClick={() => anda('voltar')}>Mandar de novo</button><button type="button" className="bt" onClick={() => marca(null)}>Já resolvi</button></div></div>;
  if (!abre) return <button type="button" className="bt" onClick={() => setAbre(true)}>Deu problema na entrega</button>;
  return <form className="um-proximo pr" onSubmit={(x) => { x.preventDefault(); if (m.trim()) marca(m.trim()); }}><b>O que aconteceu</b><div className="abas solta">{PROBLEMAS.map((x) => <button key={x} type="button" aria-pressed={m === x} onClick={() => setM(x)}>{x}</button>)}</div><label>Ou escreva<input value={m} maxLength={200} onChange={(x) => setM(x.target.value)} /></label><div className="um-acoes"><button className="bt forte" disabled={!m.trim()}>Marcar o problema</button><button type="button" className="bt" onClick={() => setAbre(false)}>Voltar</button></div></form>;
}

/** O mesmo pedido no ZapFlow. Cancelar mexe com o dinheiro do cliente, então isso só a loja faz. */
function NoZap({ p }: { p: Pedido }) {
  const [z, setZ] = useState<{ conversa: string; cancelou: boolean } | null>(null); useEffect(() => { let vivo = true; api<typeof z>('GET', `/painel/pedidos/${p.numero}/zap`).then((x) => vivo && setZ(x), () => undefined); return () => { vivo = false; }; }, [p]);
  return z && <div className="um-zap"><img src="/conexoes/zapflow.svg" alt="" width={26} height={26} /><span>{z.cancelou ? 'A equipe cancelou este pedido no ZapFlow. Se for isso mesmo, cancele aqui também.' : 'Este pedido também está no ZapFlow'}</span><a className="bt" href={z.conversa} target="_blank" rel="noreferrer">Abrir a conversa<Ic n="fora" t={15} /></a></div>;
}
function Um({ p, volta }: { p: Pedido; volta: string }) {
  const { loja, comZap, tentar } = usePainel(); const { mexe, faz } = usePode(); const pre = loja.regras.preparo; const passo = passoDe(p, pre); const hoje = diaDaqui(Date.now()); const tarde = atrasado(p, hoje); const n = `${loja.regras.prefixo}${p.numero}`; const [devolve, setDevolve] = useState<Parameters<typeof ResolverDevolucao>[0]['x'] | null>(null); const [indo, setIndo] = useState(false); const [nota, setNota] = useState(p.nota ?? ''); const [abre, setAbre] = useState<'' | 'troca' | 'devolver' | 'cancelar'>('');
  const podeTrocar = mexe('trocas') && p.pago && ['enviado', 'entregue'].includes(p.etapa) && p.trocas.filter((t) => !['recusada', 'desistiu'].includes(t.estado)).reduce((s, t) => s + t.itens.reduce((a, i) => a + i.quantidade, 0), 0) < p.itens.reduce((s, i) => s + i.quantidade, 0);
  const peloServico = Boolean(p.cobranca && ['pago', 'contestado'].includes(p.cobranca.estado)); const pedidas = p.devolucoes?.filter((x) => x.estado !== 'falhou').reduce((s, x) => s + x.valor, 0) ?? 0; const resta = p.cobranca?.estado === 'pago' ? Math.max(0, p.total - Math.max(p.devolvido, pedidas) - (p.emTroca ?? 0)) : 0; const trocando = p.trocas.some((t) => !['feita', 'recusada', 'desistiu'].includes(t.estado)); const trocou = trocando || p.trocas.some((t) => t.estado === 'feita');
  const [valor, setValor] = useState<number | null>(resta); useEffect(() => setValor(resta), [resta]); const fecha = () => setAbre('');
  const anda = async (acao: string, d: object = {}) => { if (indo) return; setIndo(true); await tentar(() => api('POST', `/painel/pedidos/${p.numero}/${acao}`, d)); setIndo(false); };
  const temEtiqueta = Boolean(p.envios?.some((x) => x.estado === 'pronta')); const e = p.endereco; const levar = p.entrega.endereco;
  const avisa = avisoNoAlto(p, passo) && <Avisar p={p} />; const oque = tarefa(p, passo, faz('valores'));
  const mais = [
    podeTrocar && ['Abrir troca', () => setAbre('troca')],
    faz('receber') && p.pago && !peloServico && !['credito', 'troca'].includes(p.pagamento) && p.etapa === 'novo' && ['Não foi pago', () => anda('nao-pago')],
    ((p.etapa === 'novo' && (p.separado || p.embalado) && !temEtiqueta && mexe('preparo')) || (['enviado', 'entregue'].includes(p.etapa) && !trocando && mexe('envio'))) && ['Voltar um passo', () => anda(p.etapa === 'novo' ? 'desfazer' : 'voltar')],
    faz('devolver') && resta > 0 && p.etapa !== 'cancelado' && !trocando && ['Devolver dinheiro', () => setAbre('devolver')],
    faz('cancelar') && p.etapa === 'cancelado' && !peloServico && ['Reabrir pedido', () => anda('reaberto')],
    faz('cancelar') && p.etapa !== 'cancelado' && !trocou && ['Cancelar pedido', () => setAbre('cancelar')],
  ].filter(Boolean) as [string, () => void][];
  const dias = (d: string) => Math.round((Date.parse(d) - Date.parse(hoje)) / 864e5); const ate = (d?: string | null) => { if (!d) return ''; const x = dias(d); return x < 0 ? `, ${-x} ${x === -1 ? 'dia' : 'dias'} de atraso` : x === 0 ? ' hoje' : x === 1 ? ' até amanhã' : ` até ${diaEscrito(d).split(',')[0]}`; }; const travado = p.envios?.some((x) => x.fase === 'problema'); const sai = p.espera ?? p.sai;
  // O que está acontecendo com o pedido, em uma frase.
  const agora = passo === 'cancelado' ? 'Cancelado' : passo === 'entregue' ? 'Entregue' : passo === 'pagar' ? 'Esperando o pagamento' : passo === 'caminho' ? (travado ? 'Parado no caminho' : !levar ? 'Esperando a pessoa buscar' : p.envios?.some((x) => x.fase === 'retirar') ? 'Esperando na agência' : `A caminho${p.chega ? tarde ? ate(p.chega) : `, chega${ate(p.chega)}` : ''}`) : p.espera ? `Esperando produto${ate(p.espera)}` : `${passo === 'separar' ? 'Falta separar' : passo === 'embalar' ? 'Falta embalar' : levar ? 'Falta enviar' : 'Falta avisar que está pronto'}${tarde ? ate(sai) : sai && dias(sai) < 7 ? `, sai${ate(sai)}` : ''}`;
  return <article className="um pg"><Titulo volta={volta} lado={avisa}>Pedido {n}: {agora.charAt(0).toLowerCase() + agora.slice(1)}</Titulo><Andamento p={p} />
    <div className="obra"><section className="fazer cartao">{(oque || p.teste || p.espera || (p.vez ?? 0) > 1) && <header>{oque && <h2>{abre === 'troca' ? 'Abrir uma troca' : abre === 'devolver' ? 'Devolver dinheiro' : abre === 'cancelar' ? 'Cancelar o pedido' : oque}</h2>}<span className="pg-selos">{p.teste && <span className="selo">Teste</span>}{p.espera && p.etapa === 'novo' && <span className="selo">Esperando produto até {diaEscrito(p.espera)}</span>}{(p.vez ?? 0) > 1 && <span className="selo bom">{p.vez}ª compra</span>}</span></header>}
      {p.observacao && <blockquote className="recado"><small>Recado do cliente</small>{p.observacao}</blockquote>}
      {abre === 'troca' && podeTrocar && <AbrirTroca p={p} pronto={fecha} />}
      {abre === 'devolver' && resta > 0 && !trocando && <form className="um-proximo um-devolver" onSubmit={async (x) => { x.preventDefault(); await anda('devolver', { valor }); fecha(); }}><label>Quanto devolver<Dinheiro valor={valor} muda={setValor} required /></label><button className="bt forte" disabled={indo || !valor || valor > resta}>{valor && valor <= resta ? `Devolver ${dinheiro(valor)}` : `Até ${dinheiro(resta)}`}</button><button type="button" className="bt" onClick={fecha}>Voltar</button></form>}
      {abre === 'cancelar' && p.etapa !== 'cancelado' && <div className="um-proximo"><p>Cancelar o pedido de {p.nome.split(' ')[0]}? O estoque volta para a loja.</p><button type="button" className="bt perigo" disabled={indo} onClick={() => { fecha(); anda('cancelado'); }}>{resta > 0 ? `Cancelar e devolver ${dinheiro(resta)}` : p.pago ? 'Cancelar. Eu devolvo o dinheiro' : 'Cancelar pedido'}</button><button type="button" className="bt" onClick={fecha}>Voltar</button></div>}
      {!abre && <Passo p={p} />}
      {p.devolucoes?.filter((x) => x.estado !== 'feita').map((x) => <p key={x.id} className="um-aviso" role="status">{x.estado === 'falhou' ? `A devolução de ${dinheiro(x.valor)} não passou. ${x.erro}` : `Devolvendo ${dinheiro(x.valor)}`}{x.estado === 'falhou' && faz('devolver') && <button type="button" className="liga" onClick={() => setDevolve({ ...x, erro: x.erro ?? '', nome: p.nome, telefone: p.telefone })}>Resolver</button>}</p>)}
      {devolve && <ResolverDevolucao x={devolve} fechar={() => setDevolve(null)} />}
      {e && ['enviado', 'entregue'].includes(p.etapa) && <CaminhoDoPedido p={p} />}
      {p.trocas.length > 0 && <section><h3>{p.trocas.length === 1 ? 'Troca' : 'Trocas'}</h3>{p.trocas.map((t) => <a key={t.id} className="um-troca" {...para(`/painel/trocas/${t.id}`)}><Ic n="voltar" /><span><b>{t.quer === 'troca' ? 'Troca' : 'Devolução'}</b><small>{MOTIVO[t.motivo]}</small></span><span className={`selo ${['pedida', 'chegou'].includes(t.estado) ? 'chama' : ''}`}>{ESTADO[t.estado]}</span></a>)}</section>}
      <div className="pg-mais"><section><h3>Histórico</h3><ol className="um-passos">{[...(p.passos ?? [])].reverse().map((x, i) => <li key={i}><span>{PASSO[x.passo] ?? x.passo}{x.por && `, ${x.por}`}</span><time>{quando(x.quando)}</time></li>)}</ol></section>
        <LucroDoPedido key={`${p.freteCusto}`} p={p} />
        <div>{mexe('notas') && <Nota p={p} />}{comZap && p.telefone && <NoZap p={p} />}<form className="um-nota" onSubmit={(x) => { x.preventDefault(); tentar(() => api('PUT', `/painel/pedidos/${p.numero}/nota`, { nota }), 'Anotado'); }}><h3>Anotação da equipe</h3><textarea rows={3} maxLength={1000} value={nota} aria-label="Anotação da equipe" onChange={(x) => setNota(x.target.value)} placeholder="O cliente não vê" />{nota !== (p.nota ?? '') && <button className="bt">Guardar</button>}</form></div></div>
      {mais.length > 0 && <footer className="ro-bt">{mais.map(([k, f]) => <button key={k} type="button" className="bt" disabled={indo} onClick={f}>{k}</button>)}</footer>}
    </section><Cupom p={p} /></div></article>;
}
/** O pedido na tela dele. `volta` é de onde a pessoa veio. */
export function PedidoAberto({ n, volta }: { n: number; volta: string }) {
  const { loja } = usePainel(); const { d, erro, denovo } = useBusca<Pedido>(`/painel/pedidos/${n}`); if (d) return <Um p={d} volta={volta} />;
  return <><Titulo volta={volta}>Pedido {loja.regras.prefixo}{n}</Titulo>{erro ? <NaoAbriu erro={erro} denovo={denovo} /> : <p role="status" className="quieto">Abrindo</p>}</>;
}
/** Abrir um pedido clicando em qualquer lugar da linha, menos no que já tem função. */
export const abrirNaLinha = (url: string) => (e: { target: EventTarget }) => { if (!(e.target as Element).closest('a, button, input, label, .caixa')) ir(url); };
