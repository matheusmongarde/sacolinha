export const ORDEM: string[];
export const NA_ABERTURA: number;
export function naOrdem(ordem?: string[]): string[];
export function daAbertura<T extends { id: number; fotos: unknown[]; vitrine: boolean }>(produtos: T[], ordem?: number[]): T[];
