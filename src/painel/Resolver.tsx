import { useState, type ReactNode } from 'react';
import type { Endereco } from '../modelo';
import { api, dinheiro, para, telefone } from '../util';
import { CamposEndereco, SEM_ENDERECO } from '../loja/Endereco';
import { Ic, Janela, Mini, NaoAbriu, useBusca, usePainel } from './comum';

type Item = { id: number; produto: number | null; nome: string; foto: string | null; fundo: string | null; ncm: string; diz: string; usados: { ncm: string; nome: string; n: number }[] };
type Falta = { o: string; texto: string };
export type Caso = { pedido: number; troca: number | null; nome: string; telefone: string; tipo: 'venda' | 'devolucao'; estado: string; recado: string; ligada: boolean; podeLoja: boolean; falta: Falta[]; mostra: string[]; documento: string; endereco: Endereco | null; itens: Item[]; loja: { cnpj: string; ie: string; origem: Endereco } };
const ncmBonito = (n: string) => n.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1.$2.$3');

/** O NCM pelo nome da coisa: a pessoa escreve "urso de pelúcia" e escolhe, em vez de adivinhar 8 números. */
export function CampoNcm({ valor, muda, nome, usados = [], rotulo = 'NCM' }: { valor: string; muda: (v: string) => void; nome: string; usados?: Item['usados']; rotulo?: string }) {
  const [t, setT] = useState(''); const [abre, setAbre] = useState(false); const n = valor.replace(/\D/g, ''); const cheio = n.length === 8; const { d: sabe } = useBusca<{ ncm: string; nome: string; de: string }[]>(cheio ? `/painel/ncm?q=${n}` : null); const q = t.trim() || nome.trim(); const { d } = useBusca<{ ncm: string; nome: string; de: string }[]>(abre && q ? `/painel/ncm?q=${encodeURIComponent(q)}` : null);
  const escolhe = (v: string) => { muda(v); setT(''); setAbre(false); }; const atual = cheio ? sabe?.find((x) => x.ncm === n) : null;
  return <div className="ncm"><label>{rotulo}<input value={abre ? t : ncmBonito(n)} placeholder={abre && n ? ncmBonito(n) : 'O que é o produto, ou os 8 números'} onFocus={() => setAbre(true)} onBlur={(e) => { if (!e.relatedTarget || !e.currentTarget.closest('.ncm')!.contains(e.relatedTarget)) setAbre(false); }} onChange={(e) => { const v = e.target.value; setT(v); const x = v.replace(/[.\s]/g, ''); if (/^\d{8}$/.test(x)) escolhe(x); }} /></label>
    {!abre && atual && <small>{[atual.nome, atual.de].filter(Boolean).join(', em ')}</small>}{!abre && cheio && sabe && !atual && <small className="quente">Esse número não está na tabela da Receita.</small>}
    {abre && <ul>{!t && usados.map((x) => <li key={`u${x.ncm}`}><button type="button" onPointerDown={(e) => e.preventDefault()} onClick={() => escolhe(x.ncm)}><b>{ncmBonito(x.ncm)}</b><span>{x.nome}<small>Você já usa em {x.n} {x.n === 1 ? 'produto parecido' : 'produtos parecidos'}</small></span></button></li>)}{d?.filter((x) => t || !usados.some((u) => u.ncm === x.ncm)).map((x) => <li key={x.ncm}><button type="button" onPointerDown={(e) => e.preventDefault()} onClick={() => escolhe(x.ncm)}><b>{ncmBonito(x.ncm)}</b><span>{x.nome}{x.de && <small>{x.de}</small>}</span></button></li>)}{d && !d.length && !(usados.length && !t) && <li className="quieto-t">Nada com esse nome. Tente a palavra mais simples, como "caneca".</li>}</ul>}</div>;
}

