import { para, voltarPara } from '../util';
import { Icone } from './comum';

const ABAS = [['', 'Início'], ['compras', 'Compras'], ['enderecos', 'Endereços'], ['dados', 'Seus dados']] as const; export type AbaConta = (typeof ABAS)[number][0];
export const Abas = ({ aba, selos }: { aba: AbaConta; selos: number }) => <nav aria-label="Sua conta">{ABAS.map(([k, n]) => <a key={k} {...para(k ? `/conta/${k}` : '/conta')} aria-current={aba === k ? 'page' : undefined}>{n}{k === 'compras' && selos > 0 && <b aria-label={`, ${selos} com novidade`}>{selos}</b>}</a>)}</nav>;
/** O topo de tudo que fica dentro da conta: voltar e as mesmas abas. Quem abriu pelo e-mail, sem entrar, volta para a loja. */
export const TopoDentro = ({ dela, selos, area = '/conta', reserva }: { dela: boolean; selos: number; area?: string; reserva?: string }) => <header className="co-cabeca dentro"><button type="button" className="pg-volta" onClick={() => voltarPara(area, reserva ?? (dela ? '/conta/compras' : '/'))}><Icone n="antes" t={18} />Voltar</button>{dela && <Abas aba="compras" selos={selos} />}</header>;
