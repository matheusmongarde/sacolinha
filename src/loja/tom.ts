import { useEffect, useState, type CSSProperties } from 'react';
import { tintaPara } from '../../compartilhado/cores.mjs';
import type { Foto } from '../modelo';
import { srcFoto } from '../util';

// A cor do ambiente nasce da foto: acha a cor viva que mais aparece no produto e guarda matiz e força (oklch).
// O claro e o escuro de cada fundo ficam no CSS, então qualquer foto dá um fundo que combina e deixa ler.
type Tom = { h: number; c: number };
const lidos = new Map<string, Promise<Tom>>(); const prontos = new Map<string, Tom>();

export function lerTom(img: CanvasImageSource): Tom & { vazia?: boolean } {
  const L = 56; const t = document.createElement('canvas'); t.width = L; t.height = L; const x = t.getContext('2d', { willReadFrequently: true })!; x.drawImage(img, 0, 0, L, L);
  const d = x.getImageData(0, 0, L, L).data; const faixas = Array.from({ length: 24 }, () => ({ a: 0, b: 0, p: 0, n: 0 })); let todos = 0;
  const reto = (v: number) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 200) continue; todos += 1;
    const r = reto(d[i]); const g = reto(d[i + 1]); const b = reto(d[i + 2]);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b); const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b); const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s; const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s; const c = Math.hypot(A, B);
    if (c < 0.035) continue;
    const f = faixas[Math.floor((((Math.atan2(B, A) * 180) / Math.PI + 360) % 360) / 15)]; f.a += A * c; f.b += B * c; f.p += c; f.n += 1;
  }
  const viva = faixas.reduce((x1, y) => (y.p > x1.p ? y : x1)); if (!todos || viva.n < todos * 0.03) return { h: 90, c: 0.008, vazia: !todos };
  return { h: ((Math.atan2(viva.b, viva.a) * 180) / Math.PI + 360) % 360, c: Math.min(0.13, Math.hypot(viva.a, viva.b) / viva.p) };
}
const buscar = (arquivo: string) => {
  let p = lidos.get(arquivo);
  if (!p) { p = new Promise<Tom>((ok) => { const i = new Image();
    // O Safari avisa que a foto chegou antes de ela poder ser lida: aí a leitura sai em branco. Espera decodificar e, se vier vazia, lê de novo.
    i.onload = async () => { let t: ReturnType<typeof lerTom> = { h: 90, c: 0.008 }; await i.decode().catch(() => undefined); for (let vez = 0; vez < 10; vez += 1) { try { t = lerTom(i); } catch { break; /* foto que o navegador não deixa ler fica no cinza */ } if (!t.vazia) break; await new Promise((r) => { setTimeout(r, 60 + vez * 60); }); } prontos.set(arquivo, t); ok(t); }; i.onerror = () => ok({ h: 90, c: 0.008 }); i.src = srcFoto(arquivo); }); lidos.set(arquivo, p); }
  return p;
};

const daTela = new WeakMap<HTMLCanvasElement, Tom>();
/** A cor de um recorte que ainda nem foi enviado. */
export function tomDe(c: HTMLCanvasElement): CSSProperties { let t = daTela.get(c); if (!t) { t = lerTom(c); daTela.set(c, t); } return { '--h': t.h.toFixed(1), '--c': t.c.toFixed(3) } as CSSProperties; }
/** A foto acabou de subir: a cor já é conhecida, não precisa ler de novo. */
export const guardarTom = (arquivo: string, c: HTMLCanvasElement) => { tomDe(c); prontos.set(arquivo, daTela.get(c)!); };

/** As variáveis de cor de uma foto. Se o dono escolheu o fundo daquela foto, vale o dele. */
export function useTom(foto?: Foto): CSSProperties {
  const a = foto?.arquivo; const [, vira] = useState(0);
  useEffect(() => { if (!a || prontos.has(a)) return undefined; let vivo = true; buscar(a).then(() => { if (vivo) vira((n) => n + 1); }); return () => { vivo = false; }; }, [a]);
  const t = (a && prontos.get(a)) || { h: 90, c: 0.008 };
  return { '--h': t.h.toFixed(1), '--c': t.c.toFixed(3), ...(foto?.fundo ? { '--campo': foto.fundo, '--campo-claro': foto.fundo, '--sobre': tintaPara(foto.fundo), '--nome': tintaPara(foto.fundo) } : {}) } as CSSProperties;
}
