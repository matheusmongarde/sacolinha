import { api, zap } from '../util';
import { faz as haQuanto, Ic, usePainel, usePode } from './comum';

/** Alguém da equipe já chamou esta pessoa nas últimas duas semanas? */
export function useFalado() { const { falados } = usePainel(); return (tel: string) => { const x = falados[tel.replace(/\D/g, '')]; return x && Date.now() - x.quando < 14 * 864e5 ? x : null; }; }
export const falouDiz = (x: { por: string; quando: number }) => `${x.por.split(' ')[0]} chamou ${haQuanto(x.quando)}`;
/** Abre a conversa com a mensagem pronta e guarda quem chamou, para a equipe não chamar a mesma pessoa duas vezes. */
export function Chamar({ tel, texto, motivo, nome = 'Chamar', forte = false, grande = false, depois }: { tel: string; texto: string; motivo: string; nome?: string; forte?: boolean; grande?: boolean; depois?: () => void }) {
  const { recarregar } = usePainel(); const { faz } = usePode(); if (!tel || !faz('contato')) return null;
  return <a className={`bt ${forte ? 'forte' : ''} ${grande ? '' : 'pequeno'}`} href={zap(tel, texto)} target="_blank" rel="noreferrer" onClick={() => { api('POST', `/painel/clientes/${tel.replace(/\D/g, '')}/falei`, { motivo }).then(() => { depois?.(); return recarregar(); }, () => undefined); }}><Ic n="zap" t={grande ? 17 : 15} />{nome}</a>;
}
