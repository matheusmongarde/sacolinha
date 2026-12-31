import { useEffect, useRef, useState } from 'react';
import { semJurosAte } from '../../compartilhado/conta.mjs';
import { api, dinheiro, guardado } from '../util';
import type { Pedido } from '../modelo';

type Dados = { token: string; paymentMethodId: string; issuerId: string; installments: string; cardholderEmail?: string };
type Formulario = { getCardFormData: () => Dados; unmount?: () => void };
declare global { interface Window { MercadoPago?: new (chave: string, o: object) => { cardForm: (o: object) => Formulario } } }
let sdk: Promise<void> | null = null;
// O Mercado Pago só roda numa página aberta já no endereço de pagar, e com ele já ligado na loja. Se a aba é de antes disso, a loja abre a página de novo sozinha, uma vez, e volta com o cartão escolhido.
const nasceu = /^\/(fechar$|clube$|pedido\/)/.test(window.location.pathname); const voltou = sessionStorage.getItem('pagar-com'); sessionStorage.removeItem('pagar-com');
export const voltouNoCartao = () => voltou === window.location.pathname;
const reabrir = (aMao = false) => { const [u, q] = (sessionStorage.getItem('cartao-reabriu') ?? '').split('|'); const aqui = window.location.pathname; if (!aMao && u === aqui && Date.now() - Number(q) < 6e4) return false; sessionStorage.setItem('cartao-reabriu', `${aqui}|${Date.now()}`); sessionStorage.setItem('pagar-com', aqui); window.location.reload(); return true; };
const carregar = () => { sdk ??= new Promise<void>((ok, nao) => { const s = document.createElement('script'); s.src = 'https://sdk.mercadopago.com/js/v2'; s.onload = () => ok(); s.onerror = () => { s.remove(); sdk = null; nao(new Error('não carregou')); }; document.head.append(s); }); return sdk; };

