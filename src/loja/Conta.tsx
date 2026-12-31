import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Abas, type AbaConta } from './Abas';
import type { ContaCliente, Endereco, Loja, Pedido, Produto } from '../modelo';
import { api, dinheiro, doc, emAnalise, fotoDe, guardado, ir, para, srcFoto, telefone } from '../util';
import { CamposEndereco, cepBonito, linhaDe, SEM_ENDERECO } from './Endereco';
import { FotoProduto } from './comum';
import { useTom } from './tom';
import { trocaViva } from './Trocar';

type Muda = (c: ContaCliente | null) => void; type DeNovo = (p: Pedido) => string[]; type Tem = (p: Pedido) => boolean;

export function Entrar({ mudou, titulo = 'Sua conta', texto = 'Escreva o e-mail que você usa nas compras. Mandamos um código, sem senha.' }: { mudou: Muda; titulo?: string; texto?: string }) {
  const [email, setEmail] = useState(''); const [codigo, setCodigo] = useState(''); const [passo, setPasso] = useState<'email' | 'codigo'>('email'); const [indo, setIndo] = useState(false); const [erro, setErro] = useState(''); const [mostrar, setMostrar] = useState('');
  const pedir = async (e?: FormEvent) => { e?.preventDefault(); setIndo(true); setErro(''); try { const r = await api('POST', '/conta/codigo', { email }); setMostrar(r.mostrar ?? ''); setCodigo(''); setPasso('codigo'); } catch (x) { setErro((x as Error).message); } setIndo(false); };
  const entrar = async (c: string) => { setIndo(true); setErro(''); try { const r = await api('POST', '/conta/entrar', { email, codigo: c }); mudou(r.conta); if (new URLSearchParams(window.location.search).get('volta') === 'fechar') ir('/fechar', true); } catch (x) { setErro((x as Error).message); setCodigo(''); } setIndo(false); };
  return <main className="co-entrar"><h1>{passo === 'email' ? titulo : 'Olhe seu e-mail'}</h1>
    {passo === 'email' ? <form onSubmit={pedir}><p>{texto}</p><input type="email" required autoFocus autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@email.com" aria-label="Seu e-mail" /><button className="botao" disabled={indo}>{indo ? 'Mandando' : 'Receber o código'}</button></form>
      : <form onSubmit={(e) => { e.preventDefault(); entrar(codigo); }}><p>{mostrar ? <>Demonstração: seu e-mail ainda não está conectado, então o código aparece aqui, só para você: <b>{mostrar}</b></> : <>Mandamos seis números para <b>{email}</b>.</>}</p>
        <input className="co-codigo" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={codigo} disabled={indo} placeholder="000000" aria-label="Código de seis números" onChange={(e) => { const c = e.target.value.replace(/\D/g, '').slice(0, 6); setCodigo(c); if (c.length === 6 && c !== codigo) entrar(c); }} />
        <div className="co-troca"><button type="button" onClick={() => pedir()} disabled={indo}>Mandar outro</button><button type="button" onClick={() => { setPasso('email'); setErro(''); }}>Trocar o e-mail</button></div></form>}
    {erro && <p className="erro" role="alert">{erro}</p>}</main>;
}

const pagavel = (p: Pedido) => !p.pago && p.etapa === 'novo' && ['pix', 'cartao'].includes(p.pagamento);
const andaTroca = { pedida: 'Troca pedida', aprovada: 'Mande de volta', voltando: 'Voltando para a loja', chegou: 'A loja está conferindo' } as Record<string, string>; const vivo = (p: Pedido) => ['novo', 'enviado'].includes(p.etapa) || Boolean(trocaViva(p));
const fase = (p: Pedido) => (trocaViva(p) ? andaTroca[trocaViva(p)!.estado] : emAnalise(p) ? 'Cartão em análise' : pagavel(p) ? 'Falta só pagar' : p.etapa === 'novo' ? 'Estamos separando' : p.etapa === 'enviado' ? (p.entrega.endereco ? 'A caminho de você' : 'Pode vir buscar') : p.etapa === 'entregue' ? 'Entregue' : 'Cancelado');
const dia = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', ...(new Date(t).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });

