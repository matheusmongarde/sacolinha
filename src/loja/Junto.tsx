import { useState } from 'react';
import { contaJunto, descontoDo } from '../../compartilhado/junto.mjs';
import type { Junto as Conjunto, Loja, Produto, Variante } from '../modelo';
import { dinheiro, fotoDa, para, precoDa, primeira, temEstoque } from '../util';
import { FotoProduto, Icone } from './comum';
import { Escolhas } from './Escolhas';
import { letra } from './letra';
import type { Linha } from './Sacola';
import { useTom } from './tom';

export const juntoDa = (sacola: Linha[], loja: Loja) => contaJunto(sacola.map((i) => ({ produto: i.p.id, preco: precoDa(i.p, i.v), quantidade: i.quantidade })), loja.juntos);
const daParaLevar = (p: Produto | undefined, socio: boolean): p is Produto => Boolean(p && p.variantes.some(temEstoque) && (!p.clubeAte || socio));

function Peca({ p, valores, muda, atual }: { p: Produto; valores: string[]; muda: (v: string[]) => void; atual: boolean }) {
  const v = p.variantes.find((x) => x.valores.join('|') === valores.join('|')); const f = fotoDa(p, valores); const tom = useTom(f); const foto = <span className="cb-foto"><FotoProduto foto={f} nome="" /></span>;
  return <li className="ju-peca" style={tom}>{atual ? foto : <a {...para(`/p/${p.slug}`)} aria-label={`Ver ${p.nome}`}>{foto}</a>}<b>{p.nome}</b><span>{dinheiro(precoDa(p, v))}</span><Escolhas produto={p} valores={valores} muda={muda} /></li>;
}
/** O conjunto na página do produto: cada peça com a opção dela, o preço de levar tudo e um botão só. */
function Um({ j, itens, aqui, valores, mudaAqui, levar, fonte }: { j: Conjunto; itens: Produto[]; aqui: number; valores: string[]; mudaAqui: (v: string[]) => void; levar: (l: { p: Produto; v: Variante }[]) => void; fonte: React.CSSProperties }) {
  const [quais, setQuais] = useState<Record<number, string[]>>({}); const de = (p: Produto) => (p.id === aqui ? valores : quais[p.id] ?? primeira(p)?.valores ?? []);
  const l = itens.map((p) => ({ p, v: p.variantes.find((x) => x.valores.join('|') === de(p).join('|')) })); const soma = l.reduce((s, x) => s + precoDa(x.p, x.v), 0); const poupa = descontoDo(j, soma); const falta = l.find((x) => !x.v || !temEstoque(x.v));
  return <section className="parte ju"><header className="meio"><h2 style={fonte}>Compre junto</h2></header><ul className={`ju-fila n${l.length}`}>{l.map((x) => <Peca key={x.p.id} p={x.p} atual={x.p.id === aqui} valores={de(x.p)} muda={(v) => (x.p.id === aqui ? mudaAqui(v) : setQuais({ ...quais, [x.p.id]: v }))} />)}</ul>
    <div className="ju-pe"><p aria-live="polite"><s>{dinheiro(soma)}</s><b>{dinheiro(soma - poupa)}</b><span>Você economiza {dinheiro(poupa)}</span></p><button type="button" className="botao" disabled={Boolean(falta)} onClick={() => levar(l.map((x) => ({ p: x.p, v: x.v! })))}>{falta ? `${falta.p.nome}: acabou nessa opção` : l.length === 2 ? 'Levar os dois' : `Levar os ${l.length}`}</button></div></section>;
}
export function CompreJunto({ loja, p, produtos, socio, valores, muda, levar }: { loja: Loja; p: Produto; produtos: Produto[]; socio: boolean; valores: string[]; muda: (v: string[]) => void; levar: (l: { p: Produto; v: Variante }[]) => void }) {
  const l = loja.juntos.filter((j) => j.produtos.includes(p.id)).flatMap((j) => { const itens = [p, ...j.produtos.filter((id) => id !== p.id).map((id) => produtos.find((x) => x.id === id))]; return itens.every((x) => daParaLevar(x, socio)) ? [{ j, itens: itens as Produto[] }] : []; }).slice(0, 2);
  return <>{l.map((x) => <Um key={x.j.id} {...x} aqui={p.id} valores={valores} mudaAqui={muda} levar={levar} fonte={letra(loja.visual.fonte)} />)}</>;
}

/** Os descontos de conjunto que esta sacola já ganhou. */
export const LinhasJunto = ({ l }: { l: { id: number; nome: string; vezes: number; valor: number }[] }) => <>{l.map((j) => <p key={j.id} className="ju-linha"><span>{j.nome}{j.vezes > 1 && `, ${j.vezes} vezes`}</span><span>−{dinheiro(j.valor)}</span></p>)}</>;
/** Falta uma peça para fechar o conjunto: mostra qual é e quanto a pessoa economiza. */
export function FaltaPeca({ loja, sacola, produtos, socio, comprar, sair }: { loja: Loja; sacola: Linha[]; produtos: Produto[]; socio: boolean; comprar: (p: Produto, v: Variante) => void; sair: () => void }) {
  const tem = new Set(sacola.map((i) => i.p.id)); const j = loja.juntos.find((x) => { const fora = x.produtos.filter((id) => !tem.has(id)); return fora.length === 1 && daParaLevar(produtos.find((p) => p.id === fora[0]), socio); }); if (!j) return null;
  const p = produtos.find((x) => x.id === j.produtos.find((id) => !tem.has(id)))!; const v = primeira(p); const preco = precoDa(p, v); const hoje = juntoDa(sacola, loja).total; const poupa = juntoDa([...sacola, { p, v, quantidade: 1 }], loja).total - hoje; if (poupa <= 0) return null;
  const miolo = <><span className="mini"><FotoProduto foto={fotoDa(p, v.valores)} nome="" /></span><span><b>{p.nome}</b><small>{dinheiro(preco - poupa)} levando junto <s>{dinheiro(preco)}</s></small></span></>;
  return <div className="ju-falta"><span>{miolo}</span>{p.variantes.length > 1 ? <a className="redondo" {...para(`/p/${p.slug}`, sair)} aria-label={`Escolher ${p.nome}`}><Icone n="depois" /></a> : <button type="button" className="redondo" onClick={() => comprar(p, v)} aria-label={`Pôr ${p.nome} na sacola`}><Icone n="mais" /></button>}</div>;
}
