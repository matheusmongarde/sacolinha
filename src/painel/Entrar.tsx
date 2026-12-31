import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import type { Foto, Loja, Produto } from '../modelo';
import { letra } from '../loja/letra';
import { useTom } from '../loja/tom';
import { api, copiar, para, srcFoto } from '../util';
import { Ic } from './comum';

const COMANDO = 'npm run nova-senha';
type Vista = { loja: Loja; produtos: Produto[]; maisVendidos?: number[] };
/** O produto que recebe quem chega: o mais vendido que já está sem fundo. */
const daCapa = (v: Vista): Foto | undefined => { const l = (v.maisVendidos ?? []).map((id) => v.produtos.find((p) => p.id === id)).concat(v.produtos); return l.flatMap((p) => p?.fotos.find((f) => f.recortada) ?? [])[0]; };

/** A porta do painel, com a cara da loja que está do outro lado. */
export function Entrar({ pronto, porEmail }: { pronto: () => void; porEmail: boolean }) {
  const [passo, setPasso] = useState<'entrar' | 'esqueci' | 'codigo'>('entrar'); const [email, setEmail] = useState(''); const [erro, setErro] = useState(''); const [indo, setIndo] = useState(false); const [ve, setVe] = useState(false); const [foi, setFoi] = useState(false);
  const [vista, setVista] = useState<Vista | null>(null); useEffect(() => { api<Vista>('GET', '/loja').then(setVista, () => undefined); }, []);
  const foto = vista ? daCapa(vista) : undefined; const tom = useTom(foto); const nome = vista?.loja.nome ?? '';
  const vai = (p: typeof passo) => { setPasso(p); setErro(''); setVe(false); };
  const dentro = () => { if (new URLSearchParams(window.location.search).get('volta') === 'conta') window.location.replace('/conta'); else pronto(); };
  const manda = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const d = Object.fromEntries(new FormData(e.currentTarget)); setIndo(true); setErro('');
    try { if (passo === 'esqueci') { await api('POST', '/senha/codigo', { email }); vai('codigo'); } else { await api('POST', passo === 'entrar' ? '/entrar' : '/senha/nova', { ...d, email }); dentro(); return; } } catch (x) { setErro((x as Error).message); } setIndo(false);
  };
  const senha = (rotulo: string, nova: boolean) => <label>{rotulo}<span className="ent-senha"><input name="senha" type={ve ? 'text' : 'password'} required minLength={nova ? 8 : undefined} placeholder={nova ? '8 letras ou mais' : undefined} autoComplete={nova ? 'new-password' : 'current-password'} /><button type="button" onClick={() => setVe(!ve)}>{ve ? 'Esconder' : 'Mostrar'}</button></span></label>;
  const terminal = passo === 'esqueci' && !porEmail;
  return <main className={foto ? 'entrar com' : 'entrar'}>
    <section className="ent-lado">{vista && (vista.loja.pagina.logo || !foto) && <a className="ent-marca" {...para('/')}>{vista.loja.pagina.logo ? <img src={srcFoto(vista.loja.pagina.logo)} alt={nome} /> : <b style={letra(vista.loja.visual.fonte)}>{nome}</b>}</a>}
      <form key={passo} onSubmit={manda}>
        <h1>{passo === 'entrar' ? 'Entrar no painel' : passo === 'esqueci' ? 'Esqueci a senha' : 'Criar senha nova'}</h1>
        {terminal ? <><p>No computador onde a loja está, abra o terminal na pasta dela, cole isto e aperte Enter:</p>
          <button type="button" className="ent-comando" onClick={async () => { if (await copiar(COMANDO)) { setFoi(true); setTimeout(() => setFoi(false), 2200); } }}><span>{COMANDO}</span><b role="status">{foi ? 'Copiado' : 'Copiar'}</b></button>
          <p>Trabalha na equipe? Quem é dono da loja troca a sua senha em Configurações, Equipe.</p></>
          : passo === 'codigo' ? <><p>Se <b>{email}</b> tem conta aqui, o código chega em instantes. Olhe também o spam.</p><label>Código de 6 números<input name="codigo" inputMode="numeric" autoComplete="one-time-code" required maxLength={8} autoFocus /></label>{senha('Senha nova', true)}</>
            : <><label>E-mail<input name="email" type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus={!email} /></label>{passo === 'entrar' && senha('Senha', false)}</>}
        {erro && <p className="ruim" role="alert">{erro}</p>}
        {!terminal && <button className="bt forte" disabled={indo}>{indo ? 'Um instante' : passo === 'entrar' ? 'Entrar' : passo === 'esqueci' ? 'Mandar o código' : 'Trocar e entrar'}</button>}
        {passo === 'entrar' ? <button type="button" className="ent-outro" onClick={() => vai('esqueci')}>Esqueci a senha</button> : <button type="button" className="ent-outro" onClick={() => vai(passo === 'codigo' ? 'esqueci' : 'entrar')}>{passo === 'codigo' ? 'Não chegou? Mandar outro' : 'Voltar'}</button>}
      </form>
      <a className="ent-loja" {...para('/')}>Ver a loja<Ic n="fora" t={15} /></a></section>
    {foto && <aside className="ent-capa" style={{ ...tom, '--letras': Math.max(4, nome.length) } as CSSProperties} aria-hidden="true"><i /><b style={letra(vista!.loja.visual.fonte)}>{nome}</b><img src={srcFoto(foto.arquivo)} alt="" /></aside>}
  </main>;
}
