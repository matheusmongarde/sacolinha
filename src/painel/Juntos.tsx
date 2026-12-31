import { Fragment, useMemo, useState, type FormEvent } from 'react';
import { descontoDo } from '../../compartilhado/junto.mjs';
import type { JuntoDono, Pedido, Produto } from '../modelo';
import { api, dinheiro, menorPreco, para } from '../util';
import { Abas, Ic, MiniFoto, Titulo, usePainel, usePode, Vazio, Janela } from './comum';
import { Dinheiro } from './Dinheiro';
import { Pegar } from './Pegar';

type Rascunho = Pick<JuntoDono, 'nome' | 'produtos' | 'tipo' | 'ativo'> & { pct: string; reais: number | null };
const NOVO: Rascunho = { nome: '', produtos: [], tipo: 'percentual', ativo: true, pct: '10', reais: null };
const Pecas = ({ l }: { l: Produto[] }) => <span className="jt-pecas">{l.map((p, i) => <Fragment key={p.id}>{i > 0 && <i>+</i>}<MiniFoto f={p.fotos[0]} nome={p.nome} /></Fragment>)}</span>;
/** Pares que já saíram no mesmo pedido mais de uma vez: é o cliente dizendo o que combina. */
function saemJuntos(pedidos: Pedido[], produtos: Produto[], tem: JuntoDono[]) {
  const de = new Map(produtos.flatMap((p) => p.variantes.map((v) => [v.id, p.id] as const))); const m = new Map<string, number>();
  for (const p of pedidos) { if (!p.pago || p.etapa === 'cancelado' || p.teste) continue; const ids = [...new Set(p.itens.flatMap((i) => de.get(i.variante ?? 0) ?? []))].sort((a, b) => a - b); ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => m.set(`${a}-${b}`, (m.get(`${a}-${b}`) ?? 0) + 1))); }
  return [...m].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ ids: k.split('-').map(Number), n })).filter((x) => !tem.some((j) => x.ids.every((id) => j.produtos.includes(id)))).slice(0, 3);
}

function Um({ j, comeca, fechar }: { j: JuntoDono | null; comeca: number[]; fechar: () => void }) {
  const { produtos, tentar } = usePainel(); const [d, setD] = useState<Rascunho>(() => (j ? { nome: j.nome, produtos: j.produtos, tipo: j.tipo, ativo: j.ativo, pct: j.tipo === 'percentual' ? String(j.valor) : '10', reais: j.tipo === 'valor' ? j.valor : null } : { ...NOVO, produtos: comeca })); const [indo, setIndo] = useState(false); const [certeza, setCerteza] = useState(false);
  const l = d.produtos.flatMap((id) => produtos.find((p) => p.id === id) ?? []); const soma = l.reduce((s, p) => s + menorPreco(p).valor, 0); const valor = d.tipo === 'percentual' ? Number(d.pct) || 0 : d.reais ?? 0; const poupa = descontoDo({ tipo: d.tipo, valor }, soma); const custo = l.every((p) => p.custo != null) ? l.reduce((s, p) => s + p.custo!, 0) : null;
  const salvar = async (e: FormEvent) => { e.preventDefault(); setIndo(true); const r = await tentar(() => api(j ? 'PUT' : 'POST', `/painel/juntos${j ? `/${j.id}` : ''}`, { nome: d.nome, produtos: d.produtos, tipo: d.tipo, valor, ativo: d.ativo }), 'Conjunto salvo'); setIndo(false); if (r) fechar(); };
  return <form className="campos-p" onSubmit={salvar}>
    <div className="cupom-ve"><Pecas l={l} />{l.length > 1 ? <><b><s>{dinheiro(soma)}</s> {dinheiro(soma - poupa)}</b><span>O cliente economiza {dinheiro(poupa)}</span></> : <span>Escolha de 2 a 5 produtos que combinam</span>}</div>
    {custo !== null && l.length > 1 && soma - poupa < custo && <p className="lucro quente">Você perde <b>{dinheiro(custo - soma + poupa)}</b> em cada conjunto.</p>}
    <Pegar quais={d.produtos} muda={(p) => setD({ ...d, produtos: p.slice(0, 5) })} abre />
    <Abas nome="Tipo" itens={[['percentual', 'Porcentagem'], ['valor', 'Valor em reais']] as const} valor={d.tipo} muda={(tipo) => setD({ ...d, tipo })} />
    {d.tipo === 'percentual' ? <label>Quanto por cento<input type="number" min={1} max={90} required value={d.pct} onChange={(e) => setD({ ...d, pct: e.target.value })} /></label> : <label>Quanto de desconto<Dinheiro valor={d.reais} required muda={(reais) => setD({ ...d, reais })} placeholder="0,00" /></label>}
    <label>Nome<input value={d.nome} maxLength={60} placeholder={l.map((p) => p.nome).join(' + ') || 'Aparece na sacola'} onChange={(e) => setD({ ...d, nome: e.target.value })} /></label>
    <div className="j-pe">{j && <button type="button" className="bt" onClick={async () => { const r = await tentar(() => api('PUT', `/painel/juntos/${j.id}`, { ...j, ativo: !j.ativo }), j.ativo ? 'Conjunto desligado' : 'Conjunto ligado'); if (r) fechar(); }}>{j.ativo ? 'Desligar' : 'Ligar'}</button>}{j && (certeza ? <button type="button" className="bt perigo" onClick={async () => { const r = await tentar(() => api('DELETE', `/painel/juntos/${j.id}`), 'Conjunto apagado'); if (r) fechar(); }}>Apagar de vez</button> : <button type="button" className="bt" onClick={() => setCerteza(true)}>Apagar</button>)}<button className="bt forte" disabled={indo || l.length < 2}>Salvar</button></div></form>;
}