/** Tudo o que trava a nota, numa janela só. Guardar já manda a nota. */
export function ResolverNota({ pedido, troca = null, fechar }: { pedido: number; troca?: number | null; fechar: () => void }) {
  const { d, erro, denovo } = useBusca<Caso>(`/painel/notas/resolver/${pedido}${troca ? `?troca=${troca}` : ''}`); const [c] = useState<{ v: Caso | null }>({ v: null }); if (d && !c.v) c.v = d;
  return <Janela nome={c.v ? `Nota de ${c.v.nome}` : 'Nota fiscal'} fechar={fechar} larga>{c.v ? <Campos c={c.v} fechar={fechar} /> : erro && <NaoAbriu erro={erro} denovo={denovo} />}</Janela>;
}
function Campos({ c, fechar }: { c: Caso; fechar: () => void }) {
  const { loja, tentar, avisar } = usePainel(); const [doc, setDoc] = useState(c.documento); const [end, setEnd] = useState<Endereco>(c.endereco ?? SEM_ENDERECO); const [ncm, setNcm] = useState<Record<number, string>>({}); const [l, setL] = useState(c.loja); const [indo, setIndo] = useState(false);
  const m = (k: string) => c.mostra.includes(k); const daLoja = ['loja', 'ie', 'origem'].filter(m); const outras = c.falta.filter((f) => f.o === 'venda'); const nada = !c.mostra.length; const primeiro = c.nome.split(' ')[0];
  const manda = async (e: React.FormEvent) => {
    e.preventDefault(); setIndo(true);
    const r = await tentar(() => api<{ saiu: boolean; tambem: number }>('POST', '/painel/notas/arrumar', { pedido: c.pedido, troca: c.troca, ...(m('documento') ? { documento: doc } : {}), ...(m('endereco') ? { endereco: end } : {}), ...(m('ncm') && Object.keys(ncm).length ? { ncm } : {}), ...(daLoja.length && c.podeLoja ? { loja: { ...(m('loja') ? { cnpj: l.cnpj } : {}), ...(m('ie') ? { ie: l.ie } : {}), ...(m('origem') ? { origem: l.origem } : {}) } } : {}) }));
    setIndo(false); if (!r) return; const mais = r.tambem ? `, e mais ${r.tambem} ${r.tambem === 1 ? 'que estava parada' : 'que estavam paradas'} pelo mesmo motivo` : ''; avisar(r.saiu ? `Nota a caminho${mais}` : `Guardado${mais}. Sai quando o certificado chegar`); fechar();
  };
  return <form className="rn campos-p" onSubmit={manda}>
    <p className="quieto-t">{c.tipo === 'venda' ? 'Venda' : 'Devolução'} do pedido <a {...para(`/painel/pedidos/${c.pedido}`)}>{loja.regras.prefixo}{c.pedido}</a></p>
    {c.estado === 'erro' && <p className="um-aviso"><span>A Receita recusou. {c.recado}</span></p>}{outras.map((f) => <p key={f.texto} className="um-aviso">{f.texto}</p>)}
    {m('documento') && <label>CPF ou CNPJ de {primeiro}<input inputMode="numeric" required maxLength={20} value={doc} onChange={(e) => setDoc(e.target.value)} placeholder="000.000.000-00" />{c.telefone && <small className="rn-pede">Não tem? <a href={`/api/painel/conversar?telefone=${c.telefone}&texto=${encodeURIComponent(`Oi, ${primeiro}! Para emitir a nota do seu pedido ${loja.regras.prefixo}${c.pedido}, me passa o seu CPF?`)}`} target="_blank" rel="noreferrer">Peça no WhatsApp {telefone(c.telefone)}</a></small>}</label>}
    {m('endereco') && <fieldset><legend>Endereço de {primeiro}</legend><div className="fr-origem"><CamposEndereco end={end} muda={setEnd} /></div></fieldset>}
    {m('ncm') && <fieldset><legend>O que é cada produto</legend><ul className="rn-itens">{c.itens.map((i) => <li key={i.id}><Mini foto={i.foto} fundo={i.fundo} nome={i.nome} /><div><b>{i.nome}</b><CampoNcm valor={ncm[i.id] ?? i.ncm ?? ''} muda={(v) => setNcm({ ...ncm, [i.id]: v })} nome={i.nome} usados={i.usados} /></div></li>)}</ul><p className="dica">Fica guardado no produto e vale para as próximas notas. Na dúvida entre dois, o contador diz qual.</p></fieldset>}
    {daLoja.length > 0 && (c.podeLoja ? <fieldset><legend>Da loja</legend><div className="par">{m('loja') && <label>CNPJ<input required inputMode="numeric" maxLength={20} value={l.cnpj} onChange={(e) => setL({ ...l, cnpj: e.target.value })} placeholder="00.000.000/0000-00" /></label>}{m('ie') && <label>Inscrição estadual<input required maxLength={20} value={l.ie} onChange={(e) => setL({ ...l, ie: e.target.value })} placeholder="Está no cartão da empresa" /></label>}</div>{m('origem') && <><p className="rotulo">De onde a loja envia</p><div className="fr-origem"><CamposEndereco end={l.origem} muda={(f) => setL((x) => ({ ...x, origem: f(x.origem) }))} /></div></>}<p className="dica">Preenche uma vez só. Vale para todas as notas.</p></fieldset> : <p className="um-aviso">Falta {c.falta.filter((f) => daLoja.includes(f.o)).map((f) => f.texto).join(' e ')}. Quem cuida das Configurações da loja precisa preencher.</p>)}
    {nada && !outras.length && c.estado !== 'erro' && <p>{c.ligada ? 'Está tudo preenchido.' : 'Os dados desta venda estão completos.'}</p>}
    {!c.ligada && <p className="um-aviso"><span>Falta também o certificado A1 da empresa. Tudo fica guardado, e a nota sai quando ele chegar.</span><a {...para('/painel/configuracoes/conexoes')}>Conectar</a></p>}
    <button className="bt forte" disabled={indo || outras.length > 0 || (daLoja.length > 0 && !c.podeLoja)}>{indo ? 'Enviando' : c.ligada ? (c.estado === 'erro' ? 'Emitir de novo' : 'Emitir a nota') : nada && !outras.length ? 'Deixar pronta' : 'Guardar'}</button></form>;
}
/** Emitir sem abrir nada quando está tudo certo; faltou algo, a janela abre já no que falta. */
export function useEmitir() {
  const { tentar } = usePainel(); const [abre, setAbre] = useState<{ pedido: number; troca: number | null } | null>(null); const [indo, setIndo] = useState<number | null>(null);
  const emitir = async (pedido: number, troca: number | null = null) => { setIndo(pedido); const c = await tentar(() => api<Caso>('GET', `/painel/notas/resolver/${pedido}${troca ? `?troca=${troca}` : ''}`)); if (c && c.ligada && !c.falta.length && c.estado !== 'erro') await tentar(() => api('POST', '/painel/notas/arrumar', { pedido, troca }), 'Nota a caminho'); else if (c) setAbre({ pedido, troca }); setIndo(null); };
  const janela: ReactNode = abre && <ResolverNota {...abre} fechar={() => setAbre(null)} />; return { emitir, indo, janela, abrir: (pedido: number, troca: number | null = null) => setAbre({ pedido, troca }) };
}

