import type { ReactNode } from 'react';
import { semJurosAte } from '../../compartilhado/conta.mjs';
import type { Contato, Custos, Dia, Entrega, Fiscal, LojaDona, Regras } from '../modelo';
import { dinheiro, menorPreco, telefone } from '../util';
import { MiniFoto, Reais, usePainel, usePode } from './comum';

/** O ajuste de um lado e, do outro, o que ele muda de verdade. Acompanha enquanto a pessoa mexe. */
export const Com = ({ nome, ve, children }: { nome: string; ve: ReactNode; children: ReactNode }) => <div className="cf-com"><div>{children}</div><aside aria-label={nome}><h3>{nome}</h3>{ve}</aside></div>;
/** Um produto de verdade da loja, para a conta não ser inventada. */
export const useUm = () => { const { produtos } = usePainel(); const l = produtos.filter((p) => p.situacao === 'ativo'); return [...l].sort((a, b) => (b.vendidos7 ?? 0) - (a.vendidos7 ?? 0))[0] ?? null; };

export function VeContato({ nome, c }: { nome: string; c: Contato }) {
  const l = [c.whatsapp && telefone(c.whatsapp.replace(/\D/g, '')), c.email, c.instagram && `@${c.instagram.replace(/^@/, '')}`, c.endereco].filter(Boolean);
  return <div className="cv cv-rodape"><b>{nome || 'Sua loja'}</b>{l.length ? l.map((x) => <p key={x as string}>{x}</p>) : <p>Sem contato, o cliente não tem com quem falar.</p>}{(c.responsavel || c.documento) && <small>{[c.responsavel, c.documento].filter(Boolean).join(', ')}</small>}</div>;
}
const CURTO = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']; const emHora = (h: string) => Number(h.slice(0, 2)) + Number(h.slice(3)) / 60;
export function VeHorario({ h, fora }: { h: Dia[]; fora: boolean }) {
  const n = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' })); const agora = n.getHours() + n.getMinutes() / 60; const hoje = h.find((d) => d.dia === n.getDay()); const aberta = Boolean(hoje?.aberto && agora >= emHora(hoje.abre) && agora < emHora(hoje.fecha)); const horas = h.reduce((s, d) => s + (d.aberto ? Math.max(0, emHora(d.fecha) - emHora(d.abre)) : 0), 0);
  return <div className="cv"><p className={`cv-estado ${aberta ? 'sim' : ''}`}>{aberta ? `Atendendo até ${hoje!.fecha}` : 'Fechada agora'}</p><p>{aberta ? 'Quem entra agora compra normalmente.' : fora ? 'Quem entra agora compra do mesmo jeito.' : 'Quem entra agora vê a loja, mas não consegue comprar.'}</p>
    <div className="cv-semana">{[1, 2, 3, 4, 5, 6, 0].map((k) => { const d = h.find((x) => x.dia === k)!; return <span key={k} className={k === n.getDay() ? 'hoje' : ''}><i>{d.aberto && <i style={{ top: `${(emHora(d.abre) / 24) * 100}%`, height: `${(Math.max(0, emHora(d.fecha) - emHora(d.abre)) / 24) * 100}%` }} />}</i>{CURTO[k]}</span>; })}</div><small>{Math.round(horas)} horas por semana</small></div>;
}
export function VePedido({ r }: { r: Regras }) {
  const { pedidos } = usePainel(); const n = Math.max(0, ...pedidos.map((p) => p.numero)) + 1; const passos = { completo: ['Separar', 'Embalar', 'Enviar'], separar: ['Separar', 'Enviar'], direto: ['Enviar'] }[r.preparo];
  return <div className="cv"><p className="cv-num">{r.prefixo}{n}</p><ol className="cv-passos"><li>Pago{!!r.expira && <small>em até {r.expira} {r.expira === 1 ? 'hora' : 'horas'}, ou o estoque volta</small>}</li>{passos.map((x) => <li key={x}>{x}</li>)}<li>Entregue</li></ol>{(r.minimo > 0 || r.itens > 0 || r.porDia > 0) && <small>{[r.minimo > 0 && `De ${dinheiro(r.minimo)} para cima`, r.itens > 0 && `até ${r.itens} itens`, r.porDia > 0 && `${r.porDia} pedidos por dia, depois a loja para`].filter(Boolean).join(', ')}</small>}</div>;
}
export function VeEntregas({ l, loja }: { l: Entrega[]; loja: LojaDona }) {
  const p = useUm(); const v = p ? menorPreco(p).valor : 0; const chega = (e: Entrega) => { const d = (e.dias ?? 0) + (loja.frete.dias || 0); return e.dias === null || e.dias === undefined ? e.prazo : [d === 0 ? 'hoje' : d === 1 ? 'em 1 dia' : `em ${d} dias`, e.prazo].filter(Boolean).join(', '); };
  return <div className="cv"><p>{p ? `Sacola de ${dinheiro(v)}` : 'Na hora de fechar'}</p><ul className="cv-entregas">{l.map((e, i) => <li key={e.id} className={i ? '' : 'on'}><i /><span><b>{e.nome || 'Sem nome'}</b><small>{[chega(e), e.endereco && (e.area === 'cidade' ? 'só na sua cidade' : (e.area ?? 'ceps') === 'ceps' && e.ceps && 'só em alguns CEPs')].filter(Boolean).join(', ')}</small></span><b>{!e.preco || (e.gratisAcima !== null && v >= e.gratisAcima) ? 'Grátis' : dinheiro(e.preco)}</b></li>)}</ul></div>;
}
export function VePreco({ r }: { r: Regras }) {
  const p = useUm(); if (!p) return <div className="cv"><p>Coloque um produto para ver o preço dele aqui.</p></div>; const v = menorPreco(p).valor; const pix = v - Math.round((v * r.descontoPix) / 100); const vezes = semJurosAte(v, r);
  return <div className="cv cv-preco"><MiniFoto f={p.fotos[0]} nome={p.nome} /><b>{p.nome}</b><p className="cv-num"><Reais v={v} /></p>{r.descontoPix > 0 && <p><b>{dinheiro(pix)}</b> no Pix</p>}{vezes > 1 && <p><b>{vezes}x de {dinheiro(Math.round(v / vezes))}</b> sem juros</p>}{r.descontoPix > 0 && <small>Cada venda no Pix sai {dinheiro(v - pix)} mais barata</small>}</div>;
}
export function VeCustos({ c }: { c: Custos }) {
  const { faz } = usePode(); const p = useUm(); if (!p) return <div className="cv"><p>Coloque um produto para ver a conta aqui.</p></div>; const v = menorPreco(p).valor; const pc = (x: number | null) => Math.round((v * (x ?? 0)) / 10000);
  const l = ([['O produto', faz('lucro') ? p.custo ?? 0 : 0], ['Taxa do cartão', pc(c.taxas.cartao)], ['Imposto', pc(c.imposto)], ['Embalagem', c.embalagem]] as [string, number][]).filter(([, n]) => n > 0); const sobra = v - l.reduce((s, [, n]) => s + n, 0);
  return <div className="cv"><p>{p.nome}, {dinheiro(v)} no cartão</p><div className="cv-barra">{l.map(([n, x]) => <i key={n} style={{ flex: x }} />)}{sobra > 0 && <i className="s" style={{ flex: sobra }} />}</div><dl>{l.map(([n, x]) => <div key={n}><dt>{n}</dt><dd>−{dinheiro(x)}</dd></div>)}<div className="s"><dt>{sobra < 0 ? 'Você perde' : 'Sobra para você'}</dt><dd className={sobra < 0 ? 'quente' : ''}>{dinheiro(Math.abs(sobra))}</dd></div></dl>{!p.custo && <small>Falta o custo deste produto na conta</small>}</div>;
}
export const VeTrocas = ({ t }: { t: LojaDona['trocas'] }) => <div className="cv cv-trocas"><p><b>{t.dias || 7} dias</b>para trocar ou devolver</p><p><b>{t.defeito || 90} dias</b>se veio com defeito</p>{t.bonus > 0 && <p><b>{t.bonus}% a mais</b>em crédito: quem devolve {dinheiro(20000)} fica com {dinheiro(20000 + 200 * t.bonus)}</p>}<small>{t.sozinha ? 'A etiqueta sai na hora, sem passar por você' : 'Você aprova cada pedido'}</small></div>;
export function VeNota({ f }: { f: Fiscal }) {
  const { loja } = usePainel(); const p = useUm();
  return <div className="cv cv-nota"><p><b>{loja.contato.responsavel || loja.nome}</b><small>{loja.contato.documento || 'Falta o CNPJ em Dados da loja'}</small></p><p>{f.natureza}<small>CFOP {f.dentro} no estado, {f.fora} fora</small></p>{p && <p className="l"><span>{p.nome}</span><b>{dinheiro(menorPreco(p).valor)}</b></p>}{f.recado && <small>{f.recado}</small>}<small>{{ pago: 'Sai sozinha quando o pedido é pago', enviado: 'Sai sozinha quando o pacote sai', mao: 'Sai quando você mandar' }[f.quando]}</small></div>;
}
