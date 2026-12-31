import { useState, type ReactNode } from 'react';
import type { Produto } from '../modelo';
import { dinheiro, menorPreco, sem } from '../util';
import { Buscar, MiniFoto, usePainel } from './comum';

/** Marcar produtos numa lista com foto e busca. `ao`: o que aparece do lado de quem foi marcado. */
export function Pegar({ quais, muda, ao, abre = false }: { quais: number[]; muda: (ids: number[]) => void; ao?: (p: Produto) => ReactNode; abre?: boolean }) {
  const { produtos } = usePainel(); const [q, setQ] = useState(''); const [primeiros] = useState(quais); const pode = produtos.filter((p) => p.situacao === 'ativo' || quais.includes(p.id));
  const l = pode.filter((p) => sem(`${p.nome} ${p.categoria}`).includes(sem(q.trim()))).sort((a, b) => Number(primeiros.includes(b.id)) - Number(primeiros.includes(a.id)));
  return <fieldset className={`pg-lista ${abre ? 'curta' : ''}`}><legend>Produtos <span>{quais.length || ''}</span></legend>{pode.length > 8 && <Buscar valor={q} muda={setQ} dica="Buscar produto" />}<ul>{l.map((p) => { const on = quais.includes(p.id); return <li key={p.id}><label><input type="checkbox" checked={on} onChange={(e) => muda(e.target.checked ? [...quais, p.id] : quais.filter((x) => x !== p.id))} /><MiniFoto f={p.fotos[0]} nome={p.nome} /><b>{p.nome}</b><span>{dinheiro(menorPreco(p).valor)}</span></label>{on && ao?.(p)}</li>; })}</ul></fieldset>;
}