const Selo = ({ p }: { p: Pedido }) => (p.selo ? <i className={`co-selo ${p.selo}`}>{p.selo === 'novo' ? 'Novo' : 'Atualizou'}</i> : null);
const quantosItens = (p: Pedido) => p.itens.reduce((s, x) => s + x.quantidade, 0);

/** O pedido que mais importa agora, com o produto e a cor dele. Sem nada andando, é a última compra. */
function Vivo({ p, loja, deNovo, tem }: { p: Pedido; loja: Loja; deNovo: DeNovo; tem: Tem }) {
  const i = p.itens.find((x) => x.foto); const f = i?.foto ? fotoDe(i.foto) : undefined; const tom = useTom(f && i?.fundo ? { ...f, fundo: i.fundo } : f); const tr = trocaViva(p); const anda = vivo(p); const [falta, setFalta] = useState<string[]>([]);
  const feitos = tr ? { pedida: 1, aprovada: 2 }[tr.estado as string] ?? 3 : p.etapa === 'enviado' ? 3 : pagavel(p) ? 1 : 2; const mais = quantosItens(p) - 1;
  return <article className="co-vivo" style={tom}><div className="co-foto">{f && <FotoProduto foto={f} nome="" pressa />}</div><div className="co-diz"><Selo p={p} /><small>Pedido {loja.regras.prefixo}{p.numero}, {dia(p.criadoEm)}</small><h2>{anda ? fase(p) : 'Sua última compra'}</h2><p>{p.itens[0].nome}{mais > 0 && ` e mais ${mais}`}, {dinheiro(p.total)}</p>
    {anda && <ol aria-label={`Passo ${feitos} de 4`}>{[1, 2, 3, 4].map((n) => <li key={n} className={n <= feitos ? 'ok' : ''} />)}</ol>}
    {anda || !tem(p) ? <a className="botao" {...para(`/pedido/${p.codigo}`)}>{emAnalise(p) ? 'Acompanhar' : pagavel(p) ? 'Pagar agora' : anda ? 'Acompanhar' : 'Ver o pedido'}</a> : <button type="button" className="botao" onClick={() => setFalta(deNovo(p))}>Comprar de novo</button>}{falta.length > 0 && <p role="status">{acabou(falta)}</p>}</div></article>;
}
const acabou = (l: string[]) => `${l.join(', ')} ${l.length > 1 ? 'acabaram' : 'acabou'}.`;
/** Uma compra numa linha: fotos, o que veio, em que pé está e o próximo toque. */
const curto = (t: number) => dia(t).replace(/ de ([a-zç]{3})[a-zç]*/, ' de $1');
function Compra({ p, loja, deNovo, tem }: { p: Pedido; loja: Loja; deNovo?: DeNovo; tem?: Tem }) {
  const [falta, setFalta] = useState<string[]>([]); const anda = vivo(p); const fotos = p.itens.filter((i) => i.foto);
  return <li><a {...para(`/pedido/${p.codigo}`)} aria-label={`Pedido ${loja.regras.prefixo}${p.numero}`}><span className="co-fotos">{fotos.slice(0, 2).map((i, n) => <span key={n} className="mini" style={i.fundo ? { background: i.fundo } : undefined}><img src={srcFoto(i.foto!)} alt="" loading="lazy" /></span>)}{!fotos.length && <span className="mini" />}</span><span className="co-qual"><b>{p.itens.map((i) => i.nome).join(', ')}</b><small className={anda ? 'anda' : ''}>{fase(p)}, {curto(p.criadoEm)}</small>{deNovo && <em>{dinheiro(p.total)}</em>}{falta.length > 0 && <small role="status">{acabou(falta)}</small>}</span><Selo p={p} /></a>
    {deNovo && (anda || !tem?.(p) ? <a className="co-vai" {...para(`/pedido/${p.codigo}`)}>{emAnalise(p) ? 'Acompanhar' : pagavel(p) ? 'Pagar agora' : anda ? 'Acompanhar' : 'Ver o pedido'}</a> : <button type="button" className="co-vai" onClick={() => setFalta(deNovo(p))}>Comprar de novo</button>)}</li>;
}

