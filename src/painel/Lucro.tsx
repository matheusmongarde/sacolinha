import { useState } from 'react';
import type { Custos, Lucro, Pedido } from '../modelo';
import { api, dinheiro, para } from '../util';
import { Dinheiro } from './Dinheiro';
import { Reais, usePainel } from './comum';

const LINHAS: [keyof Omit<Lucro, 'falta' | 'estimado' | 'venda' | 'sobra'>, string][] = [['produtos', 'Custo dos produtos'], ['taxa', 'Taxa do pagamento'], ['frete', 'Entrega'], ['volta', 'Etiqueta de volta'], ['credito', 'Crédito que você deu'], ['embalagem', 'Embalagem'], ['imposto', 'Imposto']];
const margem = (l: { venda: number; sobra: number }) => (l.venda > 0 ? `${Math.round((l.sobra / l.venda) * 100)}% da venda` : '');

/** No pedido: o que sobrou desta venda, e por quê. */
export function LucroDoPedido({ p }: { p: Pedido }) {
  const { tentar } = usePainel(); const [custo, setCusto] = useState<number | null | undefined>(undefined); const l = p.lucro; if (!l || p.teste) return null; const semEtiqueta = p.entrega.endereco && !p.envios?.some((e) => e.preco > 0); const v = custo === undefined ? p.freteCusto ?? null : custo; const falta = l.falta.length > 0;
  return <section className="lu"><header><h3>{l.sobra < 0 ? 'Prejuízo nesta venda' : falta ? 'Sobra até aqui' : p.pago ? 'Sobrou desta venda' : 'Vai sobrar'}</h3><b className={l.sobra < 0 ? 'quente' : ''}><Reais v={l.sobra} /></b><small>{margem(l)}</small></header>
    <dl className="um-conta"><div><dt>Entrou</dt><dd>{dinheiro(l.venda)}</dd></div>{LINHAS.filter(([k]) => l[k] > 0).map(([k, n]) => <div key={k}><dt>{n}{(l.estimado as string[]).includes(k) && ', estimativa'}</dt><dd>−{dinheiro(l[k])}</dd></div>)}</dl>
    {l.falta.includes('custo') && <p className="um-aviso"><span>Falta o custo de um produto, então sobra menos que isso.</span><a {...para('/painel/produtos/estoque')}>Pôr o custo</a></p>}{l.falta.includes('taxa') && <p className="um-aviso"><span>A taxa do pagamento ainda não entrou na conta.</span><a {...para('/painel/configuracoes/custos')}>Dizer a taxa</a></p>}
    {semEtiqueta && <form className="um-devolver" onSubmit={async (e) => { e.preventDefault(); await tentar(() => api('PUT', `/painel/pedidos/${p.numero}/frete`, { custo: v }), 'Guardado'); setCusto(undefined); }}><label>Quanto você pagou na entrega<Dinheiro valor={v} muda={setCusto} placeholder="Se foi outro valor" /></label>{custo !== undefined && custo !== (p.freteCusto ?? null) && <button className="bt">Guardar</button>}</form>}</section>;
}
/** Porcentagem com vírgula, guardada em centésimos: 4,99% é 499. */
const Pct = ({ nome, v, muda, dica }: { nome: string; v: number | null; muda: (v: number | null) => void; dica: string }) => <label>{nome}<span className="pct"><Dinheiro valor={v} muda={muda} placeholder={dica} /></span></label>;
export function CamposCustos({ c, muda }: { c: Custos; muda: (c: Custos) => void }) {
  const t = (k: keyof Custos['taxas'], nome: string, dica: string) => <Pct nome={nome} v={c.taxas[k]} muda={(v) => muda({ ...c, taxas: { ...c.taxas, [k]: v } })} dica={dica} />;
  return <><div className="par"><label>Embalagem de cada pedido<Dinheiro valor={c.embalagem || null} muda={(v) => muda({ ...c, embalagem: v ?? 0 })} placeholder="Nada" /></label><Pct nome="Imposto sobre a venda, por cento" v={c.imposto || null} muda={(v) => muda({ ...c, imposto: v ?? 0 })} dica="Nada" /></div>
    <div className="tres">{t('pix', 'Taxa do Pix, %', '0,99')}{t('cartao', 'Taxa do cartão, %', '4,99')}{t('entrega', 'Taxa da maquininha, %', 'Nada')}</div><p className="dica">Quando o Mercado Pago ou a Stripe dizem quanto cobraram, vale o número deles. Estas taxas entram só enquanto ele não chega. Mudar aqui vale para os próximos pedidos.</p></>;
}
