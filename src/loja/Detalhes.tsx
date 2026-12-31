import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { escolhaDoGuia, igual } from '../../compartilhado/medidas.mjs';
import type { Foto, Guia, Loja, Produto } from '../modelo';
import { comDia, dinheiro, para } from '../util';
import { FotoProduto, Icone } from './comum';
import { diaDe } from './Frete';
import { letra } from './letra';

type Escolhe = { p: Produto; valores: string[]; muda: (v: string[]) => void };
/** A tabela de tamanhos. A linha do tamanho escolhido fica marcada, e tocar em outra troca o tamanho. */
export function TabelaGuia({ g, p, valores, muda, fim }: { g: Guia; fim?: () => void } & Escolhe) {
  const o = escolhaDoGuia(g, p.opcoes); const troca = (nome: string) => { const v = o >= 0 ? p.opcoes[o].valores.find((x) => igual(x.nome, nome))?.nome : undefined; const novo = v && valores.map((x, i) => (i === o ? v : x)); return novo && p.variantes.some((x) => x.valores.join('|') === novo.join('|')) ? novo : null; };
  return <div className="gm"><div className="gm-rola"><table><thead><tr>{g.colunas.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead><tbody>{g.linhas.map((l) => { const novo = troca(l[0]); const esta = o >= 0 && igual(valores[o] ?? '', l[0]); return <tr key={l[0]} className={`${esta ? 'esta' : ''} ${novo ? 'pode' : ''}`} onClick={() => { if (novo) { muda(novo); fim?.(); } }}><th scope="row">{novo ? <button type="button" aria-pressed={esta} aria-label={`Escolher ${l[0]}`}>{l[0]}</button> : l[0]}</th>{l.slice(1).map((x, i) => <td key={i}>{x || '–'}</td>)}</tr>; })}</tbody></table></div>{g.dica && <p>{g.dica}</p>}</div>;
}
/** O link do lado do tamanho abre a tabela por cima, sem tirar a pessoa da compra. */
export function BotaoGuia(x: Escolhe) {
  const d = useRef<HTMLDialogElement>(null); if (!x.p.guia) return null;
  return <><button type="button" className="gm-abre" onClick={() => d.current?.showModal()}><Icone n="regua" t={19} />Guia de medidas</button>
    <dialog ref={d} className="gm-caixa" aria-label="Guia de medidas" onClick={(e) => { if (e.target === d.current) d.current?.close(); }}><div><header><h2>Guia de medidas</h2><button type="button" className="redondo" onClick={() => d.current?.close()} aria-label="Fechar"><Icone n="fechar" /></button></header><TabelaGuia g={x.p.guia} {...x} fim={() => d.current?.close()} /></div></dialog></>;
}
/** Três certezas embaixo do botão, só com o que a loja faz de verdade. */
export function Certezas({ loja }: { loja: Loja }) {
  const g = [...loja.gratis.filter((r) => !r.ufs.length).map((r) => r.minimo), ...loja.entregas.filter((e) => e.endereco && !e.ceps && e.gratisAcima !== null).map((e) => e.gratisAcima!)].sort((a, b) => a - b)[0]; const retira = loja.entregas.some((e) => !e.endereco); const { pix, cartao, entrega } = loja.pagamento;
  const l: ['caminhao' | 'troca' | 'cadeado', string, string][] = [];
  if (g !== undefined) l.push(['caminhao', 'Frete grátis', g ? `a partir de ${dinheiro(g)}` : 'para todo pedido']); else if (retira) l.push(['caminhao', 'Receba ou retire', 'na sua casa ou na loja']);
  l.push(['troca', `${loja.trocas.dias} dias para trocar`, 'depois que chegar']); if (pix || cartao || entrega) l.push(['cadeado', pix && cartao ? 'Pix ou cartão' : pix ? 'Pague no Pix' : cartao ? 'Pague no cartão' : 'Pague ao receber', pix || cartao ? 'pagamento protegido' : 'direto com quem entrega']);
  return <ul className="pg-certezas">{l.map(([i, a, b]) => <li key={i}><Icone n={i} t={24} /><span><b>{a}</b>{b}</span></li>)}</ul>;
}
/** A foto de perto: anda com o mouse, para olhar o acabamento. */
function DePerto({ foto, nome }: { foto: Foto; nome: string }) {
  const r = useRef<HTMLDivElement>(null); const anda = (e: PointerEvent) => { if (e.pointerType !== 'mouse') return; const q = r.current!.getBoundingClientRect(); r.current!.style.setProperty('--ox', `${((e.clientX - q.left) / q.width) * 100}%`); r.current!.style.setProperty('--oy', `${((e.clientY - q.top) / q.height) * 100}%`); };
  return <div ref={r} className="dt-foto" onPointerMove={anda} onPointerLeave={() => { r.current!.style.removeProperty('--ox'); r.current!.style.removeProperty('--oy'); }}><FotoProduto foto={foto} nome={`${nome} de perto`} /></div>;
}
export function Detalhes({ loja, foto, ...x }: { loja: Loja; foto?: Foto } & Escolhe) {
  const { p } = x; const [qual, setQual] = useState(0); const lista = useRef<HTMLDivElement>(null); const material = p.ficha.Material ?? []; const ficha = Object.entries(p.ficha).filter(([k]) => k !== 'Material'); const longa = p.descricao.length > 220;
  const abas: [string, ReactNode][] = [];
  if (p.pontos.length || ficha.length || p.medidas.length || longa) abas.push(['Detalhes', <>{longa && <p className="dt-texto">{p.descricao}</p>}{p.pontos.length > 0 && <ul className="dt-pontos">{p.pontos.map((y) => <li key={y.titulo}><b style={letra(loja.visual.fonte)}>{y.titulo}</b>{y.texto}</li>)}</ul>}{p.medidas.length > 0 && <dl className="pg-medidas">{p.medidas.map((m) => <div key={m.valor + m.nome}><dt>{m.valor}</dt><dd>{m.nome}</dd></div>)}</dl>}{ficha.length > 0 && <dl className="dt-ficha">{ficha.map(([k, l]) => <div key={k}><dt>{k}</dt><dd>{l.join(', ')}</dd></div>)}</dl>}</>]);
  if (p.guia) abas.push(['Medidas', <TabelaGuia g={p.guia} {...x} />]);
  if (material.length || p.cuidados) abas.push(['Material e cuidados', <>{material.length > 0 && <p className="dt-material" style={letra(loja.visual.fonte)}>{material.join(' e ')}</p>}{p.cuidados && <p className="dt-texto">{p.cuidados}</p>}</>]);
  abas.push(['Entrega e trocas', <><ul className="pg-entregas">{loja.entregas.map((e) => comDia(loja, e, p.preparo ?? 0)).map((e) => <li key={e.id}><span>{e.nome}{diaDe(e) && <small>{diaDe(e)}</small>}</span><b>{e.preco ? dinheiro(e.preco) : 'Grátis'}</b></li>)}</ul>{loja.cotar && <p className="dt-texto">Para outras cidades, escreva o seu CEP ali em cima e veja o preço e o dia.</p>}<ul className="dt-trocas"><li><b>{loja.trocas.dias} dias</b>para trocar ou devolver</li><li><b>{loja.trocas.defeito} dias</b>se vier com defeito</li></ul><a className="pg-zap" {...para('/trocas')}>Como funciona a troca</a></>]);
  const i = Math.min(qual, abas.length - 1); const tecla = (e: KeyboardEvent) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); const n = (i + d + abas.length) % abas.length; setQual(n); (lista.current?.children[n] as HTMLElement).focus(); };
  return <section className={`dt ${foto ? '' : 'so'}`} aria-label="Sobre o produto"><div className="dt-lado"><div ref={lista} className="dt-abas" role="tablist" onKeyDown={tecla}>{abas.map(([n], k) => <button key={n} type="button" role="tab" id={`aba-${k}`} aria-selected={k === i} aria-controls="aba-dentro" tabIndex={k === i ? 0 : -1} onClick={(e) => { setQual(k); e.currentTarget.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }}>{n}</button>)}</div>
    <div key={i} id="aba-dentro" className="dt-dentro" role="tabpanel" aria-labelledby={`aba-${i}`}>{abas[i][1]}</div></div>{foto && <DePerto key={foto.arquivo} foto={foto} nome={p.nome} />}</section>;
}
