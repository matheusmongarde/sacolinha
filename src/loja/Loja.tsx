import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ContaCliente, Pedido, Produto, Variante, Vitrine } from '../modelo';
import { api, comDia, dinheiro, esquecerPessoa, guardado, guardar, iconeDaAba, ir, para, srcFoto, useRota } from '../util';
import { Barra, Marca } from './Barra';
import { categoriasDe } from '../../compartilhado/catalogo.mjs';
import { noClube, PaginaClube } from './Clube';
import { Conta } from './Conta';
import type { AbaConta } from './Abas';
import { Casa } from './Casa';
import { Faixa } from './Campanha';
import { cores } from './comum';
import { Fechar } from './Fechar';
import { Pagina } from './Pagina';
import { VerPedido } from './Pedido';
import { Produtos } from './Produtos';
import { diaDe } from './Frete';
import { Rodape } from './Rodape';
import { LojaDoPreco } from './Valor';
import { Sacola, type Item } from './Sacola';
import { Trocar } from './Trocar';
import { Cookies, medir } from './Medir';
import { PararLembretes, VoltaSacola } from './Volta';
import './loja.css';

const previa = window.parent !== window && new URLSearchParams(window.location.search).has('previa');
/** O dono vendo a campanha antes do dia. O servidor só mostra para ele. */
const prova = new URLSearchParams(window.location.search).get('campanha');

