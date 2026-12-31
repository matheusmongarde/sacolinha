export function pascoa(ano: number): Date;
export function blackFriday(ano: number): Date;
export type DataBoa = { nome: string; dia: number; faltam: number; comeca: number; acaba: number };
export function proximasDatas(agora?: number, quantas?: number): DataBoa[];
