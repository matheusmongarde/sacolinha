import { iniciais } from './comum';

export type Colega = { k: string; nome: string; cargo: string; cor: string | null };
export const Rosto = ({ nome, cor, apagado = false }: { nome: string; cor: string | null; apagado?: boolean }) => <i className={`rosto ${apagado ? 'apagado' : ''}`} style={cor ? { background: cor, color: '#fff' } : undefined} title={nome}>{iniciais(nome)}</i>;
/** Vários rostos encostados. Quem não coube vira um número. */
export const Rostos = ({ l, max = 4 }: { l: { k: string; nome: string; cor: string | null }[]; max?: number }) => <span className="eqp-rostos" aria-label={l.map((p) => p.nome).join(', ')}>{l.slice(0, max).map((p) => <Rosto key={p.k} nome={p.nome} cor={p.cor} />)}{l.length > max && <i className="rosto">+{l.length - max}</i>}</span>;
export const primeiro = (n: string) => n.split(' ')[0];
/** Ana, Bruno e Carla. */
export const emLinha = (l: string[]) => (l.length < 2 ? l[0] ?? '' : `${l.slice(0, -1).join(', ')} e ${l.at(-1)}`);
/** Marcar gente numa lista curta, com todo mundo de uma vez. */
export function Escalar({ l, tem, muda }: { l: Colega[]; tem: string[]; muda: (v: string[]) => void }) {
  const todos = l.length > 0 && l.every((p) => tem.includes(p.k));
  return <div className="eqp-escalar">{l.length > 2 && <button type="button" aria-pressed={todos} onClick={() => muda(todos ? [] : l.map((p) => p.k))}>Todo mundo</button>}{l.map((p) => <button key={p.k} type="button" aria-pressed={tem.includes(p.k)} onClick={() => muda(tem.includes(p.k) ? tem.filter((x) => x !== p.k) : [...tem, p.k])}><Rosto nome={p.nome} cor={p.cor} />{p.nome}</button>)}</div>;
}
