import type { ReactNode } from 'react';
import type { Produto } from '../modelo';
import { existe, temEstoque, trocar } from '../util';

/** Cor vira bolinha, o resto vira botão. O que acabou aparece riscado. Com `acabados`, dá para escolher mesmo assim: é como se pede o aviso de quando chegar. */
export function Escolhas({ produto: p, valores, muda, rotulos = false, acabados = false, guia, ondeGuia = -1 }: { guia?: ReactNode; ondeGuia?: number; produto: Produto; valores: string[]; muda: (v: string[]) => void; rotulos?: boolean; acabados?: boolean }) {
  if (!p.opcoes.length) return null;
  return <div className={`escolhas ${rotulos ? 'com-rotulo' : ''}`}>{p.opcoes.map((o, i) => <div key={o.nome} role="group" aria-label={o.nome}>
    {rotulos && <div className="es-topo"><b>{o.nome}<span>{valores[i]}</span></b>{i === ondeGuia && guia}</div>}
    <div className="ops">{o.valores.map((v) => {
      const certa = acabados ? p.variantes.find((x) => x.valores.every((y, j) => y === (j === i ? v.nome : valores[j]))) : undefined; const tem = certa ? temEstoque(certa) : existe(p, i, v.nome); const pode = acabados ? p.variantes.some((x) => x.valores[i] === v.nome) : tem;
      return <button key={v.nome} type="button" className={`${v.cor ? 'cor' : v.nome.length <= 3 ? 'op bola' : 'op'} ${tem ? '' : 'acabou'}`} style={v.cor ? { background: v.cor } : undefined} aria-pressed={valores[i] === v.nome} disabled={!pode} title={tem ? v.nome : `${v.nome}: acabou`} onClick={() => muda(certa?.valores ?? trocar(p, valores, i, v.nome))}>{v.cor ? <span className="so-leitor">{v.nome}</span> : v.nome}</button>;
    })}</div>
  </div>)}</div>;
}
