type Cupom = { codigo: string; tipo: 'percentual' | 'valor' | 'frete'; valor: number; minimo: number };
export function fraseDoCupom(c: Cupom): string;
export function escrever(modelo: string, x: { nome: string; produto?: string | null; cupom?: Cupom | null }): string;
