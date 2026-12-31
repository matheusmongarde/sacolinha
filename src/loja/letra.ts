import { FONTES } from '../../compartilhado/tipos.mjs';

export const letra = (id: string) => { const f = FONTES.find((x) => x.id === id) || FONTES[0]; return { fontFamily: `${f.id}, corpo, sans-serif`, fontWeight: f.peso, fontStyle: 'italico' in f && f.italico ? 'italic' : 'normal' }; };

/** Todas as formas de quebrar um texto em até `max` linhas. */
export function quebras(palavras: string[], max: number): string[] {
  if (max === 1 || palavras.length === 1) return [palavras.join(' ')];
  const l = [palavras.join(' ')];
  for (let i = 1; i < palavras.length; i += 1) for (const r of quebras(palavras.slice(i), max - 1)) l.push(`${palavras.slice(0, i).join(' ')}\n${r}`);
  return l;
}
