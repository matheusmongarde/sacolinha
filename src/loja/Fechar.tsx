import { useEffect, useRef, useState, type FormEvent } from 'react';
import { contaDo, semJurosAte } from '../../compartilhado/conta.mjs';
import { CamposEndereco, linhaDe, SEM_ENDERECO } from './Endereco';
import { Cartao, CartaoDemo, cobrar, voltouNoCartao } from './Cartao';
import { NoClube } from './Clube';
import { Icone } from './comum';
import { juntoDa, LinhasJunto } from './Junto';
import { medir } from './Medir';
import { diaDe, Preco, useFrete } from './Frete';
import type { Oferta, Cupom, Endereco, Loja, Pedido, ContaCliente } from '../modelo';
import { api, comDia, dinheiro, Erro, guardado, guardar, ir, para, telefone, doc } from '../util';
import { Linhas, somar, type Linha } from './Sacola';


const abriuAqui = window.location.pathname === '/fechar';

export function Fechar({ loja, sacola, quantidade, atualizar, limpar, conta, socio, soube }: { soube: (email: string) => void; loja: Loja; socio: boolean; conta: ContaCliente | null; sacola: Linha[]; quantidade: (id: number, q: number) => void; atualizar: () => Promise<unknown>; limpar: () => void }) {
  const [quem, setQuem] = useState(() => ({ nome: '', telefone: '', email: '', documento: '', ...guardado('quem', {}), ...(conta ? { nome: conta.nome, telefone: telefone(conta.telefone), email: conta.email, documento: conta.documento } : {}) }));
  const [qual, setQual] = useState<number | null>(conta?.enderecos[0]?.id ?? null);
  const [end, setEnd] = useState<Endereco>(() => (conta?.enderecos.length ? SEM_ENDERECO : ({ ...SEM_ENDERECO, cep: guardado('cep', ''), ...guardado('endereco', {}) })));
  const emVezes = semJurosAte(somar(sacola), loja.regras); const [noCartao, setNoCartao] = useState(0);
  const pagar = ([['pix', 'Pix', loja.regras.descontoPix ? `${loja.regras.descontoPix}% de desconto` : 'Cai na hora'], ['cartao', 'Cartão', emVezes > 1 ? `Até ${emVezes}x sem juros` : 'Crédito'], ['entrega', 'Ao receber', loja.pagamento.entregaAte && sacola.reduce((n, i) => n + i.quantidade, 0) > loja.pagamento.entregaAte ? `Só até ${loja.pagamento.entregaAte} unidades` : 'Você paga na hora']] as const).filter(([k]) => loja.pagamento[k]);
  const [entregaId, setEntrega] = useState<string | null>(null); const [jeito, setJeito] = useState<string>(() => (voltouNoCartao() && loja.pagamento.cartao ? 'cartao' : pagar[0]?.[0] ?? ''));
  // Quem tem crédito já entra com o maior usado: é dinheiro da pessoa, e dá para tirar.
  const tinha = useRef(sacola[0]); if (sacola[0]) [tinha.current] = sacola;
  const [vale, setVale] = useState<{ codigo: string; saldo: number } | null>(() => [...(conta?.creditos ?? [])].sort((a, b) => b.saldo - a.saldo)[0] ?? null); const outros = (conta?.creditos ?? []).filter((c) => c.codigo !== vale?.codigo);
  const [obs, setObs] = useState(''); const [erro, setErro] = useState(''); const [indo, setIndo] = useState(false);
  // Um número por tentativa de compra: clicar de novo, ou a internet cair na volta, não faz dois pedidos.
  const repeticao = useRef(crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const sub = somar(sacola); const junto = juntoDa(sacola, loja); const paga = sub - junto.total; const onde = conta?.enderecos.find((e) => e.id === qual) ?? end; const cep = onde.cep.replace(/\D/g, ''); const [vez, setVez] = useState(0); const [certo, setCerto] = useState({ email: quem.email, documento: quem.documento });
  const { r: cotado, indo: cotando } = useFrete(cep, sacola.map((i) => ({ variante: i.v.id, quantidade: i.quantidade })), certo, vez);
  const opcoes: Oferta[] = cotado?.opcoes ?? loja.entregas.map((e) => ({ ...comDia(loja, e), cheio: e.preco, regra: '', cupomVale: true })); const barata = opcoes.filter((o) => o.endereco).reduce<Oferta | null>((m, o) => (!m || o.preco < m.preco ? o : m), null);
  // Escreveu o CEP, quer receber em casa: já vem marcada a entrega mais barata.
  const entrega = opcoes.find((e) => e.id === entregaId) ?? (cep.length === 8 ? barata : null) ?? opcoes[0]; useEffect(() => { if (cep.length === 8) guardar('cep', cep.replace(/^(\d{5})/, '$1-')); }, [cep]);
  const [cupom, setCupom] = useState<Cupom | null>(null); const [codigo, setCodigo] = useState(''); const [cupomRuim, setCupomRuim] = useState('');
  // O e-mail que já estava no aparelho pode ser de quem comprou antes: a sacola só vai para ele se a pessoa mexer no campo, ou entrar na conta.
  const deAntes = useRef(certo.email); useEffect(() => { if ((conta || certo.email !== deAntes.current) && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(certo.email.trim())) soube(certo.email.trim()); }, [certo.email, soube, conta]);
  const naCampanha = sacola.some((i) => i.p.campanha);
  // Veio do lembrete com cupom: já entra aplicado.
  useEffect(() => { const c = guardado('cupom', ''); if (!c || !sub) return; guardar('cupom', ''); api<Cupom>('POST', '/cupom', { codigo: c, subtotal: paga, campanha: naCampanha }).then(setCupom, () => undefined); }, [sub]); // eslint-disable-line react-hooks/exhaustive-deps
  const fazConta = (como: string) => contaDo({ subtotal: sub, junto: junto.total, entrega, cupom, pagamento: como, descontoPix: loja.regras.descontoPix, credito: vale?.saldo }) as { frete: number; desconto: number; pix: number; credito: number; total: number };
  const cobre = Boolean(vale) && fazConta('credito').total === 0; const pagamento = cobre ? 'credito' : jeito; const { frete: fr, desconto, pix, credito, total } = fazConta(pagamento);
  const usar = async () => { setCupomRuim(''); try { if (/^\s*VALE/.test(codigo)) setVale(await api<{ codigo: string; saldo: number }>('POST', '/credito', { codigo })); else setCupom(await api<Cupom>('POST', '/cupom', { codigo, subtotal: paga, campanha: naCampanha })); setCodigo(''); } catch (x) { setCupomRuim((x as Error).message); } };

  const olhou = useRef(false); useEffect(() => { if (sacola.length && !olhou.current) { olhou.current = true; medir('fechar', sacola.map((i) => ({ p: i.p, v: i.v, quantidade: i.quantidade }))); } }, [sacola]);
  // O cartão do Mercado Pago só pode rodar numa página aberta já neste endereço. Quem chegou por dentro da loja abre de novo, sem perder nada.
  // A loja pode ter ligado ou trocado o jeito de receber com esta aba aberta: aqui vale o de agora.
  const form = useRef<HTMLFormElement>(null); const fresca = useRef(false); useEffect(() => { if (!fresca.current) { fresca.current = true; atualizar(); } }, [atualizar]);
  const no = loja.pagamento.noCartao; const reabre = no?.como === 'formulario' && !abriuAqui; useEffect(() => { if (reabre) window.location.replace('/fechar'); }, [reabre]);
  const levaram = !sacola.length && Boolean(erro); useEffect(() => { if (levaram) window.scrollTo(0, 0); }, [levaram]);
  // Acabou enquanto a pessoa preenchia: diz o que houve e leva para o avise-me daquela opção.
  if (levaram) return <main className="so-aviso"><h1>Acabou agora</h1><p>{erro}</p>{tinha.current && <a className="botao" {...para(`/p/${tinha.current.p.slug}?opcao=${tinha.current.v.id}`)}>{loja.avisa ? 'Me avise quando chegar' : 'Ver o produto'}</a>}<a className="liga" {...para('/')}>Escolher outro produto</a></main>;
  if (reabre) return <main className="fechar" aria-busy="true" />;
  if (!sacola.length && !indo) return <main className="so-aviso"><h1>Sua sacola está vazia</h1><a className="botao" {...para('/')}>Escolher produtos</a></main>;

  // A nota fiscal exige o endereço de quem compra, mesmo de quem vem buscar.
  const naNota = loja.nota && !entrega.endereco;
  const final = pagamento === 'cartao' && noCartao > total ? noCartao : total;
  const demo = no?.conexao === 'demonstracao'; const cartaoAqui = pagamento === 'cartao' && (demo || no?.como === 'formulario');
  /** Faz o pedido e já cobra, sem sair daqui. O endereço do pedido só aparece quando tem resposta. */
  const comprar = async (como: { cartao?: object; recusa?: boolean } = {}) => {
    if (indo || !form.current!.reportValidity()) return; setIndo(true); setErro(''); let p: Pedido;
    try { p = await api<Pedido>('POST', '/pedidos', { repeticao: repeticao.current, ...quem, observacao: obs, entrega: entrega.id, endereco: entrega.endereco ? onde : null, enderecoNota: naNota ? onde : undefined, pagamento, cupom: cupom?.codigo, vale: credito ? vale!.codigo : undefined, itens: sacola.map((i) => ({ variante: i.v.id, quantidade: i.quantidade })), totalVisto: total }); }
    catch (x) { setErro((x as Error).message); if (x instanceof Erro && x.status === 409) { setCerto({ email: quem.email, documento: quem.documento }); setVez((n) => n + 1); await atualizar(); } setIndo(false); return; }
    guardar('quem', quem); if (entrega.endereco || naNota) guardar('endereco', { ...onde, id: undefined }); guardar('ultimo-pedido', p.codigo); sessionStorage.setItem('comprei', p.codigo); let recado = '';
    // Daqui em diante o pedido existe: se a cobrança falhar, a pessoa tenta de novo na página dele, sem comprar duas vezes.
    if (!['entrega', 'credito'].includes(pagamento)) try { const n = await cobrar(p.codigo, pagamento, como); if (n.cobranca?.url && !n.pago) { guardar('sacola', []); window.location.assign(n.cobranca.url); return; } } catch (x) { recado = (x as Error).message; }
    if (recado) sessionStorage.setItem('recado-pagar', recado); ir(`/pedido/${p.codigo}`, true); limpar();
  };
  const enviar = (e: FormEvent) => { e.preventDefault(); if (cartaoAqui) (document.getElementById('mp-form') as HTMLFormElement | null)?.requestSubmit(); else comprar(); };
  const faltaCep = entrega.endereco && cep.length !== 8; const texto = indo ? (pagamento === 'cartao' ? 'Conferindo com o banco' : pagamento === 'pix' ? 'Gerando o Pix' : 'Enviando') : faltaCep ? 'Escreva o CEP' : ['entrega', 'credito'].includes(pagamento) ? 'Fazer pedido' : pagamento === 'pix' ? `Pagar ${dinheiro(total)} no Pix` : `Pagar ${dinheiro(noCartao > total && pagamento === 'cartao' ? noCartao : total)}`;

  return <main className="fechar"><h1>Fechar pedido</h1><div className="f-grade">
    <div className="f-campos">
      <form id="f-dados" ref={form} onSubmit={enviar}>
      <section className="f-parte"><header><h2>Seus dados</h2>{loja.conta && !conta && <a {...para('/conta?volta=fechar')}>Já comprou aqui? Entre</a>}</header><div className="campos" onBlur={() => setCerto({ email: quem.email, documento: quem.documento })}>
        <label>Seu nome<input value={quem.nome} onChange={(e) => setQuem({ ...quem, nome: e.target.value })} required maxLength={90} autoComplete="name" /></label>
        <label>WhatsApp com DDD<input value={quem.telefone} onChange={(e) => setQuem({ ...quem, telefone: e.target.value })} onBlur={() => setQuem({ ...quem, telefone: telefone(quem.telefone.replace(/\D/g, '')) })} required type="tel" inputMode="tel" autoComplete="tel-national" placeholder="(11) 90000-0000" /></label>
        <label>E-mail<input value={quem.email} onChange={(e) => setQuem({ ...quem, email: e.target.value })} required type="email" autoComplete="email" maxLength={120} placeholder="voce@email.com" /></label>
        <label>CPF ou CNPJ<input value={quem.documento} onChange={(e) => setQuem({ ...quem, documento: e.target.value })} onBlur={() => setQuem({ ...quem, documento: doc(quem.documento) })} maxLength={20} required={loja.nota || pagamento !== 'entrega' || entrega.id.startsWith('frete-')} placeholder={!loja.nota && pagamento === 'entrega' && !entrega.id.startsWith('frete-') ? 'Se quiser na nota' : '000.000.000-00'} /></label>
      </div></section>
      <section className="f-parte"><header><h2>Entrega</h2>{qual === null && cep.length === 8 && end.cidade && <span>{end.cidade}, {end.uf}</span>}</header>{conta && conta.enderecos.length > 0 && <div className="cartoes f-ends" role="radiogroup" aria-label="Para onde vai">{conta.enderecos.map((e) => <label key={e.id}><input type="radio" name="end" checked={qual === e.id} onChange={() => setQual(e.id)} /><span><b>{linhaDe(e)}</b><small>{e.bairro}, {e.cidade} {e.uf}</small></span></label>)}<label><input type="radio" name="end" checked={qual === null} onChange={() => { setQual(null); setEnd(SEM_ENDERECO); }} /><span><b>Outro endereço</b></span></label></div>}
        {qual === null && (loja.cotar || loja.entregas.some((e) => e.endereco)) && <CamposEndereco end={end} muda={setEnd} parte="cep" exige={entrega.endereco} />}
        <div className={`cartoes f-opcoes ${cotando ? 'indo' : ''}`} aria-busy={cotando}>{opcoes.map((e) => <label key={e.id}><input type="radio" name="entrega" checked={e.id === entrega.id} onChange={() => setEntrega(e.id)} /><span><b>{e.nome}</b>{(diaDe(e) || (!e.endereco && loja.contato.endereco)) && <small>{[diaDe(e), !e.endereco && loja.contato.endereco].filter(Boolean).join('. ')}</small>}</span><Preco o={e} /></label>)}</div>
        {cotado?.falhou && <p className="f-onde">As transportadoras não responderam agora. Tente de novo daqui a pouco.</p>}{cep.length === 8 && cotado && !cotando && !cotado.falhou && !opcoes.some((o) => o.endereco) && <p className="f-onde">Ainda não entregamos neste CEP.</p>}{entrega.endereco && cotado?.quase && cotado.quase.falta > 0 && <p className="f-onde">Com mais {dinheiro(cotado.quase.falta)}, o frete sai grátis.</p>}{cotado?.primeira && <p className="f-onde">Preencha e-mail e CPF: na primeira compra, o frete é por nossa conta.</p>}{cotado?.demonstracao && <p className="f-onde">Demonstração: só você vê as entregas de transportadora.</p>}
        {entrega.endereco && qual === null && cep.length === 8 && <CamposEndereco end={end} muda={setEnd} parte="resto" />}
        {naNota && qual === null && <div className="f-nota"><b>Seu endereço, para a nota fiscal</b><CamposEndereco end={end} muda={(f) => { setEntrega(entrega.id); setEnd(f); }} /></div>}
        <details className="f-recado"><summary>Deixar um recado para a loja</summary><textarea value={obs} onChange={(e) => setObs(e.target.value)} rows={2} maxLength={500} aria-label="Recado para a loja" /></details>
      </section></form>
      <section className="f-parte"><header><h2>{credito && !cobre ? `Pagamento dos ${dinheiro(total)} que faltam` : 'Pagamento'}</h2><span><Icone n="cadeado" t={17} />Protegido</span></header>{cobre ? <p>Seu crédito paga tudo. Sobram {dinheiro(vale!.saldo - credito)} para a próxima.</p> : <>
        {pagar.length > 0 && <div className="f-jeitos" role="group" aria-label="Como quer pagar">{pagar.map(([k, nome, ajuda]) => <button key={k} type="button" aria-pressed={jeito === k} disabled={indo} onClick={() => setJeito(k)}><Icone n={k === 'entrega' ? 'nota' : k} t={24} /><b>{nome}</b><small>{ajuda}</small></button>)}</div>}
        {pagamento === 'pix' && <p className="f-como">O QR Code e o código para copiar aparecem aqui, e a loja confirma sozinha.</p>}{pagamento === 'entrega' && <p className="f-como">{entrega.endereco ? 'Você paga para quem entregar.' : 'Você paga quando vier buscar.'}</p>}{pagamento === 'cartao' && !cartaoAqui && <p className="f-como">O cartão é preenchido na página segura da Stripe, e você volta para cá.</p>}
        {cartaoAqui && (demo ? <CartaoDemo semBotao total={total} parcelas={semJurosAte(total, loja.regras)} indo={indo} pagar={(recusa) => comprar({ recusa })} /> : <Cartao semBotao antes={() => { guardar('quem', quem); if (qual === null) guardar('endereco', { ...end, id: undefined }); }} key={total} publica={no!.publica!} tetos={no!.tetos} dela={quem} regras={loja.regras} escolheu={setNoCartao} total={total} indo={indo} pagar={(cartao) => comprar({ cartao })} />)}</>}</section>
    </div>
    <aside><Linhas sacola={sacola} quantidade={quantidade} />
      <NoClube loja={loja} itens={sacola} socio={socio} frete={entrega.endereco && (loja.clube?.frete.vale === 'todas' || entrega.id === barata?.id) ? fr : 0} />
      {vale && <p className="f-cupom f-vale"><span>Crédito de {dinheiro(vale.saldo)}</span><button type="button" onClick={() => setVale(null)}>Tirar</button></p>}{!vale && outros.map((c) => <p key={c.codigo} className="f-cupom f-vale"><span>Você tem {dinheiro(c.saldo)} de crédito</span><button type="button" onClick={() => setVale(c)}>Usar</button></p>)}
      {cupom ? <p className="f-cupom"><span>Cupom {cupom.codigo}{cupom.quem === 'primeira' ? ', só na primeira compra' : cupom.uma ? ', uma vez por pessoa' : ''}</span><button type="button" onClick={() => setCupom(null)}>Tirar</button></p> : <div className="f-cupom"><input value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); usar(); } }} placeholder={vale ? 'Cupom de desconto' : 'Cupom ou crédito'} aria-label={vale ? 'Cupom de desconto' : 'Cupom ou crédito'} maxLength={24} /><button type="button" disabled={!codigo.trim()} onClick={usar}>Usar</button></div>}
      {cupomRuim && <p className="erro" role="alert">{cupomRuim}</p>}
      <p><span>Produtos</span><span>{dinheiro(sub)}</span></p><LinhasJunto l={junto.quais} /><p><span>Entrega</span><span>{fr ? dinheiro(fr) : 'Grátis'}</span></p>{desconto > 0 && <p><span>Desconto</span><span>−{dinheiro(desconto)}</span></p>}{pix > 0 && <p><span>Desconto no Pix</span><span>−{dinheiro(pix)}</span></p>}{credito > 0 && <p><span>Seu crédito</span><span>−{dinheiro(credito)}</span></p>}{final > total && <p><span>Juros do parcelamento</span><span>{dinheiro(final - total)}</span></p>}<p className="f-total"><span>{credito && !cobre ? 'Falta pagar' : 'Total'}</span><span key={final} className="num-muda">{dinheiro(final)}</span></p>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {pagar.length || cobre ? <button className="botao" form={cartaoAqui ? 'mp-form' : 'f-dados'} onClick={(e) => { if (cartaoAqui && !form.current!.reportValidity()) e.preventDefault(); }} disabled={indo || cotando || !loja.aberta || faltaCep} aria-busy={indo}>{texto}</button> : <p className="erro">A loja ainda não escolheu como receber. Fale com ela para comprar.</p>}
    </aside>
  </div></main>;
}
