import { useState } from 'react';

const escrito = (c: number | null) => (c === null ? '' : (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }));
/** Aceita 1.234,56, 1234.56 e 1234. */
export function lerDinheiro(t: string): number | null {
  const s = t.replace(/[^\d.,]/g, ''); if (!s) return null;
  const v = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : s;
  const n = Math.round(Number(v) * 100); return Number.isFinite(n) ? n : null;
}
export function Dinheiro({ valor, muda, ...resto }: { valor: number | null; muda: (v: number | null) => void; placeholder?: string; required?: boolean; 'aria-label'?: string }) {
  const [t, setT] = useState<string | null>(null);
  return <span className="dinheiro"><i aria-hidden="true">R$</i><input inputMode="decimal" {...resto} value={t ?? escrito(valor)} onFocus={() => setT(escrito(valor))} onChange={(e) => { setT(e.target.value); muda(lerDinheiro(e.target.value)); }} onBlur={() => setT(null)} /></span>;
}
