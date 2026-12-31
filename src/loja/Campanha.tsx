import { useEffect, useState } from 'react';
import type { CampanhaLoja } from '../modelo';
import { dinheiro, para } from '../util';

const quando = (t: number) => new Date(t).toLocaleString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
/** Quanto falta, de segundo em segundo. Quem usa leitor de tela ouve só o dia e a hora em que acaba. */
function Relogio({ ate }: { ate: number }) {
  const [agora, setAgora] = useState(Date.now()); useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 1000); return () => clearInterval(t); }, []);
  const s = Math.max(0, Math.floor((ate - agora) / 1000)); const d = Math.floor(s / 86400); const l: [number, string][] = [...(d ? [[d, d === 1 ? 'dia' : 'dias'] as [number, string]] : []), [Math.floor(s / 3600) % 24, 'h'], [Math.floor(s / 60) % 60, 'min'], ...(d ? [] : [[s % 60, 's'] as [number, string]])];
  return <span className="ca-tempo"><span className="so-leitor">Até {quando(ate)}</span>{l.map(([n, u]) => <span key={u} aria-hidden="true"><b>{String(n).padStart(u.startsWith('dia') ? 1 : 2, '0')}</b>{u}</span>)}</span>;
}
/** A faixa no alto da loja enquanto a campanha vale. */
export const Faixa = ({ c, link }: { c: CampanhaLoja; link: boolean }) => <aside className="ca-faixa" aria-label={c.nome}><p><b>{c.nome}</b>{c.frase && <span>{c.frase}</span>}{c.frete !== null && <span>Frete grátis{c.frete > 0 && ` a partir de ${dinheiro(c.frete)}`}</span>}</p>{c.conta && <Relogio ate={c.acaba} />}{link && <a {...para(c.tudo ? '/produtos' : '/ofertas')}>Ver ofertas</a>}</aside>;
