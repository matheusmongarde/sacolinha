/** Erro que a pessoa pode ler. Qualquer outro vira "Algo deu errado aqui". */
export class Aviso extends Error {
  constructor(texto, status = 400, extra = {}) { super(texto); this.status = status; this.extra = extra; }
}
export const texto = (v, max, nome, obrigatorio = false) => {
  const t = typeof v === 'string' ? v.trim() : '';
  if (obrigatorio && !t) throw new Aviso(`Preencha: ${nome}.`);
  if (t.length > max) throw new Aviso(`${nome}: use até ${max} letras.`);
  return t;
};
export const centavos = (v, nome, { vazio = false, min = 0 } = {}) => {
  if (vazio && (v === null || v === undefined || v === '')) return null;
  if (!Number.isInteger(v) || v < min || v > 100_000_000) throw new Aviso(`${nome}: valor inválido.`);
  return v;
};
