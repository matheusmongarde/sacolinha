import { useEffect, useState } from 'react';
import type { Troca } from '../modelo';
import { dinheiro, para } from '../util';
import { Regua } from './Riscos';
import { ResolverDevolucao } from './Resolver';
import { MOTIVO } from './Trocas';
import { Abas, Buscar, dataCurta, Ic, Mini, NaoAbriu, Paginas, porDia, Reais, Titulo, useBusca, usePainel, usePode, Vazio } from './comum';

type Motivo = Troca['motivo'];
type D = { id: number; valor: number; estado: 'pedida' | 'feita' | 'falhou'; motivo: string; erro: string; quando: number; conexao: string; meio: string; pedido: number; nome: string; telefone: string; disse: Motivo | null; foto: string | null; fundo: string | null };
type Tudo = { total: number; todas: number; resolver: number; voltando: number; mes: number; vendeu: number; parado: number; meses: { mes: string; v: number }[]; motivos: { k: Motivo; n: number; v: number }[]; voltam: { id: number; nome: string; foto: string | null; fundo: string | null; n: number; vendeu: number | null; motivo: Motivo }[]; lista: D[] };
const ONDE: Record<string, string> = { fora: 'Direto por você', mercadopago: 'Pelo Mercado Pago', stripe: 'Pela Stripe', demonstracao: 'Demonstração' };
const FAZER: Record<Motivo, string> = { tamanho: 'Ponha as medidas na página', defeito: 'Confira antes de embalar', errado: 'Confira na hora de separar', desistiu: 'Mostre mais fotos' };
const mesCurto = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('pt-BR', { month: 'short', timeZone: 'UTC' }).replace('.', '');
type Filtro = 'todas' | 'resolver' | 'voltando';
/** O dinheiro que voltou para cliente: quanto, por que, qual produto, e o que travou. */
export function Devolucoes() {
  const { loja } = usePainel(); const { faz, ve } = usePode(); const [f, setF] = useState<Filtro>('todas'); const [q, setQ] = useState(''); const [pg, setPg] = useState(0); const [abre, setAbre] = useState<D | null>(null); useEffect(() => setPg(0), [f, q]);
  const { d, erro, denovo } = useBusca<Tudo>(`/painel/devolucoes?filtro=${f}&q=${encodeURIComponent(q)}&pagina=${pg}&por=20`);
  if (!d) return <><Titulo>Dinheiro</Titulo>{erro && <NaoAbriu erro={erro} denovo={denovo} />}</>; if (!q && !d.todas) return <><Titulo>Dinheiro</Titulo><Vazio titulo="Nada devolvido até hoje" /></>;
  const cada = d.vendeu ? (d.mes / d.vendeu) * 100 : 0; const abas = ([['todas', 'Todas', d.todas], ['resolver', 'Não passaram', d.resolver], ['voltando', 'Voltando', d.voltando]] as [Filtro, string, number][]).filter(([k, , n]) => k === 'todas' || k === f || n > 0);
  const alto = Math.max(...d.meses.map((x) => x.v), 1); const motivos = d.motivos.reduce((s, x) => s + x.n, 0); const m = d.motivos[0];
  return <><Titulo>Dinheiro</Titulo><div className="dv">
    <section className="dv-volta"><h2>Voltou para clientes em 30 dias</h2><p className="grande"><Reais v={d.mes} /></p>{d.vendeu > 0 && <p><b>{cada.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</b> de cada R$ 100 vendidos</p>}<ol className="dv-meses">{d.meses.map((x, i) => <li key={x.mes} className={i === d.meses.length - 1 ? 'on' : ''}><small>{x.v > 0 ? dinheiro(x.v).replace(/,\d\d$/, '') : ''}</small><i style={{ height: `${Math.max(2, (x.v / alto) * 100)}%` }}>{Array.from({ length: 9 }, (_, k) => <i key={k} />)}</i><span>{mesCurto(x.mes)}</span></li>)}</ol></section>
    <section className="cartao dv-porque"><h2>Por que devolvem</h2>{m ? <><p className="grande">{Math.round((m.n / motivos) * 100)}%</p><p><b>{MOTIVO[m.k]}</b> é o que mais acontece</p><Regua partes={d.motivos.map((x, i) => ({ v: x.n, c: `c${i}` }))} /><ul>{d.motivos.map((x, i) => <li key={x.k}><i className={`c${i}`} /><span>{MOTIVO[x.k]}</span><b>{x.n}</b></li>)}</ul></> : <p className="quieto">Nenhuma troca nos últimos 90 dias.</p>}</section>
    <section className="cartao dv-produtos"><h2>O que mais volta</h2>{d.voltam.length ? <ul>{d.voltam.map((x) => { const y = <><Mini foto={x.foto} fundo={x.fundo} nome={x.nome} /><span><b>{x.nome}</b><small>{FAZER[x.motivo]}</small></span><span className="num"><b>{x.n}</b>{!!x.vendeu && <small>de {x.vendeu}</small>}</span></>; return <li key={x.id}>{ve('produtos') ? <a {...para(`/painel/produtos/${x.id}`)}>{y}</a> : <div>{y}</div>}</li>; })}</ul> : <p className="quieto">Nada voltou nos últimos 90 dias.</p>}</section></div>
    <div className="filtros"><Abas nome="Quais" itens={abas} valor={f} muda={setF} /><Buscar valor={q} muda={setQ} dica="Cliente ou pedido" /></div>
    <div className="cartao dl">{porDia(d.lista, (x) => x.quando, (x) => x.estado === 'falhou', true).map(([dia, l]) => <section key={dia}><h3>{dia || 'Precisa de você'}</h3><ul>{l.map((x) => <li key={x.id} className={x.estado === 'falhou' ? 'para' : ''}><a {...para(`/painel/pedidos/${x.pedido}`)}><Mini foto={x.foto} fundo={x.fundo} nome={x.nome} /><span><b>{x.nome}</b><small>{loja.regras.prefixo}{x.pedido}, {(x.disse ? MOTIVO[x.disse] : x.motivo || 'Pedido cancelado').toLowerCase()}</small></span></a><span className="dl-diz">{x.estado === 'falhou' ? <><b className="quente">Não passou</b><small>{x.erro}</small></> : <><b>{x.estado === 'pedida' ? 'Voltando desde' : 'Devolvido em'} {dataCurta(x.quando)}</b><small>{ONDE[x.conexao] ?? x.conexao}</small></>}</span><b className="dl-v">{dinheiro(x.valor)}</b><span className="dl-bt">{x.estado === 'falhou' ? faz('devolver') && <button type="button" className="bt pequeno forte" onClick={() => setAbre(x)}>Resolver</button> : x.estado === 'feita' && <i className="dl-ok"><Ic n="certo" t={16} /></i>}</span></li>)}</ul></section>)}{!d.total && <p className="quieto">{q ? 'Nada com esse nome.' : 'Nenhuma aqui.'}</p>}</div><Paginas total={d.total} por={20} pagina={pg} muda={setPg} />{abre && <ResolverDevolucao x={abre} fechar={() => setAbre(null)} />}</>;
}
