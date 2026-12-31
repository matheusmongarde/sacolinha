import { useState } from 'react';
import { diaDaqui, diaEscrito } from '../../compartilhado/prazo.mjs';
import { api } from '../util';
import { emLinha, primeiro, Rosto, type Colega } from './Gente';
import { Caixa, Chave, Escolher, faz, Ic, Janela, NaoAbriu, Titulo, useBusca, usePainel, Vazio } from './comum';

type Aviso = { id: number; titulo: string; texto: string; fixado: boolean; ciencia: boolean; por: string; cor: string | null; quando: number; vale: string | null; para: string | null; falta: boolean; mexe: boolean; leu: (Colega & { leu: boolean })[] | null };
type Dados = { cuida: boolean; cargos: { k: string; nome: string; cor: string }[]; avisos: Aviso[] };

function Escrever({ cargos, fechar, feito }: { cargos: Dados['cargos']; fechar: () => void; feito: () => void }) {
  const { tentar } = usePainel(); const [d, setD] = useState({ titulo: '', texto: '', fixado: false, ciencia: true, vale: '', para: null as string | null });
  return <Janela nome="Escrever no mural" fechar={fechar}><form className="campos-p" onSubmit={async (e) => { e.preventDefault(); if (await tentar(() => api('POST', '/painel/mural', d), 'Está no mural')) { feito(); fechar(); } }}><label>Título<input required autoFocus maxLength={100} value={d.titulo} placeholder="Ex.: Dia 2 a loja abre mais tarde" onChange={(e) => setD({ ...d, titulo: e.target.value })} /></label><label>Aviso<textarea rows={6} maxLength={4000} value={d.texto} onChange={(e) => setD({ ...d, texto: e.target.value })} /></label>
    <div className="rotulo">Para quem<Escolher nome="Para quem" valor={d.para} todos="Toda a equipe" opcoes={cargos.map((c) => [c.k, c.nome] as const)} muda={(para) => setD({ ...d, para })} /></div>
    <Chave liga={d.ciencia} muda={(ciencia) => setD({ ...d, ciencia })}>Pedir “li e estou ciente”</Chave><Chave liga={d.fixado} muda={(fixado) => setD({ ...d, fixado })}>Deixar fixo no alto</Chave><div className="eqp-repete"><Chave liga={Boolean(d.vale)} muda={(v) => setD({ ...d, vale: v ? diaDaqui(Date.now() + 7 * 864e5) : '' })}>Sair sozinho do mural</Chave>{d.vale && <label>depois de<input type="date" required min={diaDaqui(Date.now())} value={d.vale} onChange={(e) => e.target.value && setD({ ...d, vale: e.target.value })} /></label>}</div><div className="j-pe"><button className="bt forte">Pôr no mural</button></div></form></Janela>;
}
function Um({ a, feito }: { a: Aviso; feito: () => void }) {
  const { tentar } = usePainel(); const manda = async (u: string, ok?: string, corpo = {}) => { if (await tentar(() => api('POST', `/painel/mural/${a.id}/${u}`, corpo), ok)) feito(); }; const faltam = a.leu?.filter((p) => !p.leu) ?? [];
  return <li className={`cartao ${a.fixado ? 'fixo' : ''} ${a.falta ? 'falta' : ''}`}><header>{a.fixado && <Ic n="alfinete" t={18} />}<h2>{a.titulo}</h2>{a.mexe && <Caixa nome={`Mexer em ${a.titulo}`} classe="bt-ic" botao={<Ic n="pontos" />}>{(fechar) => <div className="cx-lista"><button type="button" onClick={() => { fechar(); manda('fixar', a.fixado ? 'Solto' : 'Fixo no alto', { sim: !a.fixado }); }}>{a.fixado ? 'Soltar do alto' : 'Fixar no alto'}</button><button type="button" onClick={() => { fechar(); manda('tirar', 'Saiu do mural'); }}>Tirar do mural</button></div>}</Caixa>}</header>
    {a.texto && <p>{a.texto}</p>}
    <footer><div className="eqp-quem"><Rosto nome={a.por} cor={a.cor} /><span><b>{a.por}</b><small>{[faz(a.quando).replace(/^./, (x) => x.toUpperCase()), a.para && `para ${a.para}`, a.vale && `até ${diaEscrito(a.vale)}`].filter(Boolean).join(', ')}</small></span></div>
      {a.falta ? <button type="button" className="bt forte" onClick={() => manda('ler')}>{a.ciencia ? 'Li e estou ciente' : 'Já li'}</button> : a.leu && a.leu.length > 0 && <div className="eqp-leu" title={faltam.length ? `Falta ${emLinha(faltam.map((p) => p.nome))}` : undefined}><span>{[...a.leu].sort((x, y) => Number(y.leu) - Number(x.leu)).slice(0, 8).map((p) => <Rosto key={p.k} nome={p.nome} cor={p.cor} apagado={!p.leu} />)}</span><small>{faltam.length === 0 ? 'Todo mundo leu' : faltam.length <= 2 ? `Falta ${emLinha(faltam.map((p) => primeiro(p.nome)))}` : `${a.leu.length - faltam.length} de ${a.leu.length} leram`}</small></div>}</footer></li>;
}
export function Mural() {
  const { d, erro, denovo } = useBusca<Dados>('/painel/mural'); const [novo, setNovo] = useState(false); const bt = d?.cuida && <button type="button" className="bt forte" onClick={() => setNovo(true)}><Ic n="mais" />Escrever no mural</button>;
  return <><Titulo lado={bt}>Equipe</Titulo>{!d ? erro && <NaoAbriu erro={erro} denovo={denovo} /> : d.avisos.length ? <ul className="eqp-mural">{d.avisos.map((a) => <Um key={a.id} a={a} feito={denovo} />)}</ul> : <Vazio titulo="Nada no mural"><p>{d.cuida ? 'O que você escrever aqui aparece para a equipe, e você vê quem já leu.' : 'Quando alguém escrever um aviso, ele aparece aqui.'}</p>{bt}</Vazio>}{novo && d && <Escrever cargos={d.cargos} fechar={() => setNovo(false)} feito={denovo} />}</>;
}
