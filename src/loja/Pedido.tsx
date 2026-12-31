import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TopoDentro } from './Abas';
import { semJurosAte } from '../../compartilhado/conta.mjs';
import { diaDaqui, quando } from '../../compartilhado/prazo.mjs';
import type { ContaCliente, Jeito, Loja, Pedido } from '../modelo';
import { api, copiar, dinheiro, emAnalise, fotoDe, para, zap, semQuebrar } from '../util';
import { Cartao, CartaoDemo, cobrar, voltouNoCartao } from './Cartao';
import { FotoProduto } from './comum';
import { LinhasJunto } from './Junto';
import { medirCompra } from './Medir';
import { Contar } from './Opinioes';
import { useTom } from './tom';
import { sobrou, trocaViva, VerTroca } from './Trocar';

// Sem o mapa, o pedido continua de pé: ele nunca derruba a página.
const Mapa = lazy(() => semQuebrar(import('./Rastro')));
type Passo = { t: string; ok: boolean; q?: number | null; onde?: string; id?: number };
/** O pedido agora: o produto (ou o mapa, quando já saiu) de um lado; do outro, em que pé está e tudo que já aconteceu. */
function Agora({ p, loja, passos, chega, mudou }: { p: Pedido; loja: Loja; passos: Passo[]; chega: string; mudou: () => void }) {
  const i = p.itens.find((x) => x.foto); const f = i?.foto ? fotoDe(i.foto) : undefined; const tom = useTom(f && i?.fundo ? { ...f, fundo: i.fundo } : f); const [marca, setMarca] = useState<number | null>(null); const [tudo, setTudo] = useState(false);
  const feitos = passos.filter((x) => x.ok); const esconde = !tudo && feitos.length > 5 ? feitos.length - 3 : 0; const ultimo = feitos.at(-1); const mapa = p.rastro && (p.etapa === 'enviado' || /entregue/i.test(p.rastro.passos.at(-1)?.texto ?? '')) ? p.rastro : null; const temFoto = Boolean(mapa || f); // entregue sem a transportadora avisar: o mapa ainda diria "a caminho"
  return <section className={`pd-agora${temFoto ? '' : ' so'}`}>{temFoto && <div className={`pd-cena${mapa ? ' mapa' : ''}`} style={tom}>{mapa ? <Suspense fallback={null}><Mapa r={mapa} marcado={marca} /></Suspense> : <FotoProduto foto={f!} nome="" pressa />}</div>}
    <div className="pd-diz"><p className="pd-num">Pedido {loja.regras.prefixo}{p.numero}{p.trocaDe && `, troca do ${loja.regras.prefixo}${p.trocaDe}`}</p><h1 aria-live="polite">{fala(p)}</h1>{chega && <p className="pd-chega">{chega}</p>}
      {p.devolvido > 0 && !p.trocas.some((x) => x.devolvido) && <p>{p.devolvido >= p.total ? 'Seu dinheiro foi devolvido' : `Devolvemos ${dinheiro(p.devolvido)}`}. No cartão, aparece na fatura; no Pix, volta para a conta que pagou.</p>}
      {esconde > 0 && <button type="button" className="pd-mais" onClick={() => setTudo(true)}>Ver desde o começo</button>}<ol className="pd-passos">{passos.slice(esconde).map((x) => <li key={x.id ?? x.t} className={x === ultimo ? 'ok aqui' : x.ok ? 'ok' : ''} onPointerEnter={() => setMarca(x.id ?? null)} onPointerLeave={() => setMarca(null)}><b>{x.t}</b>{x.ok && (x.onde || x.q) ? <span>{[x.onde, x.q && diaHora(x.q)].filter(Boolean).join(', ')}</span> : null}</li>)}</ol>
      {p.demo && p.etapa === 'enviado' && <button type="button" className="pd-demo" onClick={async () => { await api('POST', `/painel/pedidos/${p.numero}/simular`, {}).catch(() => {}); mudou(); }}>Demonstração: andar mais uma cidade</button>}</div></section>;
}

