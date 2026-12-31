const dv = (n, pesos) => { const r = pesos.reduce((a, p, i) => a + p * n[i], 0) % 11; return r < 2 ? 0 : 11 - r; };
const seq = (de, ate) => Array.from({ length: de - ate + 1 }, (_, i) => de - i);
export function cpfValido(s) {
  if (!/^\d{11}$/.test(s) || /^(\d)\1+$/.test(s)) return false;
  const n = [...s].map(Number);
  return dv(n, seq(10, 2)) === n[9] && dv(n, seq(11, 2)) === n[10];
}
export function cnpjValido(s) {
  if (!/^[0-9A-Z]{12}\d{2}$/.test(s) || /^(.)\1+$/.test(s)) return false;
  const n = [...s].map((c) => c.charCodeAt(0) - 48); // CNPJ com letras: vale o código da letra menos 48
  const p = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  return dv(n, p) === n[12] && dv(n, [6, ...p]) === n[13];
}