function Beneficios({ loja, conta }: { loja: Loja; conta: ContaCliente }) {
  const saldo = conta.creditos.reduce((s, c) => s + c.saldo, 0); const c = loja.clube; const meu = conta.clube; const temClube = c && (c.aberto || meu); if (saldo <= 0 && !temClube) return null;
  return <nav className="co-topo" aria-label="Seus benefícios">{saldo > 0 && <a {...para('/produtos')}><span>Seu crédito</span><b>{dinheiro(saldo)}</b></a>}
    {temClube && <a className={meu?.estado === 'atrasada' ? 'urge' : ''} href="/clube"><span>{meu?.vale && meu.estado !== 'atrasada' && meu.poupou > 0 ? `${c.nome}, já economizou` : meu ? c.nome : `${c.nome}, ${dinheiro(c.preco)} ao mês`}</span><b>{meu?.estado === 'atrasada' ? 'Não passou' : meu?.vale ? (meu.poupou > 0 ? dinheiro(meu.poupou) : `Até ${dia(meu.ate!)}`) : c.desconto > 0 ? `${c.desconto}% em tudo` : 'Frete grátis'}</b></a>}</nav>;
}
function Inicio({ loja, conta, deNovo, tem, saem }: { saem: Produto[]; loja: Loja; conta: ContaCliente; deNovo: DeNovo; tem: Tem }) {
  const peso = (p: Pedido) => (trocaViva(p)?.estado === 'aprovada' ? 8 : 0) + (p.etapa === 'enviado' ? 4 : 0) + (vivo(p) ? 2 : 0) + (p.selo === 'novo' ? 5 : p.selo ? 1 : 0); const [palco, ...resto] = [...conta.pedidos].filter((p) => vivo(p) || p.etapa !== 'cancelado').sort((a, b) => peso(b) - peso(a));
  if (!palco) return <div className="co-nada"><h2>Sua primeira compra aparece aqui</h2><a className="botao" {...para('/produtos')}>Ver os produtos</a><Beneficios loja={loja} conta={conta} /></div>;
  const l = resto.slice(0, 4); const teve = new Set([palco, ...resto].flatMap((p) => p.itens.map((i) => i.nome))); const ideias = l.length < 2 ? saem.filter((p) => !teve.has(p.nome)).slice(0, 4 - l.length * 2) : [];
  return <div className={`co-mesa ${l.length || ideias.length ? '' : 'so'}`}><Vivo p={palco} loja={loja} deNovo={deNovo} tem={tem} /><div className="co-lado"><Beneficios loja={loja} conta={conta} />{l.length > 0 && <section className="co-outros"><header><h2>Outras compras</h2>{conta.pedidos.length > l.length + 1 && <a {...para('/conta/compras')}>Ver todas</a>}</header><ul>{l.map((p) => <Compra key={p.codigo} p={p} loja={loja} />)}</ul></section>}
    {ideias.length > 0 && <section className="co-outros"><header><h2>Para você</h2><a {...para('/produtos')}>Ver tudo</a></header><ul>{ideias.map((p) => <li key={p.id}><a {...para(`/p/${p.slug}`)}><span className="co-fotos"><span className="mini">{p.fotos[0] && <img src={srcFoto(p.fotos[0].arquivo)} alt="" loading="lazy" />}</span></span><span className="co-qual"><b>{p.nome}</b><small>{dinheiro(p.preco)}</small></span></a></li>)}</ul></section>}</div></div>;
}
function Compras({ loja, conta, deNovo, tem }: { loja: Loja; conta: ContaCliente; deNovo: DeNovo; tem: Tem }) {
  const [todas, setTodas] = useState(false); const l = [...conta.pedidos].sort((a, b) => Number(Boolean(b.selo)) - Number(Boolean(a.selo)) || Number(vivo(b)) - Number(vivo(a)) || b.criadoEm - a.criadoEm);
  if (!l.length) return <div className="co-nada"><h2>Você ainda não comprou com este e-mail</h2><a className="botao" {...para('/produtos')}>Ver os produtos</a></div>;
  return <section className="co-compras" aria-label="Compras"><ul>{(todas ? l : l.slice(0, 10)).map((p) => <Compra key={p.codigo} p={p} loja={loja} deNovo={deNovo} tem={tem} />)}</ul>{!todas && l.length > 10 && <button type="button" className="botao claro" onClick={() => setTodas(true)}>Ver todas as {l.length}</button>}</section>;
}

