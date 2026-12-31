import { useState, type FormEvent } from 'react';
import { categoriasDe } from '../../compartilhado/catalogo.mjs';
import type { Loja, Produto } from '../modelo';
import { api, dinheiro, guardado, horarioEscrito, para, telefone, gratisDesde } from '../util';
import { Marca } from './Barra';
import { FotoProduto, Icone } from './comum';
import { useTom } from './tom';
import { pedirCookies } from './Medir';
import { letra } from './letra';

export function Rodape({ loja, produtos }: { loja: Loja; produtos: Produto[] }) {
  const c = loja.contato; const horas = horarioEscrito(loja.horarios); const [email, setEmail] = useState(''); const [ida, setIda] = useState(''); const [ruim, setRuim] = useState(''); const ultimo = guardado<string>('ultimo-pedido', '');
  const gratis = gratisDesde(loja);
  const promessas = [...(gratis ? [{ titulo: `Frete grátis a partir de ${dinheiro(gratis)}`, texto: 'Vale para o Brasil todo' }] : []), ...loja.pagina.promessas.filter((p) => loja.contato.whatsapp || !/whatsapp/i.test(p.titulo + p.texto))].slice(0, 4);
  const mandar = async (e: FormEvent) => { e.preventDefault(); setRuim(''); try { await api('POST', '/novidades', { email }); setIda('Pronto! Avisamos você por e-mail.'); setEmail(''); } catch (x) { setRuim((x as Error).message); } };
  // Três produtos de categorias diferentes saem por cima da faixa.
  const vistas = new Set<string>(); const tres = produtos.filter((p) => p.fotos[0]?.recortada && !vistas.has(p.categoria) && vistas.add(p.categoria)).slice(0, 3); const tom = useTom(tres[1]?.fotos[0] ?? tres[0]?.fotos[0]); const cats = categoriasDe(produtos, loja.pagina.categorias).slice(0, 7);
  const paga = [loja.pagamento.pix && 'Pix', loja.pagamento.cartao && 'Cartão', loja.pagamento.entrega && 'Pagar ao receber'].filter(Boolean) as string[];
  return <footer className="rodape" data-edita="rodape">
    <form className="ro-novo" style={tom} onSubmit={mandar}><div className="ro-diz"><h2 style={letra(loja.visual.fonte)}>Chegou novidade, você sabe antes</h2>{ida ? <p className="ro-ok" role="status">{ida}</p> : <div className="ro-campo"><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Seu e-mail" aria-label="Seu e-mail" autoComplete="email" /><button>Quero saber</button></div>}{ruim && <p role="alert">{ruim}</p>}</div>{tres.length > 0 && <div className={`ro-tres n${tres.length}`} aria-hidden="true">{tres.map((p) => <FotoProduto key={p.id} foto={p.fotos[0]} nome="" />)}</div>}</form>
    <div className="ro-meio">
      <div className="ro-loja"><Marca loja={loja} />{loja.pagina.sobre && <p>{loja.pagina.sobre}</p>}
        <div className="ro-redes">{c.instagram && <a href={`https://instagram.com/${c.instagram}`} target="_blank" rel="noreferrer" aria-label="Instagram"><Icone n="insta" /></a>}{c.whatsapp && <a href={`https://wa.me/55${c.whatsapp}`} target="_blank" rel="noreferrer" aria-label="WhatsApp"><Icone n="zap" /></a>}{c.email && <a href={`mailto:${c.email}`} aria-label="E-mail"><Icone n="carta" /></a>}</div></div>
      <nav aria-label="Loja"><h2>Loja</h2><a {...para('/produtos')}>Todos os produtos</a>{cats.map((c) => <a key={c.slug} {...para(`/categoria/${c.slug}`)}>{c.nome}</a>)}{loja.clube?.aberto && <a href="/clube">{loja.clube.nome}</a>}</nav>
      <nav aria-label="Ajuda"><h2>Ajuda</h2><a {...para('/conta')}>Sua conta</a>{ultimo && <a {...para(`/pedido/${ultimo}`)}>Meu último pedido</a>}<a {...para('/entregas')}>Entregas</a><a {...para('/trocas')}>Trocas e devoluções</a><a {...para('/privacidade')}>Privacidade</a>{loja.medir && <button type="button" onClick={pedirCookies}>Cookies</button>}</nav>
      <nav aria-label="Contato"><h2>Fale com a gente</h2>{c.whatsapp && <a href={`https://wa.me/55${c.whatsapp}`} target="_blank" rel="noreferrer">{telefone(c.whatsapp)}</a>}{c.email && <a href={`mailto:${c.email}`}>{c.email}</a>}{horas && <small>{horas}.</small>}</nav>
    </div>
    {promessas.length > 0 && <ul className="ro-promessas">{promessas.map((p) => <li key={p.titulo}><b>{p.titulo}</b><span>{p.texto}</span></li>)}</ul>}
    <div className="ro-fim"><small>{[c.responsavel || loja.nome, c.documento, c.endereco].filter(Boolean).join(' · ')}</small><ul>{paga.map((x) => <li key={x}>{x}</li>)}</ul></div>
  </footer>;
}
