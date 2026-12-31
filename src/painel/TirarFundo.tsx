import { useEffect, useRef, useState } from 'react';
import { ir } from '../util';
import { Ic, Titulo, usePainel } from './comum';
import { Recorte } from './Mesa';
import { ajustar, porNaFila, tentarDeNovo, tirarDaFila, useFila, type Item } from './filaFundo';
import { abrirArquivo, abrirFoto, baixarPng } from './recorte';

/** Foto pronta que vai abrir um produto novo. */
export const doTiraFundo: HTMLCanvasElement[] = [];
/** Fotos de celular, com mesa, chão e gente atrás, para quem quer ver funcionando antes de mandar a sua. */
const PROVAS = [['crua-urso', 'Urso'], ['cena-eletronicos-5', 'Câmera'], ['crua-guia', 'Guias'], ['cena-relogios-11', 'Cronômetro'], ['crua-bolsa', 'Bolsa'], ['cena-calcados-11', 'Tênis'], ['cena-pet-12', 'Cachorro'], ['cena-sexshop-2', 'Castiçal']] as const;

function Figura({ c }: { c: HTMLCanvasElement }) { const r = useRef<HTMLCanvasElement>(null); useEffect(() => { const k = Math.min(1, 720 / Math.max(c.width, c.height)); const v = r.current!; v.width = Math.max(1, Math.round(c.width * k)); v.height = Math.max(1, Math.round(c.height * k)); const x = v.getContext('2d')!; x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, v.width, v.height); }, [c]); return <canvas ref={r} />; }

export function TirarFundo() {
  const { avisar } = usePainel(); const { itens, abrindo } = useFila(); const [aberto, setAberto] = useState<number | null>(null); const [solta, setSolta] = useState(false);
  const por = async (nome: string, original: HTMLCanvasElement) => { if (!await porNaFila(nome, original)) avisar('O navegador não deixou guardar a lista. Baixe as fotos antes de sair.', true); };
  const provar = async (l: readonly (readonly [string, string])[]) => { for (const [a, nome] of l) try { await por(nome, await abrirArquivo(`exemplos/${a}.webp`)); } catch (e) { avisar((e as Error).message, true); } };
  const receber = async (l: FileList | null) => { for (const a of [...(l ?? [])].slice(0, 20)) { try { await por(a.name, await abrirFoto(a)); } catch (e) { avisar(`${a.name}: ${(e as Error).message}`, true); } } };
  const baixar = async (i: Item) => { try { await baixarPng(i.saida!, i.nome); } catch (e) { avisar((e as Error).message, true); } };
  const prontos = itens.filter((i) => i.saida); const item = itens.find((i) => i.n === aberto);
  const entrada = <input type="file" accept="image/*" multiple aria-label="Escolher fotos" onChange={(e) => { receber(e.target.files); e.target.value = ''; }} />;

  return <div className={`tf ${solta ? 'solta' : ''}`} onDragOver={(e) => { e.preventDefault(); setSolta(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setSolta(false); }} onDrop={(e) => { e.preventDefault(); setSolta(false); receber(e.dataTransfer.files); }}>
    <Titulo lado={itens.length > 1 && <><button type="button" className="bt" onClick={() => tirarDaFila(itens.map((i) => i.n))}>Limpar a lista</button>{prontos.length > 1 && <button type="button" className="bt" onClick={async () => { for (const i of prontos) { await baixar(i); await new Promise((ok) => setTimeout(ok, 350)); } }}><Ic n="baixar" t={16} />Baixar todas</button>}</>}>Produtos</Titulo>
    <div className={`tf-lista ${itens.length ? '' : 'nada'}`}>
      <label className="tf-solte"><Ic n="foto" t={itens.length ? 26 : 40} /><b>{itens.length ? 'Mais fotos' : 'Solte as fotos aqui'}</b>{!itens.length && <span>ou clique para escolher, até 20 de uma vez</span>}{entrada}</label>
      {!itens.length && !abrindo && <div className="tf-provas"><span>Sem foto agora? Teste com estas</span><p>{PROVAS.map((x) => <button key={x[0]} type="button" aria-label={`Testar com ${x[1]}`} onClick={() => provar([x])}><img src={`/exemplos/${x[0]}.webp`} alt="" /></button>)}</p><button type="button" className="bt" onClick={() => provar(PROVAS)}>Testar todas</button></div>}
      {itens.map((i) => <article key={i.n}>
        <button type="button" className="tf-foto xadrez" disabled={!i.saida} aria-label={`Ajustar ${i.nome}`} onClick={() => setAberto(i.n)}><Figura c={i.saida ?? i.original} />{!i.saida && <span className="r-espera" role="status"><b>{i.erro ?? (i.passo?.fase === 'baixando' ? `Baixando o tira-fundo, ${Math.round(i.passo.quanto * 100)}%` : i.passo ? 'Achando o produto' : 'Na fila')}</b>{i.passo?.fase === 'baixando' && <small>Só na primeira vez, {i.passo.megas} MB</small>}</span>}</button>
        <footer>{i.saida ? <><button type="button" className="bt pequeno forte" onClick={() => { doTiraFundo.push(i.saida!); ir('/painel/produtos/novo'); }}>Criar produto</button><button type="button" className="bt pequeno" onClick={() => setAberto(i.n)}>Ajustar</button><button type="button" className="bt-ic" aria-label={`Baixar ${i.nome}`} title="Baixar PNG" onClick={() => baixar(i)}><Ic n="baixar" t={16} /></button></> : i.erro && <button type="button" className="bt pequeno" onClick={() => tentarDeNovo(i.n)}>Tentar de novo</button>}<button type="button" className="bt-ic" aria-label={`Tirar ${i.nome} da lista`} title="Tirar da lista" onClick={() => tirarDaFila([i.n])}><Ic n="fechar" t={16} /></button></footer>
      </article>)}
    </div>
    {item?.mascara && <Recorte key={item.n} original={item.original} pronta={item.mascara} acao="Pronto" fechar={() => setAberto(null)} usar={(saida, mascara) => { ajustar(item.n, saida, mascara); setAberto(null); }} />}
  </div>;
}