export default function Loja() {
  const rota = useRota();
  const [dados, setDados] = useState<Vitrine | null>(null);
  const [erro, setErro] = useState('');
  const [itens, setItens] = useState<Item[]>(() => guardado('sacola', []));
  const [aberta, setAberta] = useState(false);
  const [maior, setMaior] = useState(() => previa || guardado('maior18', false));

  const buscar = useCallback(() => api('GET', `/loja${prova ? `?campanha=${encodeURIComponent(prova)}` : ''}`).then((d) => { setDados(d); setErro(''); }, (e) => setErro(e.message)), []);
  useEffect(() => { buscar(); }, [buscar]);
  // A campanha começa ou termina com a loja aberta: os preços e as cores mudam sozinhos. Uns segundos de folga para não chegar todo mundo junto.
  const muda = dados?.loja?.muda; useEffect(() => { if (!muda) return undefined; const falta = muda - Date.now() + 800 + Math.random() * 3000; if (falta > 2e9) return undefined; const t = setTimeout(buscar, Math.max(2000, falta)); return () => clearTimeout(t); }, [muda, buscar]);
  // Quem está logado como cliente. undefined: ainda não sei.
  const [conta, setConta] = useState<ContaCliente | null | undefined>(undefined); const temConta = dados?.loja?.conta;
  const verConta = useCallback(() => api('GET', '/conta').then((r) => setConta(r.conta), () => setConta(null)), []);
  useEffect(() => { if (temConta !== undefined && !previa) verConta(); }, [temConta, verConta]);
  // Uma visita por dia e por aparelho: é com ela que o painel calcula a conversão.
  // Veio de um recado da loja com cupom: ele espera a hora de fechar.
  useEffect(() => { const c = new URLSearchParams(window.location.search).get('cupom'); if (!previa && c && /^[\w-]{3,24}$/.test(c)) guardar('cupom', c.toUpperCase()); }, []);
  useEffect(() => { const h = new Date().toDateString(); if (!previa && guardado('visita', '') !== h) { guardar('visita', h); api('POST', '/visita', {}).catch(() => undefined); } }, []);
  useEffect(() => { if (!previa) guardar('sacola', itens); }, [itens]);
  // Quem já disse o e-mail tem a sacola guardada na loja, para voltar a ela depois ou em outro aparelho.
  const [correio, setCorreio] = useState(''); const lembra = dados?.loja?.lembra; const dela = conta?.email; const mandou = useRef('');
  useEffect(() => { const e = dela || correio; const j = `${e} ${JSON.stringify(itens)}`; if (previa || !lembra || conta === undefined || !e || mandou.current === j || (!itens.length && !mandou.current)) return undefined; const t = setTimeout(() => { mandou.current = j; api('PUT', '/sacola', { email: e, itens }).catch(() => undefined); }, 1500); return () => clearTimeout(t); }, [itens, dela, correio, lembra, conta]);
  // Outra aba mexeu na sacola: esta acompanha.
  useEffect(() => { const f = (e: StorageEvent) => { if (e.key === 'sacola') setItens(guardado('sacola', [])); }; window.addEventListener('storage', f); return () => window.removeEventListener('storage', f); }, []);
  useEffect(() => { window.scrollTo(0, 0); setAberta(false); }, [rota]);

  // Prévia do painel: recebe o visual que a pessoa está mexendo e avisa em que parte ela clicou.
  useEffect(() => {
    if (!previa) return undefined;
    const ouve = (e: MessageEvent) => { if (e.origin === window.location.origin && e.data?.tudo) setDados(e.data.tudo); if (e.origin === window.location.origin && e.data?.previa) { setDados((d) => (d?.loja ? { ...d, loja: { ...d.loja, ...e.data.previa } } : d)); if (e.data.parte) document.querySelector(`[data-edita="${e.data.parte}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); } };
    const clica = (e: MouseEvent) => {
      const alvo = (e.target as Element).closest('a, button, [data-edita]'); const parte = (e.target as Element).closest('[data-edita]')?.getAttribute('data-edita');
      if (alvo?.closest('[data-livre]') && alvo.closest('button')) return;
      e.preventDefault(); e.stopPropagation(); if (parte) window.parent.postMessage({ edita: parte }, window.location.origin);
    };
    window.addEventListener('message', ouve); document.addEventListener('click', clica, true);
    return () => { window.removeEventListener('message', ouve); document.removeEventListener('click', clica, true); };
  }, []);
  const chegou = Boolean(dados); useEffect(() => { if (previa && chegou) window.parent.postMessage({ pronta: true }, window.location.origin); }, [chegou]);

  const loja = dados?.loja; const socio = Boolean(conta?.clube?.vale); const clube = loja?.clube;
  // Quem é do clube vê o preço dele em toda a loja. O servidor confere de novo na hora de cobrar.
  const produtos = useMemo(() => { const l = dados?.produtos ?? []; return socio && clube ? l.map((p) => noClube(p, loja)) : l; }, [dados, socio, clube, loja]); const fechado = (p: Produto) => Boolean(p.clubeAte) && !socio;
  const colecoes = dados?.colecoes ?? []; const maisVendidos = dados?.maisVendidos ?? [];
  // Sacola só com o que ainda existe na loja, no limite do estoque.
  const sacola = useMemo(() => itens.flatMap((i) => { const p = produtos.find((x) => x.variantes.some((v) => v.id === i.variante)); const v = p?.variantes.find((x) => x.id === i.variante); if (!p || !v || v.estoque === 0 || (p.clubeAte && !socio)) return []; return [{ p, v, quantidade: v.estoque === null ? i.quantidade : Math.min(i.quantidade, v.estoque) }]; }), [itens, produtos, socio]);
  const quantos = sacola.reduce((s, i) => s + i.quantidade, 0);

  const por = (p: Produto, v: Variante, q = 1) => {
    if (fechado(p)) { if (rota === `/p/${p.slug}`) window.location.assign('/clube'); else ir(`/p/${p.slug}`); return; }
    setItens((l) => { const j = l.find((i) => i.variante === v.id); const n = Math.min((j?.quantidade || 0) + q, v.estoque ?? 999); return j ? l.map((i) => (i === j ? { ...i, quantidade: n } : i)) : [...l, { variante: v.id, quantidade: n }]; });
    setAberta(true); medir('sacola', [{ p, v, quantidade: q }]);
  };
  /** O conjunto inteiro de uma vez: uma unidade de cada, sem repetir o que já está lá. */
  const levar = (l: { p: Produto; v: Variante }[]) => { setItens((x) => l.reduce((s, { v }) => (s.some((i) => i.variante === v.id) ? s : [...s, { variante: v.id, quantidade: 1 }]), x)); setAberta(true); medir('sacola', l.map((i) => ({ ...i, quantidade: 1 }))); };
  /** Põe na sacola tudo que ainda existe e diz o que acabou. */
  const deNovo = (p: Pedido) => {
    const falta: string[] = []; const vem = p.itens.flatMap((i) => { const v = produtos.flatMap((x) => x.variantes).find((x) => x.id === i.variante); if (!v || v.estoque === 0) { falta.push(i.nome); return []; } return [{ v, q: Math.min(i.quantidade, v.estoque ?? 999) }]; });
    if (vem.length) { setItens((l) => vem.reduce((s, { v, q }) => (s.some((i) => i.variante === v.id) ? s.map((i) => (i.variante === v.id ? { ...i, quantidade: Math.max(i.quantidade, q) } : i)) : [...s, { variante: v.id, quantidade: q }]), l)); setAberta(true); }
    return falta;
  };
  /** Ainda dá para comprar de novo alguma coisa deste pedido? */
  const temAinda = (p: Pedido) => p.itens.some((i) => produtos.some((x) => !fechado(x) && x.variantes.some((v) => v.id === i.variante && v.estoque !== 0)));
  const quantidade = (id: number, q: number) => setItens((l) => (q < 1 ? l.filter((i) => i.variante !== id) : l.map((i) => (i.variante === id ? { ...i, quantidade: q } : i))));

  useEffect(() => { if (loja) { document.title = loja.nome; iconeDaAba(loja.pagina.logo ? srcFoto(loja.pagina.logo) : 'data:,'); } }, [loja]);

  if (erro && !dados) return <main className="so-aviso"><h1>A loja não abriu</h1><p>{erro}</p><button type="button" className="botao" onClick={buscar}>Tentar de novo</button></main>;
  if (!dados) return null;
  if (!loja) return <main className="so-aviso"><h1>Esta loja ainda vai abrir</h1><a className="botao" {...para('/painel')}>Sou o dono</a></main>;

  const estilo = cores(loja.visual);
  if (loja.adulto && !maior) return <main className="idade" style={estilo}><div><Marca loja={loja} /><h1>Você tem 18 anos ou mais?</h1><p>Esta loja vende produtos para adultos.</p><button type="button" className="botao" onClick={() => { guardar('maior18', true); setMaior(true); }}>Tenho 18 ou mais</button><a href="https://www.google.com.br">Não tenho</a></div></main>;

  const slug = rota.match(/^\/p\/([a-z0-9-]+)$/)?.[1]; const [, codigo, trocar] = rota.match(/^\/pedido\/([\w-]+)(\/trocar)?$/) ?? []; const [, volta, qualVolta] = rota.match(/^\/(sacola|parar)\/([\w-]+)$/) ?? []; const produto = slug && produtos.find((p) => p.slug === slug);
  const cs = rota.match(/^\/c\/([a-z0-9-]+)$/)?.[1]; const colecao = cs ? colecoes.find((c) => c.slug === cs) : undefined; const [, categoria, sub] = rota.match(/^\/categoria\/([a-z0-9-]+)(?:\/([a-z0-9-]+))?$/) ?? []; const existe = categoria && categoriasDe(produtos).find((c) => c.slug === categoria && (!sub || c.subs.some((s) => s.slug === sub)));
  const area = rota.match(/^\/conta(?:\/(compras|enderecos|dados))?$/);
  let meio;
  if (rota === '/') meio = <Casa loja={loja} produtos={produtos} colecoes={colecoes} maisVendidos={maisVendidos} comprar={por} />;
  else if (rota === '/produtos' || rota === '/favoritos' || colecao || existe) meio = <Produtos key={rota} loja={loja} produtos={produtos} colecao={colecao} categoria={categoria} sub={sub} favoritos={rota === '/favoritos'} vendidos={maisVendidos} comprar={por} />;
  else if (rota === '/ofertas' && loja.campanha) meio = <Produtos key={rota} loja={loja} produtos={produtos} colecao={{ id: 0, nome: loja.campanha.nome, slug: 'ofertas', descricao: loja.campanha.frase, foto: null, produtos: produtos.filter((p) => p.campanha).map((p) => p.id) }} vendidos={maisVendidos} comprar={por} />;
  else if (rota === '/clube' && loja.clube) meio = <PaginaClube loja={loja} produtos={dados.produtos} conta={conta} mudou={setConta} />;
  else if (produto) meio = <Pagina key={produto.id} socio={socio} loja={loja} produto={produto} outros={produtos.filter((p) => p.id !== produto.id)} vendidos={maisVendidos} comprar={por} levar={levar} email={conta?.email} />;
  else if (rota === '/fechar') meio = conta === undefined ? null : <Fechar key={conta?.email ?? 'sem'} conta={conta} loja={loja} sacola={sacola} quantidade={quantidade} socio={socio} atualizar={() => Promise.all([buscar(), verConta()])} limpar={() => setItens([])} soube={setCorreio} />;
  else if (volta === 'sacola') meio = <VoltaSacola key={qualVolta} codigo={qualVolta} pronta={(l, cupom) => { setItens((x) => l.reduce((s, i) => (s.some((y) => y.variante === i.variante) ? s : [...s, i]), x)); if (cupom && !new URLSearchParams(window.location.search).get('cupom')) guardar('cupom', cupom); ir('/fechar', true); }} />;
  else if (volta === 'parar') meio = <PararLembretes codigo={qualVolta} />;
  else if (codigo && trocar) meio = <Trocar key={codigo} dela={Boolean(conta?.email)} selos={conta?.pedidos.filter((x) => x.selo).length ?? 0} loja={loja} codigo={codigo} />;
  else if (codigo) meio = <VerPedido key={codigo} dela={Boolean(conta?.email)} selos={conta?.pedidos.filter((x) => x.selo).length ?? 0} mudouConta={setConta} loja={loja} codigo={codigo} deNovo={deNovo} temAinda={temAinda} />;
  else if (area) meio = <Conta saiu={() => { esquecerPessoa(); setItens([]); }} loja={loja} conta={conta} mudou={setConta} deNovo={deNovo} temAinda={temAinda} saem={maisVendidos.flatMap((id) => produtos.find((p) => p.id === id && !fechado(p)) ?? [])} aba={(area[1] ?? '') as AbaConta} />;
  else if (rota === '/entregas') meio = <main className="texto-loja"><h1>Entregas</h1><ul className="pg-entregas">{loja.entregas.map((e) => comDia(loja, e)).map((e) => <li key={e.id}><span>{e.nome}{diaDe(e) && <small>{diaDe(e)}</small>}</span><b>{e.preco ? dinheiro(e.preco) : 'Grátis'}{e.preco > 0 && e.gratisAcima !== null && `, grátis a partir de ${dinheiro(e.gratisAcima)}`}</b></li>)}</ul>{loja.cotar && <p>Correios e transportadoras: escreva o seu CEP na página do produto e veja o preço e o prazo.</p>}{loja.campanha?.frete === 0 && <p>{loja.campanha.nome}: frete grátis na entrega mais barata.</p>}{loja.gratis.map((r, i) => <p key={i}>{r.campanha && loja.campanha ? `${loja.campanha.nome}: frete` : 'Frete'} grátis a partir de {dinheiro(r.minimo)}{r.ufs.length > 0 && ` para ${r.ufs.join(', ')}`}.</p>)}</main>;
  else if (rota === '/trocas') meio = <main className="texto-loja"><h1>Trocas e devoluções</h1><ul className="tr-prazos"><li><b>{loja.trocas.dias} dias</b><span>para trocar ou devolver, porque não serviu ou você mudou de ideia</span></li><li><b>{loja.trocas.defeito} dias</b><span>se veio com defeito ou veio errado</span></li>{loja.trocas.bonus > 0 && <li><b>{loja.trocas.bonus}%</b><span>a mais, se preferir crédito para usar na loja</span></li>}</ul><p>Você pede na página do seu pedido. Escolhe outro no lugar, crédito na loja ou o dinheiro de volta.</p>{loja.politicas.trocas && <p>{loja.politicas.trocas}</p>}</main>;
  else if (rota === '/privacidade') meio = <main className="texto-loja"><h1>Privacidade</h1>{loja.privacidade ? loja.privacidade.map((x) => <section key={x.titulo}><h2>{x.titulo}</h2><p>{x.texto}</p></section>) : <p>{loja.politicas.privacidade}</p>}</main>;
  else meio = <main className="so-aviso"><h1>{slug ? 'Esse produto saiu da loja' : 'Essa página não existe'}</h1><a className="botao" {...para('/')}>Ver a loja</a></main>;

  return <LojaDoPreco.Provider value={loja}><div className={`loja ${loja.visual.chao}`} style={estilo}>
    {!loja.aberta && !previa && <p className="fechada">A loja não está recebendo pedidos agora.</p>}
    {dados.prova && <p className="ca-prova">Só você vê: é assim que a loja fica na campanha. <a href="/painel/promocoes/campanhas">Voltar ao painel</a></p>}
    {loja.campanha && !['/fechar'].includes(rota) && !codigo && <Faixa c={loja.campanha} link={rota !== '/ofertas' && (loja.campanha.tudo ? rota !== '/produtos' : true)} />}
    <Barra loja={loja} produtos={produtos} colecoes={colecoes} quantos={quantos} avisos={conta?.pedidos.filter((p) => p.selo).length} abrir={() => setAberta(true)} />
    {meio}
    {!previa && <Cookies loja={loja} rota={rota} />}
    <Rodape loja={loja} produtos={produtos} />
    <Sacola loja={loja} produtos={produtos} comprar={por} socio={socio} aberta={aberta} fechar={() => setAberta(false)} sacola={sacola} quantidade={quantidade} podeComprar={loja.aberta && !dados.prova} minimo={loja.regras.minimo} />
  </div></LojaDoPreco.Provider>;
}