const diaHora = (t: number) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '');
/** `chegou`: a pessoa acabou de comprar. */
function fala(p: Pedido, chegou = false) {
  if (p.etapa === 'cancelado') return 'Pedido cancelado'; if (trocaViva(p)) return trocaViva(p)!.quer === 'troca' ? 'Sua troca' : 'Sua devolução';
  if (p.etapa === 'entregue') return 'Pedido entregue';
  if (p.etapa === 'enviado' && p.rastro?.fase === 'chegando') return 'Chega hoje';
  if (p.etapa === 'enviado') return p.entrega.endereco ? 'Seu pedido saiu' : 'Pode vir buscar';
  if (emAnalise(p)) return 'Cartão em análise'; if (p.pix || p.jeitos?.length) return p.pagamento === 'pix' && !(p.jeitos && p.jeitos.length > 1) ? 'Falta só o Pix' : 'Falta só pagar';
  if (p.trocaDe) return 'Estamos separando o novo';
  if (chegou) return p.pago ? 'Pagamento confirmado' : 'Pedido feito';
  return p.pago || p.pagamento === 'entrega' ? 'Estamos separando' : 'Pedido feito';
}

const MEIO = { pix: 'Pix', cartao: 'Cartão' };
/** Pagar, mudar de ideia e tentar de novo: tudo aqui, sem perder o pedido. */
function Pagar({ p, mudou, regras }: { p: Pedido; regras: Loja['regras']; mudou: (p: Pedido) => void }) {
  const jeitos = p.jeitos ?? []; const [meio, setMeio] = useState<string>(() => (voltouNoCartao() ? 'cartao' : p.pagamento)); const j = jeitos.find((x) => x.meio === meio) ?? jeitos[0]; const [indo, setIndo] = useState(false); const [erro, setErro] = useState(() => { const r = sessionStorage.getItem('recado-pagar') ?? ''; sessionStorage.removeItem('recado-pagar'); return r; }); const [copiou, setCopiou] = useState(false); const tentou = useRef(Boolean(p.cobranca) || Boolean(erro) || voltouNoCartao()); const demo = j.conexao === 'demonstracao' && j.meio === 'cartao';
  const c = p.cobranca?.meio === j.meio ? p.cobranca : null; const aberta = c?.estado === 'aberto'; const conferindo = p.cobranca?.estado === 'abrindo';
  const pagar = async (q: Jeito, cartao?: object, recusa?: boolean) => { if (indo) return; setIndo(true); setErro(''); try { const n = await cobrar(p.codigo, q.meio, { cartao, recusa }); if (q.como === 'pagina' && n.cobranca?.url) { window.location.assign(n.cobranca.url); return; } mudou(n); } catch (e) { setErro((e as Error).message); if (cartao) api<Pedido>('GET', `/pedidos/${p.codigo}`).then(mudou, () => undefined); } setIndo(false); };
  // Veio da sacola já com o jeito escolhido: abre direto. Voltou de fora sem pagar: espera a pessoa decidir.
  useEffect(() => { if (tentou.current || demo || j.como === 'formulario' || j.meio !== p.pagamento) return; tentou.current = true; pagar(j); }); // eslint-disable-line react-hooks/exhaustive-deps
  if (conferindo) return <section className="pix"><p role="status">Conferindo com o banco. Não precisa pagar de novo.</p></section>;
  const recado = erro || (c?.estado === 'recusado' ? c.recado : '');
  return <section className="pix pagar">{jeitos.length > 1 && <div className="pg-jeitos" role="group" aria-label="Como pagar">{jeitos.map((x) => <button key={x.meio} type="button" aria-pressed={x === j} disabled={indo} onClick={() => { setMeio(x.meio); setErro(''); tentou.current = true; if (x.como === 'direto' && !(x.conexao === 'demonstracao' && x.meio === 'cartao') && !(p.cobranca?.meio === x.meio && p.cobranca.estado === 'aberto')) pagar(x); }}><b>{MEIO[x.meio]}</b><span>{dinheiro(x.total)}</span></button>)}</div>}
    {recado && <p className="erro" role="alert">{recado}</p>}
    {emAnalise(p) && j.meio === 'cartao' ? <p role="status">O banco está conferindo a compra e pode levar até 2 dias úteis. Não precisa pagar de novo: esta página muda sozinha.{jeitos.some((x) => x.meio === 'pix') && ' Se preferir não esperar, escolha Pix e a cobrança no cartão é cancelada.'}</p> : demo && !aberta ? <CartaoDemo total={j.total} parcelas={semJurosAte(j.total, regras)} indo={indo} pagar={(r) => pagar(j, undefined, r)} /> : j.como === 'formulario' ? <Cartao key={j.total} publica={j.publica!} tetos={j.tetos} regras={regras} total={j.total} indo={indo} pagar={(d) => pagar(j, d)} />
      : j.como === 'pagina' ? <button type="button" className="botao" disabled={indo} aria-busy={indo} onClick={() => pagar(j)}>{indo ? 'Abrindo' : `Pagar ${dinheiro(j.total)}`}</button>
        : aberta ? <>{c.copia && <>{p.qr && <img src={p.qr} alt="QR Code do Pix" width={260} height={260} />}<button type="button" className="botao" onClick={async () => { if (await copiar(c.copia!)) { setCopiou(true); setTimeout(() => setCopiou(false), 2500); } }}>{copiou ? 'Código copiado' : 'Copiar código Pix'}</button><code>{c.copia}</code><p>Pague no app do seu banco. Esta página muda sozinha quando o Pix cair{c.vence ? `. Vale até ${new Date(c.vence).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` : ''}.</p></>}
          {p.dono && c.conexao === 'demonstracao' && <div className="demo"><p>Demonstração: nada é cobrado.</p>{(['pago', 'recusado'] as const).filter((x) => x === 'pago' || j.meio === 'cartao').map((x) => <button key={x} type="button" onClick={async () => { await api('POST', `/painel/demonstracao/${p.codigo}`, { resultado: x }).catch(() => {}); mudou(await api<Pedido>('GET', `/pedidos/${p.codigo}`)); }}>{x === 'pago' ? 'Simular que paguei' : 'Simular recusa'}</button>)}</div>}</>
          : <button type="button" className="botao" disabled={indo} aria-busy={indo} onClick={() => pagar(j)}>{indo ? 'Gerando' : j.meio === 'pix' ? 'Gerar o Pix' : `Pagar ${dinheiro(j.total)}`}</button>}
  </section>;
}
/** O pagamento caiu: a loja comemora com o produto e a cor dele. */
function Festa({ p }: { p: Pedido }) { const i = p.itens.find((x) => x.foto); const f = i?.foto ? fotoDe(i.foto) : undefined; const tom = useTom(f); return f ? <div className="festa" style={tom} aria-hidden="true"><i /><i /><i /><FotoProduto foto={f} nome="" pressa /></div> : null; }