function Enderecos({ conta, mudou }: { conta: ContaCliente; mudou: Muda }) {
  const [abre, setAbre] = useState<number | 'novo' | null>(null); const [end, setEnd] = useState<Endereco>(SEM_ENDERECO); const [erro, setErro] = useState('');
  const faz = async (m: string, u: string, d?: unknown) => { setErro(''); try { mudou((await api(m, u, d)).conta); setAbre(null); } catch (x) { setErro((x as Error).message); } };
  if (abre !== null) return <section className="co-ficha"><h2>{abre === 'novo' ? 'Novo endereço' : 'Mudar o endereço'}</h2><form onSubmit={(e) => { e.preventDefault(); if (abre === 'novo') faz('POST', '/conta/enderecos', end); else faz('PUT', `/conta/enderecos/${abre}`, end); }}><CamposEndereco end={end} muda={setEnd} />{erro && <p className="erro" role="alert">{erro}</p>}<div className="co-troca"><button className="botao">Guardar</button><button type="button" onClick={() => { setAbre(null); setErro(''); }}>Desistir</button></div></form></section>;
  return <section className="co-casas" aria-label="Endereços"><ul>{conta.enderecos.map((e, n) => <li key={e.id}><small>{n === 0 ? 'Usado por último' : `${e.cidade} ${e.uf}`}</small><b>{linhaDe(e)}</b><p>{e.bairro}<br />{e.cidade} {e.uf}<br />{cepBonito(e.cep)}</p><div><button type="button" onClick={() => { setEnd({ ...e, cep: cepBonito(e.cep) }); setAbre(e.id); }}>Mudar</button><button type="button" onClick={() => faz('DELETE', `/conta/enderecos/${e.id}`)} aria-label={`Apagar ${linhaDe(e)}`}>Apagar</button></div></li>)}
    <li className="nova"><button type="button" onClick={() => { setEnd(SEM_ENDERECO); setAbre('novo'); }}><i aria-hidden="true" />Novo endereço</button></li></ul>{erro && <p className="erro" role="alert">{erro}</p>}</section>;
}
function Dados({ conta, mudou, saiu }: { conta: ContaCliente; mudou: Muda; saiu: () => void }) {
  const deles = (c: ContaCliente) => ({ nome: c.nome, telefone: telefone(c.telefone), documento: doc(c.documento), novidades: c.novidades }); const inicio = deles(conta); const [d, setD] = useState(inicio); const [ok, setOk] = useState(false); const [erro, setErro] = useState(''); const [certeza, setCerteza] = useState(false); const igual = JSON.stringify(d) === JSON.stringify(inicio);
  return <section className="co-ficha"><form onSubmit={async (e) => { e.preventDefault(); setErro(''); try { const r = await api('PUT', '/conta', d); mudou(r.conta); setD(deles(r.conta)); setOk(true); } catch (x) { setErro((x as Error).message); } }}>
    <div className="co-campos"><label>Nome<input required maxLength={90} autoComplete="name" value={d.nome} onChange={(e) => setD({ ...d, nome: e.target.value })} /></label><label>E-mail<input value={conta.email} readOnly aria-readonly="true" /></label><label>WhatsApp com DDD<input type="tel" inputMode="tel" autoComplete="tel-national" value={d.telefone} onChange={(e) => setD({ ...d, telefone: e.target.value })} /></label><label>CPF ou CNPJ<input maxLength={20} value={d.documento} onChange={(e) => setD({ ...d, documento: doc(e.target.value) })} /></label></div>
    <label className="co-marca"><input type="checkbox" checked={d.novidades} onChange={(e) => setD({ ...d, novidades: e.target.checked })} />Quero saber das novidades por e-mail</label>{erro && <p className="erro" role="alert">{erro}</p>}<button className="botao" disabled={igual}>{igual && ok ? 'Guardado' : 'Guardar'}</button></form>
    <footer>{certeza ? <><span>Os pedidos ficam com a loja.</span><button type="button" onClick={async () => { try { await api('DELETE', '/conta'); saiu(); mudou(null); } catch (e) { setErro((e as Error).message); } }}>Apagar mesmo</button><button type="button" onClick={() => setCerteza(false)}>Desistir</button></> : <button type="button" onClick={() => setCerteza(true)}>Apagar a conta</button>}</footer></section>;
}