/** Cartão pelo Mercado Pago. Número, validade e código são campos dele: não passam pela loja, que só recebe um código de uso único. */
/** O texto que o Mercado Pago manda: "7 parcelas de R$ 58,38 (R$ 408,64)". */
const comJuros = (t: string) => t.match(/(R\$\s?[\d.,]+)\s*\((R\$\s?[\d.,]+)\)/);
export function Cartao({ publica, total, indo, pagar, rotulo, antes, tetos, dela, regras, escolheu, semBotao = false }: { regras?: { parcelas: number; parcelaMin: number }; escolheu?: (total: number) => void; dela?: { email: string; documento: string }; tetos?: Record<string, number>; antes?: () => void; semBotao?: boolean; rotulo?: string; publica: string; total: number; indo: boolean; pagar: (c: { token: string; parcelas: number; bandeira: string; emissor: string; email: string; semJuros: boolean }) => void }) {
  const ate = regras ? semJurosAte(total, regras) : 1; const semJuros = useRef(ate); semJuros.current = ate; const disse = useRef(escolheu); disse.current = escolheu;
  const [pronto, setPronto] = useState(false); const [erro, setErro] = useState(''); const [parcelas, setParcelas] = useState<{ v: string; t: string }[]>([]); const [escolhida, setEscolhida] = useState(''); const [cpf, setCpf] = useState<string | null>(null); const [quem] = useState(() => guardado('quem', { nome: '', email: '', documento: '' }));
  const [falhou, setFalhou] = useState(false); const guarda = useRef(antes); guarda.current = antes;
  const sel = useRef<HTMLSelectElement>(null); const vai = useRef(pagar); vai.current = pagar; const oForm = useRef<Formulario | null>(null); const [banco, setBanco] = useState('');
  useEffect(() => {
    let vivo = true; let f: Formulario | null = null; let abriu = false;
    const naoAbriu = () => { if (!vivo || abriu) return; guarda.current?.(); if (!reabrir()) { setFalhou(true); setErro('O pagamento com cartão não abriu agora.'); } };
    if (!nasceu) { naoAbriu(); return () => { vivo = false; }; } const demora = setTimeout(naoAbriu, 15000);
    // As parcelas chegam num campo que o Mercado Pago preenche; daqui elas viram a lista da loja.
    const olho = new MutationObserver(() => { const s = sel.current; if (!s) return; setParcelas([...s.options].filter((o) => Number(o.value) > 0).map((o) => ({ v: o.value, t: o.text }))); setEscolhida(s.value); try { const d = oForm.current?.getCardFormData(); setBanco(`${d?.paymentMethodId ?? ''}|${d?.issuerId ?? ''}`); } catch { /* ainda sem número */ } }); if (sel.current) olho.observe(sel.current, { childList: true, subtree: true });
    carregar().then(() => {
      if (!vivo || !window.MercadoPago) return; const c = (id: string, placeholder = '') => ({ id: `mp-${id}`, placeholder });
      f = oForm.current = new window.MercadoPago(publica, { locale: 'pt-BR' }).cardForm({ amount: String(total / 100), iframe: true, form: { id: 'mp-form', cardNumber: c('numero', '0000 0000 0000 0000'), expirationDate: c('validade', 'MM/AA'), securityCode: c('codigo', 'CVV'), cardholderName: c('nome'), issuer: c('emissor'), installments: c('parcelas'), identificationType: c('tipo'), identificationNumber: c('documento'), cardholderEmail: c('email') },
        callbacks: { onFormMounted: (e: unknown) => { if (!vivo) return; if (e) { naoAbriu(); return; } abriu = true; clearTimeout(demora); setFalhou(false); setErro(''); setPronto(true); }, onError: () => vivo && abriu && setErro('Confira os dados do cartão.'),
          onSubmit: (e: Event) => { e.preventDefault(); const d = f!.getCardFormData(); if (!d.token) { setErro('Confira os dados do cartão.'); return; } setErro(''); vai.current({ token: d.token, parcelas: Number(d.installments) || 1, bandeira: d.paymentMethodId, emissor: d.issuerId ?? '', email: d.cardholderEmail ?? '', semJuros: Number(d.installments) > 1 && Number(d.installments) <= semJuros.current }); } } });
    }).catch(naoAbriu);
    return () => { vivo = false; clearTimeout(demora); olho.disconnect(); try { f?.unmount?.(); } catch { /* o formulário já saiu da tela */ } };
  }, [publica, total]);
  // Só mostra as parcelas que o Mercado Pago aceita de verdade para este banco.
  const teto = tetos?.[banco] ?? 99; const cabem = parcelas.filter((o) => Number(o.v) <= teto); const escolher = (v: string) => { const s = sel.current; if (!s) return; s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); setEscolhida(v); };
  useEffect(() => { if (cabem.length && Number(escolhida) > teto) escolher(cabem[cabem.length - 1].v); }); // eslint-disable-line react-hooks/exhaustive-deps
  const daVez = cabem.find((o) => o.v === escolhida); const paga = daVez && Number(daVez.v) > ate ? Math.round(Number(comJuros(daVez.t)?.[2].replace(/[^\d,]/g, '').replace(',', '.') ?? 0) * 100) || total : total; useEffect(() => { disse.current?.(paga); }, [paga]); useEffect(() => () => disse.current?.(0), []);
  return <form id="mp-form" className="ct" aria-busy={!pronto && !falhou}><div className="campos endereco">
    <div className="ct-campo p4"><span>Número do cartão</span><div id="mp-numero" /></div><div className="ct-campo p2"><span>Validade</span><div id="mp-validade" /></div>
    <label className="p4">Nome escrito no cartão<input id="mp-nome" defaultValue={quem.nome} required autoComplete="cc-name" /></label><div className="ct-campo p2"><span>Código</span><div id="mp-codigo" /></div>
    <label className={dela ? 'p6' : 'p3'}>CPF do dono do cartão<input id="mp-documento" value={cpf ?? (dela ?? quem).documento?.replace(/\D/g, '') ?? ''} onChange={(e) => setCpf(e.target.value)} required inputMode="numeric" /></label>{dela ? <input id="mp-email" type="email" value={dela.email} readOnly hidden /> : <label className="p3">E-mail<input id="mp-email" type="email" defaultValue={quem.email} required /></label>}</div>
    <div hidden><select id="mp-emissor" aria-hidden="true" tabIndex={-1} /><select id="mp-tipo" aria-hidden="true" tabIndex={-1} /><select id="mp-parcelas" ref={sel} aria-hidden="true" tabIndex={-1} /></div>
    {!rotulo && cabem.length > 0 && <div className="cartoes ct-vezes" role="radiogroup" aria-label="Em quantas vezes">{cabem.map((o) => <label key={o.v}><input type="radio" name="vezes" checked={o.v === escolhida} onChange={() => escolher(o.v)} /><span>{Number(o.v) === 1 ? <><b>À vista</b><em>{dinheiro(total)}</em></> : Number(o.v) <= ate ? <><b>{o.v}x de {dinheiro(Math.round(total / Number(o.v)))}</b><em className="sem">sem juros</em></> : comJuros(o.t) ? <><b>{o.v}x de {comJuros(o.t)![1]}</b><em>{comJuros(o.t)![2]} com juros</em></> : o.t}</span></label>)}</div>}
    {erro && <p className="erro" role="alert">{erro}</p>}{falhou ? <button type="button" className="botao" onClick={() => { guarda.current?.(); reabrir(true); }}>Tentar de novo</button> : !semBotao && <button className="botao" disabled={!pronto || indo} aria-busy={indo}>{indo ? 'Conferindo com o banco' : pronto ? rotulo ?? 'Pagar' : 'Abrindo'}</button>}</form>;
}

