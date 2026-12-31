import { useState } from 'react';
import { tipoDe } from '../../compartilhado/tipos.mjs';
import { Ic, usePainel } from './comum';

type Ficha = Record<string, string[]>;
/** Escreve um valor novo e volta a ser um botão. */
function Outro({ nome, poe }: { nome: string; poe: (v: string) => void }) {
  const [t, setT] = useState<string | null>(null); const vai = () => { if (t?.trim()) poe(t.trim()); setT(null); };
  return t === null ? <button type="button" onClick={() => setT('')} aria-label={nome}><Ic n="mais" t={15} /></button> : <input autoFocus value={t} maxLength={30} placeholder={nome} aria-label={nome} onChange={(e) => setT(e.target.value)} onBlur={vai} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); vai(); } if (e.key === 'Escape') setT(null); }} />;
}
/** O que o cliente usa para filtrar na loja. A sugestão vem do tipo da loja e do que já foi escrito nos outros produtos. */
export function FiltrosDoProduto({ ficha, muda, categoria, id }: { ficha: Ficha; muda: (f: Ficha) => void; categoria: string; id: number | null }) {
  const { loja, produtos } = usePainel(); const daqui = (tipoDe(loja.tipo) as unknown as { filtros: { nome: string; valores: string[] }[] }).filtros;
  const m = new Map(daqui.map((x) => [x.nome, [...x.valores]])); for (const f of [...produtos.map((p) => p.ficha), ficha]) for (const [k, l] of Object.entries(f)) m.set(k, [...new Set([...(m.get(k) ?? []), ...l])]);
  const de = (k: string) => (Object.hasOwn(ficha, k) ? ficha[k] : []);
  const marca = (k: string, v: string) => { const l = de(k); const n = { ...ficha, [k]: l.includes(v) ? l.filter((x) => x !== v) : [...l, v] }; if (!n[k].length) delete n[k]; muda(n); };
  // Relógio não tem "Bicho": aparecem os filtros que os produtos da mesma categoria usam. Sem categoria, os mais usados. O resto fica a um toque.
  const [abertos, setAbertos] = useState<string[]>([]); const outros = produtos.filter((p) => p.id !== id); const iguais = outros.filter((p) => categoria.trim() && p.categoria === categoria.trim());
  const usos = (k: string, em: typeof produtos) => em.filter((p) => p.ficha[k]?.length).length; const comuns = iguais.some((p) => Object.keys(p.ficha).length) ? iguais : null;
  const mais = [...m.keys()].sort((a, b) => usos(b, outros) - usos(a, outros)).slice(0, 4); const cabe = (k: string) => de(k).length > 0 || abertos.includes(k) || (comuns ? usos(k, comuns) > 0 : mais.includes(k)); const fora = [...m.keys()].filter((k) => !cabe(k));
  return <>{[...m].filter(([k]) => cabe(k)).map(([k, l]) => <div key={k} className="rotulo">{k}<div className="abas solta">{l.map((v) => <button key={v} type="button" aria-pressed={de(k).includes(v)} onClick={() => marca(k, v)}>{v}</button>)}<Outro nome={`Outro em ${k}`} poe={(v) => { if (!de(k).includes(v)) marca(k, v); }} /></div></div>)}
    {fora.length > 0 && <div className="rotulo">Outros filtros<div className="abas solta">{fora.map((k) => <button key={k} type="button" onClick={() => setAbertos([...abertos, k])}>+ {k}</button>)}</div></div>}
    <Novo poe={(k, v) => { if (!de(k).includes(v)) marca(k, v); }} /></>;
}
function Novo({ poe }: { poe: (k: string, v: string) => void }) {
  const [on, setOn] = useState(false); const [k, setK] = useState(''); const [v, setV] = useState(''); const vai = () => { if (k.trim() && v.trim()) { poe(k.trim(), v.trim()); setK(''); setV(''); setOn(false); } };
  const tecla = (e: React.KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); vai(); } };
  return on ? <div className="fi-novo"><input autoFocus value={k} maxLength={30} placeholder="Filtro, ex.: Estampa" aria-label="Nome do filtro" onChange={(e) => setK(e.target.value)} onKeyDown={tecla} /><input value={v} maxLength={40} placeholder="Neste produto, ex.: Listrada" aria-label="Valor neste produto" onChange={(e) => setV(e.target.value)} onKeyDown={tecla} /><button type="button" className="bt" disabled={!k.trim() || !v.trim()} onClick={vai}>Criar</button></div> : <button type="button" className="bt pequeno" onClick={() => setOn(true)}>Criar outro filtro</button>;
}
