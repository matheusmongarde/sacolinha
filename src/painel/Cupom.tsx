import { useState, type ReactNode } from 'react';
import { diaDaqui, diaEscrito } from '../../compartilhado/prazo.mjs';
import { passoDe } from '../../compartilhado/preparo.mjs';
import { CamposEndereco } from '../loja/Endereco';
import type { Pedido } from '../modelo';
import { api, dinheiro, para, telefone } from '../util';
import { semDemo } from './Passo';
import { PAGAR } from './UmPedido';
import { Ic, Janela, Mini, quando, usePainel, usePode } from './comum';

/** Ao lado do trabalho: a compra e a pessoa, sempre no mesmo lugar. */
export const Papel = ({ titulo, data, children }: { titulo: string; data: number; children: ReactNode }) => <aside className="cartao cupom"><header><h2>{titulo}</h2><small>{quando(data)}</small></header>{children}</aside>;
export const ItensDoPapel = ({ itens }: { itens: { nome: string; opcao: ReactNode; foto: string | null; fundo: string | null; quantidade: number; preco: number; faltou?: number }[] }) => {
  const { faz } = usePode(); return <ul>{itens.map((i, k) => <li key={k} className={i.faltou === i.quantidade ? 'saiu' : ''}><Mini foto={i.foto} fundo={i.fundo} nome={i.nome} /><span>{i.quantidade} {i.nome}{i.opcao && <small>{i.opcao}</small>}{!!i.faltou && <small className="quente">{i.faltou === 1 ? 'Faltou 1' : `Faltaram ${i.faltou}`}</small>}</span>{faz('valores') && <span>{dinheiro(i.preco * i.quantidade)}</span>}</li>)}</ul>;
};
export function Pessoa({ nome, fone, email, documento }: { nome: string; fone: string; email?: string | null; documento?: string | null }) {
  const { ve } = usePode(); const d = documento ?? '';
  return <section>{fone && ve('clientes') ? <a className="cupom-nome" {...para(`/painel/clientes/${fone}`)}>{nome}<Ic n="depois" t={15} /></a> : <b className="cupom-nome">{nome}</b>}{fone && <p>{telefone(fone)}</p>}{email && <p>{email}</p>}{d && <p>{d.length === 11 ? `CPF ${d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')}` : `CNPJ ${d.replace(/(.{2})(.{3})(.{3})(.{4})(.{2})/, '$1.$2.$3/$4-$5')}`}</p>}</section>;
}

