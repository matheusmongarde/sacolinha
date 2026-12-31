import { createContext, useContext, useState } from 'react';
import { semJurosAte } from '../../compartilhado/conta.mjs';
import type { Loja } from '../modelo';
import { dinheiro } from '../util';
import { Icone } from './comum';

/** A loja que está na tela, para o preço saber dizer o Pix e as parcelas em qualquer canto. */
export const LojaDoPreco = createContext<Loja | null>(null);
const parcelaDe = (total: number, n: number) => dinheiro(Math.round(total / n));
export function usePreco(total: number) {
  const l = useContext(LojaDoPreco); if (!l) return { vezes: 1, pix: 0, porCento: 0 };
  const porCento = l.pagamento.pix ? l.regras.descontoPix : 0; return { vezes: l.pagamento.cartao ? semJurosAte(total, l.regras) : 1, pix: porCento ? total - Math.round((total * porCento) / 100) : 0, porCento };
}
export function Reais({ v }: { v: number }) { const [a, b] = dinheiro(v).replace(/^R\$\s*/, '').split(','); return <span className="va-reais"><i>R$</i>{a}<i className="c">,{b}</i></span>; }

/** O preço na página do produto: quanto era, quanto é, e os dois jeitos de pagar melhor. */
export function Valor({ preco, antes }: { preco: number; antes: number | null }) {
  const { vezes, pix, porCento } = usePreco(preco); const [abre, setAbre] = useState(false); const caiu = antes !== null && antes > preco ? Math.round((1 - preco / antes) * 100) : 0;
  return <div className="va">{caiu > 0 && <p className="va-era"><s>{dinheiro(antes!)}</s><em>{caiu}% off</em></p>}<p className="va-num" key={preco}><Reais v={preco} /></p>
    {(pix > 0 || vezes > 1) && <ul className="va-jeitos">
      {vezes > 1 && <li><button type="button" aria-expanded={abre} onClick={() => setAbre(!abre)}><Icone n="cartao" t={22} /><span><b>{vezes}x de {parcelaDe(preco, vezes)}</b> sem juros</span><Icone n="baixo" t={18} /></button>
        {abre && <ol>{Array.from({ length: vezes }, (_, i) => i + 1).map((n) => <li key={n}><b>{n}x</b>{parcelaDe(preco, n)}</li>)}</ol>}</li>}
      {pix > 0 && <li><p><Icone n="pix" t={22} /><span><b>{dinheiro(pix)}</b> no Pix</span><em>{porCento}% a menos</em></p></li>}</ul>}</div>;
}
/** A linha curta: cartão de produto, sacola. */
export function EmVezes({ total, ate = false }: { total: number; ate?: boolean }) { const { vezes } = usePreco(total); return vezes > 1 ? <small className="va-vezes">{ate && 'ou '}{vezes}x de {parcelaDe(total, vezes)} <span>sem juros</span></small> : null; }
