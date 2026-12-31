import { useEffect, useMemo, useRef, useState } from 'react';
import { copiar, dinheiro, menorPreco, para, srcFoto } from '../util';
import { abrirFoto, desenhar, FORMATOS, type Arranjo, type Fundo, type Imagem, type Pedido } from './desenho';
import { Abas, Chave, Escolher, Ic, MiniFoto, Titulo, usePainel, Vazio } from './comum';

const ARRANJOS = [['atras', 'Nome atrás'], ['preco', 'Preço grande'], ['limpa', 'Só o produto']] as const; const FUNDOS = [['produto', 'Do produto'], ['loja', 'Da loja'], ['claro', 'Claro'], ['escuro', 'Escuro']] as const;
const blob = (c: HTMLCanvasElement) => new Promise<Blob | null>((ok) => { c.toBlob(ok, 'image/png'); });

/** Post e story prontos, com a letra, a cor e o produto da própria loja. */
export function Arte({ id }: { id: number | null }) {
  const { produtos, loja, avisar } = usePainel(); const l = useMemo(() => produtos.filter((p) => p.situacao !== 'arquivado' && p.fotos.length), [produtos]); const [qual, setQual] = useState<number | null>(id); const p = l.find((x) => x.id === qual) ?? l[0];
  const [foto, setFoto] = useState(0); const [arranjo, setArranjo] = useState<Arranjo>('atras'); const [fundo, setFundo] = useState<Fundo>('produto'); const [texto, setTexto] = useState<string | null>(null); const [frase, setFrase] = useState(''); const [comPreco, setComPreco] = useState(true); const [im, setIm] = useState<Imagem | null>(null); const post = useRef<HTMLCanvasElement>(null); const story = useRef<HTMLCanvasElement>(null);
  const f = p?.fotos[foto] ?? p?.fotos[0]; const arquivo = f?.arquivo; const rec = Boolean(f?.recortada);
  useEffect(() => { if (!arquivo) return undefined; let vivo = true; abrirFoto(srcFoto(arquivo), rec).then((x) => vivo && setIm(x), () => vivo && avisar('Não consegui abrir essa foto', true)); return () => { vivo = false; }; }, [arquivo, rec, avisar]);
  const m = p ? menorPreco(p) : { valor: 0, varia: false }; const pede: Pedido | null = p ? { arranjo, fundo, texto: (texto ?? p.nome).trim() || p.nome, frase: frase.trim(), preco: comPreco ? dinheiro(m.valor).replace(',00', '') : '', de: comPreco && p.precoDe && p.precoDe > m.valor ? dinheiro(p.precoDe).replace(',00', '') : '', loja: loja.nome, fonte: loja.visual.fonte, cor: loja.visual, fundoDaFoto: f?.fundo ?? null } : null; const marca = JSON.stringify(pede);
  useEffect(() => { if (!im || !marca) return undefined; const x = JSON.parse(marca) as Pedido; const t = setTimeout(() => { if (post.current) desenhar(post.current, 'post', x, im); if (story.current) desenhar(story.current, 'story', x, im); }, 60); return () => clearTimeout(t); }, [im, marca]);
  if (!p) return <><Titulo>Produtos</Titulo><Vazio titulo="Falta um produto com foto"><a className="bt forte" {...para('/painel/produtos/novo')}>Novo produto</a></Vazio></>;
  const baixar = async (c: HTMLCanvasElement | null, nome: string) => {
    const b = c && await blob(c); if (!b) { avisar('Não consegui gerar a imagem', true); return; } const a = new File([b], `${p.slug}-${nome}.png`, { type: 'image/png' });
    // No celular abre direto o compartilhar, com o Instagram e o WhatsApp na lista.
    if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [a] })) { try { await navigator.share({ files: [a] }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } }
    const u = document.createElement('a'); u.href = URL.createObjectURL(b); u.download = a.name; u.click(); setTimeout(() => URL.revokeObjectURL(u.href), 5000);
  };
  const endereco = `${loja.avisos.site || window.location.origin}/p/${p.slug}`; const legenda = [texto ?? p.nome, frase, comPreco && `${m.varia ? 'A partir de ' : ''}${dinheiro(m.valor)}`, '', endereco].filter((x) => x !== false && (x || x === '')).join('\n');
  return <><Titulo lado={<button type="button" className="bt" onClick={async () => avisar((await copiar(legenda)) ? 'Texto copiado, com o link do produto' : 'Não consegui copiar')}><Ic n="copiar" t={17} />Copiar o texto do post</button>}>Produtos</Titulo>
    <div className="ar"><section className="ar-telas">{([['post', post], ['story', story]] as const).map(([k, r]) => <figure key={k} className={k}><canvas ref={r} width={FORMATOS[k].w} height={FORMATOS[k].h} role="img" aria-label={`${FORMATOS[k].nome} de ${p.nome}`} /><figcaption><button type="button" className="bt forte" onClick={() => baixar(r.current, k)}><Ic n="baixar" t={17} />Baixar {FORMATOS[k].nome.toLowerCase()}</button></figcaption></figure>)}</section>
      <aside className="cartao campos-p"><div className="rotulo">Produto<span><Escolher nome="Produto" valor={p.id} opcoes={l.map((x) => [x.id, x.nome] as const)} muda={(v) => { setQual(v); setFoto(0); setTexto(null); }} /></span></div>
        {p.fotos.length > 1 && <div className="ar-fotos" role="group" aria-label="Foto">{p.fotos.map((x, i) => <button key={x.arquivo} type="button" aria-pressed={x === f} aria-label={`Foto ${i + 1}`} onClick={() => setFoto(i)}><MiniFoto f={x} nome={p.nome} /></button>)}</div>}
        <div className="rotulo">Jeito<Abas nome="Jeito" itens={ARRANJOS} valor={arranjo} muda={setArranjo} /></div><div className="rotulo">Cor<Abas nome="Cor" itens={FUNDOS} valor={fundo} muda={setFundo} /></div>
        <label>Nome<input value={texto ?? p.nome} maxLength={40} onChange={(e) => setTexto(e.target.value)} /></label><label>Frase<input value={frase} maxLength={60} placeholder="Ex.: chegou o verão" onChange={(e) => setFrase(e.target.value)} /></label><Chave liga={comPreco} muda={setComPreco}>Mostrar o preço</Chave>
        {!rec && <a className="bt" {...para('/painel/tirar-fundo')}><Ic n="tesoura" />Tirar o fundo desta foto</a>}</aside></div></>;
}