export function Cupom({ p }: { p: Pedido }) {
  const { loja, tentar } = usePainel(); const { mexe, faz } = usePode(); const [indo, setIndo] = useState(false); const [corrige, setCorrige] = useState(false); const [end, setEnd] = useState(p.endereco); const [dia, setDia] = useState<string | null>(null); const hoje = diaDaqui(Date.now()); const e = p.endereco; const levar = p.entrega.endereco; const pre = loja.regras.prefixo;
  const recebe = faz('receber') && !p.pago && ['entrega', 'whatsapp'].includes(p.pagamento) && p.etapa !== 'cancelado' && passoDe(p, loja.regras.preparo) !== 'caminho'; const L = (nome: ReactNode, v: string, k?: string) => <div key={k}><dt>{nome}</dt><dd>{v}</dd></div>;
  return <Papel titulo="Compra" data={p.criadoEm}><ItensDoPapel itens={p.itens.map((i) => ({ ...i, foto: i.foto ?? null, fundo: i.fundo ?? null }))} />
    {faz('valores') && <dl>{L(semDemo(p.entrega.nome), p.frete ? dinheiro(p.frete) : 'Grátis')}{p.freteRegra && L(`A loja pagou o frete: ${p.freteRegra}`, dinheiro((p.freteCheio ?? 0) - p.frete))}{p.juntos?.map((j) => L(`Compre junto, ${j.nome}`, `−${dinheiro(j.valor)}`, `j${j.id}`))}{p.desconto > (p.junto ?? 0) && L(`Desconto${p.cupom && `, cupom ${p.cupom}`}`, `−${dinheiro(p.desconto - (p.junto ?? 0))}`)}{p.campanha && p.campanha.deu > 0 && L(`${p.campanha.nome}, já no preço`, dinheiro(p.campanha.deu))}{p.credito > 0 && L(p.trocaDe ? <>Da troca do pedido <a {...para(`/painel/pedidos/${p.trocaDe}`)}>{pre}{p.trocaDe}</a></> : 'Crédito usado', `−${dinheiro(p.credito)}`)}{p.clube && p.clube.poupou > 0 && L('Economizou no clube', dinheiro(p.clube.poupou))}<div className="soma"><dt>Total</dt><dd>{dinheiro(p.total)}</dd></div>{p.devolvido > 0 && L('Devolvido', `−${dinheiro(p.devolvido)}`)}</dl>}
    <p className="cupom-pago"><span>{PAGAR[p.pagamento]}</span><b className={p.pago ? '' : 'quente'}>{p.pago ? 'Pago' : p.pagamento === 'entrega' ? 'Falta receber' : 'Ainda não pago'}</b>{recebe && <button type="button" className="liga" disabled={indo} onClick={async () => { setIndo(true); await tentar(() => api('POST', `/painel/pedidos/${p.numero}/pago`, {}), 'Pagamento confirmado'); setIndo(false); }}>Já recebi o dinheiro</button>}</p>
    <Pessoa nome={p.nome} fone={p.telefone} email={p.email} documento={p.documento} />
    <section>{e ? <p>{[e.rua, e.numero, e.complemento].filter(Boolean).join(', ')}<br />{[e.bairro, `${e.cidade} ${e.uf}`].filter(Boolean).join(', ')}<br />{e.cep.replace(/^(\d{5})(\d)/, '$1-$2')}</p> : <p>{p.entrega.nome}</p>}{e && p.etapa === 'novo' && !p.envios?.some((x) => x.estado === 'pronta') && mexe('pedidos') && <button type="button" className="liga" onClick={() => { setEnd(p.endereco); setCorrige(true); }}>Corrigir o endereço</button>}</section>
    {p.chega && p.etapa !== 'cancelado' && <section>{p.sai && p.etapa === 'novo' && levar && <p>Sai até {diaEscrito(p.sai)}</p>}<p>{levar ? 'Prometido até' : 'Pronto até'} {diaEscrito(p.chega)}</p>{['novo', 'enviado'].includes(p.etapa) && mexe('pedidos', 'envio') && <button type="button" className="liga" onClick={() => setDia(p.chega! < hoje ? hoje : p.chega!)}>Combinar outro dia</button>}</section>}
    {p.rastreio && <section>{/^https?:/.test(p.rastreio) ? <a className="liga" href={p.rastreio} target="_blank" rel="noreferrer">Abrir o rastreio</a> : <p>Rastreio {p.rastreio}</p>}</section>}
    {dia !== null && <Janela nome="Combinar outro dia" fechar={() => setDia(null)}><form className="campos-p" onSubmit={async (x) => { x.preventDefault(); if (await tentar(() => api('PUT', `/painel/pedidos/${p.numero}/prazo`, { dia }), 'O dia novo já aparece para o cliente')) setDia(null); }}><label>{levar ? 'Chega até' : 'Pronto até'}<input type="date" required min={hoje} value={dia} onChange={(x) => setDia(x.target.value)} /></label><button className="bt forte">Mudar o dia</button></form></Janela>}
    {corrige && end && <Janela nome="Endereço certo" fechar={() => setCorrige(false)}><form className="campos-p" onSubmit={async (x) => { x.preventDefault(); if (await tentar(() => api('PUT', `/painel/pedidos/${p.numero}/endereco`, end), 'Endereço corrigido')) setCorrige(false); }}><CamposEndereco end={end} muda={(m) => setEnd((v) => m(v!))} /><button className="bt forte">Guardar</button></form></Janela>}</Papel>;
}
