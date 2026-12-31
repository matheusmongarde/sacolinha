import { useEffect, useRef, useState } from 'react';
import { quaseGratis } from '../../compartilhado/frete.mjs';
import { horaEscrita, quando } from '../../compartilhado/prazo.mjs';
import type { Cotacao, Loja, Oferta } from '../modelo';
import { api, dinheiro, guardado, guardar } from '../util';

export const cepEscrito = (t: string) => t.replace(/\D/g, '').slice(0, 8).replace(/^(\d{5})(\d)/, '$1-$2');
type Item = { variante: number; quantidade: number };
/** Os jeitos de entregar para este CEP e esta sacola. Pergunta de novo quando algo muda, e só a última resposta vale. */
export function useFrete(cep: string, itens: Item[], quem: { email?: string; documento?: string } = {}, vez = 0) {
  const [r, setR] = useState<Cotacao | null>(null); const [indo, setIndo] = useState(false); const [erro, setErro] = useState(''); const c = cep.replace(/\D/g, ''); const chave = JSON.stringify([c.length === 8 ? c : '', itens, quem.email, quem.documento, vez]);
  useEffect(() => { if (!itens.length) return undefined; let vivo = true; setIndo(true); setErro(''); const t = setTimeout(() => api<Cotacao>('POST', '/frete', { cep: c, itens, ...quem }).then((x) => { if (vivo) { setR(x); setIndo(false); } }, (e) => { if (vivo) { setErro(e.message); setIndo(false); } }), 250); return () => { vivo = false; clearTimeout(t); }; }, [chave]); // eslint-disable-line react-hooks/exhaustive-deps
  return { r, indo, erro };
}
/** Em que dia chega. Quando a loja não disse, fica o prazo que ela escreveu. */
export const diaDe = (o: { id: string; prazo: string; endereco: boolean; chega?: string }) => (o.chega ? `${quando(o.chega, o.endereco)}${o.prazo && !o.id.startsWith('frete-') ? `, ${o.prazo}` : ''}` : o.prazo);
export const AteQueHoras = ({ l }: { l: { ate?: string | null }[] }) => { const a = l.find((o) => o.ate)?.ate; return a ? <p>Pedindo até as {horaEscrita(a)} de hoje.</p> : null; };
export const Preco = ({ o }: { o: Oferta }) => <b className="fr-preco">{o.cheio > o.preco && <s>{dinheiro(o.cheio)}</s>}{o.preco ? dinheiro(o.preco) : 'Grátis'}</b>;

/** Na página do produto: escreve o CEP e vê quanto custa e quando chega. O CEP fica guardado para o resto da compra. */
export function CalcularFrete({ itens }: { itens: Item[] }) {
  const [cep, setCep] = useState(() => guardado('cep', '')); const pronto = cep.replace(/\D/g, '').length === 8; const { r, indo, erro } = useFrete(cep, pronto ? itens : []);
  return <section className="fr-calc"><label>Quanto custa e quando chega<input value={cep} inputMode="numeric" autoComplete="postal-code" placeholder="Seu CEP" onChange={(e) => { const c = cepEscrito(e.target.value); setCep(c); if (c.length === 9) guardar('cep', c); }} /></label>
    {pronto && <div aria-live="polite" aria-busy={indo}>{erro ? <p>{erro}</p> : r && <><ul className={indo ? 'indo' : ''}>{r.opcoes.map((o) => <li key={o.id}><span>{o.nome}{diaDe(o) && <small>{diaDe(o)}</small>}</span><Preco o={o} /></li>)}</ul><AteQueHoras l={r.opcoes} />{r.falhou && <p>As transportadoras não responderam agora. Tente de novo daqui a pouco.</p>}{!r.falhou && !r.opcoes.some((o) => o.endereco) && <p>Ainda não entregamos neste CEP.</p>}{r.quase && r.quase.falta > 0 && <p>Com mais {dinheiro(r.quase.falta)}, o frete sai grátis.</p>}{r.primeira && <p>Na primeira compra, o frete é por nossa conta.</p>}{r.demonstracao && <p>Demonstração: só você vê estes preços.</p>}</>}</div>}</section>;
}
/** Na sacola: quanto falta para o frete grátis. */
export function FaltaGratis({ loja, sub, socio = false }: { loja: Loja; sub: number; socio?: boolean }) {
  const doClube = socio && loja.clube?.frete.liga && loja.clube.frete.teto === null ? loja.clube.frete.minimo : null;
  const regras = [...(doClube ? [{ minimo: doClube, ufs: [] as string[] }] : []), ...loja.gratis, ...loja.entregas.flatMap((e) => (e.gratisAcima && !e.ceps && e.area !== 'cidade' ? [{ minimo: e.gratisAcima, ufs: [] as string[] }] : []))]; const q = quaseGratis(regras, { subtotal: sub, cep: guardado('cep', '') }) as { falta: number; minimo: number } | null; const antes = useRef(0); const parte = q ? Math.min(1, sub / q.minimo) : 0; useEffect(() => { antes.current = parte; });
  if (doClube === 0) return <div className="fr-falta ok"><p><b>Frete grátis pelo clube</b></p></div>;
  if (!q) return null; return <div className={`fr-falta ${q.falta ? '' : 'ok'}`}><p>{q.falta ? <>Faltam <b>{dinheiro(q.falta)}</b> para o frete grátis</> : <b>Você ganhou frete grátis</b>}</p><i><i style={{ transform: `scaleX(${parte})` }} /></i></div>;
}
