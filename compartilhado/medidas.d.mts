type Opcoes = { nome: string; valores: { nome: string; cor?: string }[] }[]; type Guia = { colunas: string[]; linhas: string[][]; dica: string };
export type Modelo = { nome: string; se: RegExp; colunas: string[]; dica: string };
export const MODELOS: Modelo[];
export function modeloDe(opcoes: Opcoes): { modelo: Modelo; opcao: Opcoes[number] } | null;
export function guiaPara(opcoes: Opcoes, modelo?: Modelo | null): Guia;
export function escolhaDoGuia(guia: Guia | null, opcoes: Opcoes): number;
export function igual(a: string, b: string): boolean;