/** Devolução que o serviço de pagamento recusou: tentar outra vez, ou dizer que já devolveu com a própria mão. */
export function ResolverDevolucao({ x, fechar }: { x: { id: number; valor: number; erro: string; nome: string; telefone?: string }; fechar: () => void }) {
  const { tentar } = usePainel(); const [indo, setIndo] = useState(''); const faz = async (o: 'de-novo' | 'por-fora', ok: string) => { setIndo(o); const r = await tentar(() => api('POST', `/painel/devolucoes/${x.id}/${o}`), ok); setIndo(''); if (r) fechar(); }; const p = x.nome.split(' ')[0];
  return <Janela nome={`${dinheiro(x.valor)} para ${x.nome}`} fechar={fechar}><div className="rn"><p className="um-aviso"><span>{x.erro || 'O serviço de pagamento recusou.'}</span></p>
    <button type="button" className="rn-op" disabled={!!indo} onClick={() => faz('de-novo', 'Devolvido')}><Ic n="voltar" /><span><b>{indo === 'de-novo' ? 'Tentando' : 'Tentar de novo'}</b><small>Volta pelo mesmo lugar em que {p} pagou</small></span></button>
    <button type="button" className="rn-op" disabled={!!indo} onClick={() => faz('por-fora', 'Anotado')}><Ic n="certo" /><span><b>Já devolvi por fora</b><small>Você fez um Pix ou entregou o dinheiro. A loja só anota</small></span></button>
    {x.telefone && <a className="rn-op" href={`/api/painel/conversar?telefone=${x.telefone}&texto=${encodeURIComponent(`Oi, ${p}! Preciso devolver ${dinheiro(x.valor)} para você. Me passa a sua chave Pix?`)}`} target="_blank" rel="noreferrer"><Ic n="zap" /><span><b>Pedir a chave Pix</b><small>WhatsApp {telefone(x.telefone)}</small></span></a>}</div></Janela>;
}