/** A loja ainda não manda código por e-mail: a página existe, diz o que dá para fazer e leva o dono para dentro. */
function SemCodigo({ loja }: { loja: Loja }) {
  const ultimo = guardado<string>('ultimo-pedido', ''); const c = loja.contato;
  return <main className="co-entrar"><h1>Sua conta</h1><p>A entrada por e-mail ainda não está ligada nesta loja.{ultimo ? ' Seu último pedido está aqui.' : (c.whatsapp || c.email) ? ' Para saber de um pedido, fale com a gente.' : ''}</p>
    {ultimo ? <a className="botao" {...para(`/pedido/${ultimo}`)}>Ver meu pedido</a> : c.whatsapp ? <a className="botao" href={`https://wa.me/55${c.whatsapp}`} target="_blank" rel="noreferrer">Falar no WhatsApp</a> : c.email ? <a className="botao" href={`mailto:${c.email}`}>Mandar um e-mail</a> : null}
    <div className="co-troca"><a href="/painel?volta=conta">A loja é minha</a></div></main>;
}

export function Conta({ loja, conta, mudou, deNovo, temAinda, saem, aba, saiu }: { saiu: () => void; saem: Produto[]; loja: Loja; conta: ContaCliente | null | undefined; mudou: Muda; deNovo: DeNovo; temAinda: Tem; aba: AbaConta }) {
  const vai = useRef(mudou); vai.current = mudou; const [ruim, setRuim] = useState('');
  useEffect(() => { if (conta) api('GET', '/conta').then((r) => vai.current(r.conta), () => undefined); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (conta === undefined) return <main className="co-entrar" aria-busy="true" />;
  if (!conta) return loja.conta ? <Entrar mudou={mudou} /> : <SemCodigo loja={loja} />;
  const selos = conta.pedidos.filter((p) => p.selo).length;
  return <main className="conta"><header className="co-cabeca"><h1>{conta.nome ? `Oi, ${conta.nome.split(' ')[0]}` : 'Sua conta'}</h1><Abas aba={aba} selos={selos} /><button type="button" onClick={async () => { setRuim(''); try { await api('POST', '/conta/sair', {}); saiu(); mudou(null); } catch (e) { setRuim((e as Error).message); } }}>Sair</button></header>{ruim && <p className="erro" role="alert">Você continua dentro da conta. {ruim}</p>}
    {aba === '' ? <Inicio loja={loja} conta={conta} deNovo={deNovo} tem={temAinda} saem={saem} /> : aba === 'compras' ? <Compras loja={loja} conta={conta} deNovo={deNovo} tem={temAinda} /> : aba === 'enderecos' ? <Enderecos conta={conta} mudou={mudou} /> : <Dados conta={conta} mudou={mudou} saiu={saiu} />}</main>;
}
