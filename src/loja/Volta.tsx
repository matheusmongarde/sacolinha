import { useEffect, useRef, useState } from 'react';
import { api, para } from '../util';
import type { Item } from './Sacola';

/** O link do lembrete: monta a sacola neste aparelho e vai para o fim da compra. */
export function VoltaSacola({ codigo, pronta }: { codigo: string; pronta: (l: Item[], cupom: string | null) => void }) {
  const [erro, setErro] = useState(''); const f = useRef(pronta); f.current = pronta;
  useEffect(() => { let vivo = true; api<{ itens: Item[]; cupom: string | null }>('GET', `/sacola/${codigo}`).then((r) => { if (!vivo) return; if (r.itens.length) f.current(r.itens, r.cupom); else setErro('Esses produtos acabaram'); }, (e) => { if (vivo) setErro(e.status === 404 ? 'Essa sacola não existe mais' : e.message); }); return () => { vivo = false; }; }, [codigo]);
  return <main className="so-aviso">{erro && <><h1>{erro}</h1><a className="botao" {...para('/')}>Ver a loja</a></>}</main>;
}
/** Abrir o link não basta: alguns e-mails abrem os links sozinhos para conferir. */
export function PararLembretes({ codigo }: { codigo: string }) {
  const [feito, setFeito] = useState(false); const [erro, setErro] = useState('');
  return <main className="so-aviso"><h1>{feito ? 'Pronto, paramos' : 'Parar os lembretes?'}</h1><p>{feito ? 'Você só recebe e-mail sobre os pedidos que fizer.' : 'Os avisos dos seus pedidos continuam chegando.'}</p>{erro && <p className="erro" role="alert">{erro}</p>}{feito ? <a className="botao" {...para('/')}>Ver a loja</a> : <button type="button" className="botao" onClick={() => { setErro(''); api('POST', `/parar/${codigo}`, {}).then(() => setFeito(true), (e) => setErro(e.message)); }}>Parar os lembretes</button>}</main>;
}