export function VerPedido({ loja, codigo, deNovo, temAinda, dela, selos, mudouConta }: { dela: boolean; selos: number; mudouConta: (c: ContaCliente | null) => void; temAinda: (p: Pedido) => boolean; loja: Loja; codigo: string; deNovo: (p: Pedido) => string[] }) {
  const [acabou, setAcabou] = useState<string[]>([]);
  const [p, setP] = useState<Pedido | null>(null); const [erro, setErro] = useState(''); const [copiou, setCopiou] = useState(false); const [vez, setVez] = useState(0); const [certeza, setCerteza] = useState(false); const [falhou, setFalhou] = useState(''); const [todos, setTodos] = useState(false); const [copiouR, setCopiouR] = useState(false);
  // Enquanto o pedido anda, a página se atualiza sozinha.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>; let vivo = true;
    const busca = () => api<Pedido>('GET', `/pedidos/${codigo}`).then((d) => { if (!vivo) return; setP(d); setErro(''); if (!['entregue', 'cancelado'].includes(d.etapa) || trocaViva(d)) t = setTimeout(busca, ['aberto', 'abrindo'].includes(d.cobranca?.estado ?? '') ? (document.hidden ? 12000 : 4000) : document.hidden ? 60000 : 15000); }, (e) => { if (!vivo) return; setErro(e.message); if (e.status !== 404) t = setTimeout(busca, 15000); });
    busca(); return () => { vivo = false; clearTimeout(t); };
  }, [codigo, vez]);
  // Acabou de comprar, ou de pagar aqui: primeiro a festa, e o pedido inteiro a um toque.
  const [festa, setFesta] = useState(() => sessionStorage.getItem('comprei') === codigo); const devia = useRef(false); const pronto = Boolean(p && p.etapa === 'novo' && !p.jeitos?.length && !p.trocas.length && !p.trocaDe && (p.pago || p.pagamento === 'entrega')); const chegou = festa && pronto;
  useEffect(() => { if (p?.jeitos?.length) devia.current = true; else if (devia.current && pronto) { devia.current = false; setFesta(true); } }, [p, pronto]); useEffect(() => { if (chegou) sessionStorage.removeItem('comprei'); }, [chegou]);
  useLayoutEffect(() => { if (chegou) window.scrollTo(0, 0); }, [chegou]); const falta = Boolean(p?.jeitos?.length); // ainda sem pagar continua "Novo"
  // Dentro da conta, abrir o pedido apaga o emblema dele. A festa não conta: ali a pessoa ainda não viu o pedido.
  const passo = p && `${p.etapa} ${p.pago} ${p.devolvido} ${p.rastro?.fase ?? ''} ${p.trocas.map((t) => t.estado).join()}`; const conta = useRef(mudouConta); conta.current = mudouConta;
  useEffect(() => { if (!dela || !passo) return; (chegou || falta ? api<{ conta: ContaCliente | null }>('GET', '/conta') : api<{ conta: ContaCliente | null }>('POST', '/conta/viu', { codigo })).then((r) => conta.current(r.conta), () => undefined); }, [dela, passo, chegou, falta, codigo]);
  useEffect(() => { if (p && loja.medir) medirCompra(p, loja.regras.prefixo); }, [p, loja]);
  if (!p) return <main className="so-aviso">{erro && <><h1>Não deu para abrir o pedido</h1><p>{erro}</p><a className="botao" {...para(dela ? '/conta/compras' : '/')}>{dela ? 'Ver suas compras' : 'Ir para a loja'}</a></>}</main>;
  const w = loja.contato.whatsapp; const resumo = p.itens.map((i) => `${i.quantidade}x ${i.nome}${i.opcao ? ` (${i.opcao})` : ''}`).join('\n');
  const texto = p.pix ? `Oi! Paguei o Pix do pedido ${loja.regras.prefixo}${p.numero}, de ${dinheiro(p.total)}. Segue o comprovante:` : `Oi! Fiz o pedido ${loja.regras.prefixo}${p.numero}:\n${resumo}\nTotal: ${dinheiro(p.total)}`;
  const meio = p.pagamento === 'pix' ? 'Pix confirmado' : p.pagamento === 'cartao' ? 'Cartão aprovado' : p.pagamento === 'credito' ? 'Pago com crédito' : p.pagamento === 'troca' ? 'Troca aprovada' : 'Pagamento'; const andou = p.rastro?.passos ?? []; const chegouLa = /entregue/i.test(andou.at(-1)?.texto ?? ''); const foi = ['enviado', 'entregue'].includes(p.etapa); const entregue = p.etapa === 'entregue';
  // Uma linha do tempo só: o pedido, o pagamento e cada cidade por onde o pacote passou.
  const paga: Passo = { t: meio, ok: p.pago, q: p.datas?.pago }; const naPorta = p.pagamento === 'entrega'; const passos: Passo[] = [{ t: 'Pedido feito', ok: true, q: p.criadoEm }, ...(naPorta ? [] : [paga]), ...(andou.length ? andou.map((x) => ({ t: x.texto, ok: true, q: x.quando, onde: x.cidade && `${x.cidade} ${x.uf}`, id: x.id })) : [{ t: p.entrega.endereco ? 'Saiu para entrega' : 'Pronto para buscar', ok: foi, q: p.datas?.enviado }]), ...(entregue && chegouLa ? [] : [{ t: 'Entregue', ok: entregue, q: p.datas?.entregue }])]; if (p.etapa === 'cancelado') passos.splice(0, passos.length, passos[0], ...(p.pago && !naPorta ? [paga] : []), { t: 'Cancelado', ok: true, q: p.datas?.cancelado });
  const chega = p.chega && ['novo', 'enviado'].includes(p.etapa) && p.chega >= diaDaqui(Date.now()) && !(p.etapa === 'enviado' && (!p.entrega.endereco || p.rastro?.fase === 'chegando')) ? quando(p.chega, p.entrega.endereco) : '';
  const sobra = !todos && p.itens.length > 4 ? p.itens.length - 3 : 0; const itens = <><ul className="linhas">{p.itens.slice(0, sobra ? 3 : undefined).map((i, n) => <li key={n}><span className="mini" style={i.fundo ? { background: i.fundo } : undefined}>{i.foto && <FotoProduto foto={fotoDe(i.foto)} nome="" />}</span><div><b>{i.nome}</b>{i.opcao && <span>{i.opcao}</span>}<span className="l-pe"><span>{i.quantidade} un.</span><b>{dinheiro(i.preco * i.quantidade)}</b></span></div></li>)}</ul>{sobra > 0 && <button type="button" className="pd-mais" onClick={() => setTodos(true)}>Mais {sobra} produtos</button>}</>;
  const contas = <div className="pe-conta"><p><span>{p.entrega.nome}{p.entrega.prazo && `, ${p.entrega.prazo}`}</span><span>{p.frete ? dinheiro(p.frete) : 'Grátis'}</span></p>{p.endereco && <p><span>{[p.endereco.rua, p.endereco.numero, p.endereco.complemento].filter(Boolean).join(', ')}. {[p.endereco.bairro, `${p.endereco.cidade} ${p.endereco.uf}`].filter(Boolean).join(', ')}</span></p>}<LinhasJunto l={p.juntos} />{p.desconto > p.junto && <p><span>Desconto{p.cupom && `, cupom ${p.cupom}`}</span><span>−{dinheiro(p.desconto - p.junto)}</span></p>}{p.credito > 0 && <p><span>{p.trocaDe ? 'Da troca' : 'Crédito usado'}</span><span>−{dinheiro(p.credito)}</span></p>}{p.clube && p.clube.poupou > 0 && <p><span>Economizou por ser do clube</span><span>{dinheiro(p.clube.poupou)}</span></p>}<p className="f-total"><span>Total</span><span>{dinheiro(p.total)}</span></p></div>;
  const cancela = p.podeCancelar && <div className="pe-fim">{certeza ? <><p>{p.pago ? `Cancelar o pedido e receber ${dinheiro(p.total)} de volta?` : 'Cancelar o pedido?'}</p><button type="button" onClick={async () => { setFalhou(''); try { setP(await api<Pedido>('POST', `/pedidos/${p.codigo}/cancelar`)); setCerteza(false); } catch (e) { setFalhou((e as Error).message); } }}>Cancelar mesmo</button><button type="button" onClick={() => setCerteza(false)}>Ficar com o pedido</button></> : <button type="button" onClick={() => setCerteza(true)}>Cancelar o pedido</button>}{falhou && <p className="erro" role="alert">{falhou}</p>}</div>;
  if (p.jeitos?.length && !trocaViva(p)) return <main className="fechar pagando"><TopoDentro dela={dela} selos={selos} /><h1 aria-live="polite">{fala(p)}</h1><div className="f-grade">
    <div className="f-campos"><Pagar p={p} regras={loja.regras} mudou={(n) => { setP(n); setVez((v) => v + 1); }} />{w && <a className="f-ajuda" href={zap(w, texto)} target="_blank" rel="noreferrer">Precisa de ajuda? Fale com a loja no WhatsApp</a>}</div>
    <aside><p className="f-num"><b>Pedido {loja.regras.prefixo}{p.numero}</b>{p.chega && p.chega >= diaDaqui(Date.now()) && <span>{quando(p.chega, p.entrega.endereco)}</span>}</p>{itens}{contas}{cancela}</aside></div></main>;
  if (chegou) return <main className="pedido chegou"><Festa p={p} /><h1 aria-live="polite">{fala(p, true)}</h1><p className="pe-num">Pedido {loja.regras.prefixo}{p.numero}, {p.pagamento === 'credito' ? 'pago com crédito' : dinheiro(p.total)}</p>{p.chega && p.chega >= diaDaqui(Date.now()) && <p className="pe-chega">{quando(p.chega, p.entrega.endereco)}</p>}
    <div className="pe-bts"><button type="button" className="botao" onClick={() => { setFesta(false); window.scrollTo(0, 0); }}>Acompanhar pedido</button><a className="botao claro" {...para('/')}>Continuar comprando</a></div></main>;
  const viva = trocaViva(p); const trocas = p.trocas.filter((x) => x.estado !== 'desistiu'); const verTroca = (x: (typeof trocas)[number]) => <VerTroca key={x.id} t={x} p={p} loja={loja} mudou={() => setVez((v) => v + 1)} />; const acabado = ['entregue', 'cancelado'].includes(p.etapa); const link = /^https?:\/\//.test(p.rastreio);
  return <main className="conta pd"><TopoDentro dela={dela} selos={selos} /><div className="pd-mesa"><div className="pd-lado">
    {viva ? <><h1 className="so-leitor">{fala(p)}</h1>{trocas.filter((x) => x === viva).map(verTroca)}</> : <Agora p={p} loja={loja} passos={passos} chega={chega} mudou={() => setVez((v) => v + 1)} />}
    {p.pix && <section className="pix">{p.qr && <img src={p.qr} alt="QR Code do Pix" width={260} height={260} />}<button type="button" className="botao" onClick={async () => { if (await copiar(p.pix!)) { setCopiou(true); setTimeout(() => setCopiou(false), 2500); } }}>{copiou ? 'Código copiado' : 'Copiar código Pix'}</button><code>{p.pix}</code><p>Abra o app do seu banco, escolha Pix e cole o código. A loja confere e confirma aqui nesta página.</p></section>}
    {trocas.filter((x) => x !== viva).map(verTroca)}</div>
    <aside className="pd-recibo">{itens}{contas}
      {p.rastreio && <p className="pd-rastreio"><span>Rastreio</span>{link ? <a href={p.rastreio} target="_blank" rel="noreferrer">Abrir no site da entrega</a> : <button type="button" onClick={async () => { if (await copiar(p.rastreio)) { setCopiouR(true); setTimeout(() => setCopiouR(false), 2500); } }}>{copiouR ? 'Copiado' : p.rastreio}</button>}</p>}
      {p.notas.length > 0 && <ul className="pe-notas">{p.notas.map((n) => <li key={n.id}><span>{n.tipo === 'venda' ? 'Nota fiscal' : 'Nota da devolução'} {n.numero}{n.teste && ', de demonstração'}</span><a href={`/api/pedidos/${p.codigo}/notas/${n.id}.pdf`} target="_blank" rel="noreferrer">Ver</a>{n.temXml && <a href={`/api/pedidos/${p.codigo}/notas/${n.id}.xml`} download>XML</a>}</li>)}</ul>}
      <div className="pd-faz">{acabado && !viva && temAinda(p) && <button type="button" className="botao" onClick={() => setAcabou(deNovo(p))}>Comprar de novo</button>}{acabou.length > 0 && <p role="status">{acabou.join(', ')} {acabou.length > 1 ? 'acabaram' : 'acabou'}.</p>}{p.podeTrocar && sobrou(p) && <a className="botao claro" {...para(`/pedido/${p.codigo}/trocar`)}>{viva ? 'Trocar outro item' : 'Trocar ou devolver'}</a>}{w && !acabado && <a className="botao claro" href={zap(w, texto)} target="_blank" rel="noreferrer">{p.pix ? 'Mandar o comprovante' : 'Falar com a loja no WhatsApp'}</a>}{cancela}</div></aside></div>{!viva && <Contar p={p} mudou={setP} />}</main>;
}
