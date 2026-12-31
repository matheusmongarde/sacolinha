import { useEffect, useState } from 'react';
import { semJurosAte } from '../../compartilhado/conta.mjs';
import type { Regras } from '../modelo';
import { api, dinheiro, menorPreco, para } from '../util';
import { useUm } from './ComoFica';
import { Dinheiro } from './Dinheiro';

/** O dono escolhe até quantas vezes, e vê na hora quem paga o juro e quanto custa. */
export function SemJuros({ r, muda }: { r: Regras; muda: (r: Regras) => void }) {
  const p = useUm(); const preco = p ? menorPreco(p).valor : 20000; const [c, setC] = useState<{ quem: string | null; custos: { n: number; sobra: number }[] } | null>(null);
  useEffect(() => { let vivo = true; api<typeof c>('GET', `/painel/conexoes/parcelas?valor=${Math.max(1500, preco)}`).then((x) => vivo && setC(x), () => vivo && setC({ quem: null, custos: [] })); return () => { vivo = false; }; }, [preco]);
  const n = semJurosAte(preco, r); const custo = c?.custos.find((x) => x.n === n);
  return <><div className="sj-lado"><b>Parcelar sem juros até</b><div className="sj" role="group" aria-label="Parcelar sem juros até">{[0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((x) => <button key={x} type="button" aria-pressed={(r.parcelas || 0) === x || (x === 0 && r.parcelas === 1)} onClick={() => muda({ ...r, parcelas: x })}>{x ? `${x}x` : 'Não'}</button>)}</div></div>
    {r.parcelas > 1 && <><label>Menor valor de cada parcela<Dinheiro valor={r.parcelaMin || null} muda={(v) => muda({ ...r, parcelaMin: v ?? 0 })} placeholder="R$ 5,00" /></label>
      {c?.quem === 'mercadopago' && n > 1 && custo && <dl className="sj-conta"><div><dt>Cliente paga</dt><dd>{dinheiro(preco)}</dd><small>{n}x de {dinheiro(Math.round(preco / n))}</small></div><div><dt>O juro que você paga</dt><dd>{dinheiro(preco - custo.sobra)}</dd><small>{Math.round((1 - custo.sobra / preco) * 100)}% da venda</small></div><div><dt>Fica com você</dt><dd>{dinheiro(custo.sobra)}</dd><small>antes da taxa do cartão</small></div></dl>}
      {c && c.quem === 'stripe' && <p className="dica">A Stripe não parcela no Brasil. Para parcelar, <a {...para('/painel/configuracoes/conexoes')}>conecte o Mercado Pago</a>.</p>}{c && (!c.quem || c.quem === 'demonstracao') && <p className="dica">Seus clientes veem isto quando você <a {...para('/painel/configuracoes/conexoes')}>conectar o Mercado Pago</a>.</p>}</>}</>;
}
