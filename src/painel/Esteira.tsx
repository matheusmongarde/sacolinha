import { useState, type ReactNode } from 'react';
import { para } from '../util';

/** `tarde` são os riscos em coral, sempre as primeiras. */
export type Parada = { k: string; nome: string; n: number; tarde: number; fim: string; diz: (i: number) => string; tom?: 'oco' | 'forte'; u: string };
const CABEM = 120;
/** A loja inteira de uma vez: um risco para cada pedido, na etapa em que ele está. */
export function Esteira({ paradas, diz, lado, nome, ao }: { paradas: Parada[]; diz: ReactNode; lado?: ReactNode; nome: string; ao?: ReactNode }) {
  const [olha, setOlha] = useState<[string, string] | null>(null);
  return <section className="est"><header><div><h2>{diz}</h2>{lado}</div>{ao}</header><nav aria-label={nome}>{paradas.map((x) => {
    const cada = Math.ceil(x.n / CABEM) || 1; const caixas = Array.from({ length: Math.ceil(x.n / cada) }, (_, i) => i * cada); const vendo = olha?.[0] === x.k;
    return <a key={x.k} className={`cartao ${x.tom ? `est-${x.tom}` : ''}`} {...para(x.u)}><b>{x.nome}</b><strong>{x.n}</strong><span className="est-cx" aria-hidden="true" onPointerLeave={() => setOlha(null)}>{caixas.map((i) => <i key={i} className={i < x.tarde ? 'tarde' : ''} onPointerEnter={() => setOlha([x.k, x.diz(i)])} />)}</span><small className={x.tarde && !vendo ? 'quente' : ''}>{vendo ? olha[1] : x.fim}{cada > 1 && !vendo && `, um risco são ${cada}`}</small></a>; })}</nav></section>;
}
