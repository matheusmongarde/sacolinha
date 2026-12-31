import { useEffect, useRef } from 'react';
import { EmVezes } from './Valor';
import type { Loja, Produto, Variante } from '../modelo';
import { dinheiro, fotoDa, para, precoDa } from '../util';
import { NoClube } from './Clube';
import { FaltaPeca, juntoDa, LinhasJunto } from './Junto';
import { FaltaGratis } from './Frete';
import { Quantos } from './Quantos';
import { FotoProduto, fundoDa, Icone } from './comum';

export type Item = { variante: number; quantidade: number };
export type Linha = { p: Produto; v: Variante; quantidade: number };
export const somar = (l: Linha[]) => l.reduce((s, i) => s + precoDa(i.p, i.v) * i.quantidade, 0);

export function Linhas({ sacola, quantidade }: { sacola: Linha[]; quantidade: (id: number, q: number) => void }) {
  return <ul className="linhas">{sacola.map(({ p, v, quantidade: q }) => { const f = fotoDa(p, v.valores); return <li key={v.id}>
    <span className="mini" style={fundoDa(f)}><FotoProduto foto={f} nome="" /></span>
    <div><b>{p.nome}</b>{v.valores.length > 0 && <span>{v.valores.join(', ')}</span>}<span className="l-pe"><Quantos q={q} max={v.estoque ?? 999} nome={p.nome} muda={(x) => quantidade(v.id, x)} /><b>{dinheiro(precoDa(p, v) * q)}</b></span></div>
  </li>; })}</ul>;
}

export function Sacola({ aberta, fechar, sacola, quantidade, podeComprar, minimo, loja, socio, produtos, comprar }: { produtos: Produto[]; comprar: (p: Produto, v: Variante) => void; loja: Loja; socio: boolean; aberta: boolean; fechar: () => void; sacola: Linha[]; quantidade: (id: number, q: number) => void; podeComprar: boolean; minimo: number }) {
  const d = useRef<HTMLDialogElement>(null); const junto = juntoDa(sacola, loja); const paga = somar(sacola) - junto.total;
  useEffect(() => { const x = d.current!; if (aberta && !x.open) x.showModal(); if (aberta || !x.open) return undefined; x.classList.add('saindo'); const some = () => { x.classList.remove('saindo'); x.close(); }; const t = setTimeout(some, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 240); return () => { clearTimeout(t); x.classList.remove('saindo'); }; }, [aberta]);
  return <dialog ref={d} className="sacola" onClose={fechar} onCancel={(e) => { e.preventDefault(); fechar(); }} onClick={(e) => { if (e.target === d.current) fechar(); }} aria-label="Sua sacola">
    <div className="s-dentro"><header><h2>Sua sacola</h2><button type="button" className="redondo" onClick={fechar} aria-label="Fechar"><Icone n="fechar" /></button></header>
      {sacola.length ? <><Linhas sacola={sacola} quantidade={quantidade} /><footer><FaltaPeca loja={loja} sacola={sacola} produtos={produtos} socio={socio} comprar={comprar} sair={fechar} /><FaltaGratis loja={loja} sub={paga} socio={socio} /><NoClube loja={loja} itens={sacola} socio={socio} /><LinhasJunto l={junto.quais} /><p><span>Produtos</span><b>{junto.total > 0 && <s>{dinheiro(somar(sacola))}</s>}<span key={paga} className="num-muda">{dinheiro(paga)}</span></b></p><EmVezes total={paga} ate />{podeComprar && somar(sacola) < minimo ? <button type="button" className="botao" disabled>Faltam {dinheiro(minimo - somar(sacola))} para o pedido mínimo</button> : podeComprar ? <a className="botao" {...para('/fechar', fechar)}>Fechar pedido</a> : <button type="button" className="botao" disabled>{loja.aberta ? 'Só para ver' : 'A loja está fechada'}</button>}</footer></>
        : <div className="s-vazia"><p>Ainda não tem nada aqui.</p><button type="button" className="botao" onClick={fechar}>Escolher produtos</button></div>}
    </div>
  </dialog>;
}