/** O mesmo cartão na demonstração: o dono preenche e vê o caminho inteiro. Nada do que ele escreve sai desta tela. */
export function CartaoDemo({ total, parcelas, indo, pagar, semBotao = false }: { semBotao?: boolean; total: number; parcelas: number; indo: boolean; pagar: (recusa: boolean) => void }) {
  const [n, setN] = useState(''); const [val, setVal] = useState(''); const [cod, setCod] = useState(''); const [vezes, setVezes] = useState(1); const [quem] = useState(() => guardado('quem', { nome: '', documento: '' })); const max = Math.max(1, Math.min(parcelas || 1, Math.floor(total / 500) || 1));
  const so = (t: string, q: number) => t.replace(/\D/g, '').slice(0, q);
  return <form id="mp-form" className="ct" onSubmit={(e) => { e.preventDefault(); if (!indo) pagar(n.replace(/\D/g, '').endsWith('0002')); }}><div className="campos endereco">
    <label className="p4">Número do cartão<input value={n} onChange={(e) => setN(so(e.target.value, 16).replace(/(\d{4})(?=\d)/g, '$1 '))} required minLength={19} inputMode="numeric" autoComplete="off" placeholder="0000 0000 0000 0000" /></label><label className="p2">Validade<input value={val} onChange={(e) => setVal(so(e.target.value, 4).replace(/^(\d{2})(\d)/, '$1/$2'))} required minLength={5} inputMode="numeric" autoComplete="off" placeholder="MM/AA" /></label>
    <label className="p4">Nome escrito no cartão<input defaultValue={quem.nome} required autoComplete="off" /></label><label className="p2">Código<input value={cod} onChange={(e) => setCod(so(e.target.value, 4))} required minLength={3} inputMode="numeric" autoComplete="off" placeholder="CVV" /></label></div>
    {max > 1 && <div className="ct-parcelas" role="group" aria-label="Em quantas vezes">{Array.from({ length: max }, (_, i) => i + 1).map((x) => <button key={x} type="button" aria-pressed={x === vezes} onClick={() => setVezes(x)}><b>{x}x</b>{dinheiro(Math.round(total / x))}</button>)}</div>}
    <p className="ct-demo">Demonstração, só você vê. Escreva qualquer número. Com final 0002, o banco recusa.</p>
    {!semBotao && <button className="botao" disabled={indo}>{indo ? 'Conferindo com o banco' : `Pagar ${dinheiro(total)}`}</button>}</form>;
}
/** Cobra e, na demonstração, faz o papel do banco. */
export async function cobrar(codigo: string, meio: string, { cartao, recusa }: { cartao?: object; recusa?: boolean } = {}) {
  const p = await api<Pedido>('POST', `/pedidos/${codigo}/pagar`, { meio, cartao }); if (recusa === undefined || p.cobranca?.conexao !== 'demonstracao') return p;
  await api('POST', `/painel/demonstracao/${codigo}`, { resultado: recusa ? 'recusado' : 'pago' }); return api<Pedido>('GET', `/pedidos/${codigo}`);
}