export function Juntos() {
  const { juntos, produtos, pedidos } = usePainel(); const valores = usePode().faz('valores'); const [qual, setQual] = useState<JuntoDono | null | undefined>(undefined); const [comeca, setComeca] = useState<number[]>([]); const ideias = useMemo(() => saemJuntos(pedidos, produtos, juntos), [pedidos, produtos, juntos]); const abre = (ids: number[]) => { setComeca(ids); setQual(null); };
  const novo = <button type="button" className="bt forte" onClick={() => abre([])}><Ic n="mais" />Novo conjunto</button>; const de = (ids: number[]) => ids.flatMap((id) => produtos.find((p) => p.id === id) ?? []);
  return <><Titulo lado={juntos.length > 0 && novo}>Promoções</Titulo>
    {ideias.length > 0 && <section className="jt-leva"><h2>Seu cliente já leva junto</h2><ul>{ideias.map((i) => { const l = de(i.ids); return <li key={i.ids.join()} className="cartao"><Pecas l={l} /><b>{l.map((p) => p.nome).join(' e ')}</b><small>{i.n} pedidos com os dois</small><button type="button" className="bt pequeno" onClick={() => abre(i.ids)}>Dar desconto</button></li>; })}</ul></section>}
    {juntos.length > 0 && ideias.length > 0 && <h2 className="lv-h2">Na loja</h2>}{!juntos.length ? <Vazio titulo="Quem leva um, leva dois"><p>Junte produtos que combinam. O desconto aparece na página de cada um e entra sozinho na sacola.</p>{novo}</Vazio>
      : <ul className="cu-grade jt-grade">{juntos.map((j) => { const l = de(j.produtos); const soma = l.reduce((s, p) => s + menorPreco(p).valor, 0); const vende = j.ativo && l.length === j.produtos.length && l.every((p) => p.situacao === 'ativo'); return <li key={j.id} className={`cartao ${vende ? '' : 'morno'}`}><button type="button" onClick={() => setQual(j)}><Pecas l={l} /><b>{j.nome}</b><span><s>{dinheiro(soma)}</s>{dinheiro(soma - descontoDo(j, soma))}</span></button><footer><span className={`selo ${vende ? 'bom' : ''}`}>{vende ? 'Na loja' : j.ativo ? 'Tem produto fora da loja' : 'Desligado'}</span><span>{j.vezes} {j.vezes === 1 ? 'vendido' : 'vendidos'}{valores && j.vendeu > 0 && `, ${dinheiro(j.vendeu)}`}</span>{vende && <a className="bt-ic" {...para(`/p/${l[0].slug}`)} target="_blank" rel="noreferrer" onClick={undefined} aria-label={`Ver ${j.nome} na loja`} title="Ver na loja"><Ic n="fora" t={16} /></a>}</footer></li>; })}</ul>}
    {qual !== undefined && <Janela lado nome={qual ? 'Compre junto' : 'Novo conjunto'} fechar={() => setQual(undefined)}><Um key={qual?.id ?? 'novo'} j={qual} comeca={comeca} fechar={() => setQual(undefined)} /></Janela>}</>;
}
