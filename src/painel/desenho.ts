import { tintaPara } from '../../compartilhado/cores.mjs';
import { FONTES } from '../../compartilhado/tipos.mjs';
import { quebras } from '../loja/letra';
import { lerTom } from '../loja/tom';

export type Arranjo = 'atras' | 'preco' | 'limpa';
export type Fundo = 'produto' | 'loja' | 'claro' | 'escuro';
export type Pedido = { arranjo: Arranjo; fundo: Fundo; texto: string; frase: string; preco: string; de: string; loja: string; fonte: string; cor: { fundo: string; ponto: string }; fundoDaFoto: string | null };
export type Imagem = { img: HTMLImageElement; x: number; y: number; w: number; h: number; recortada: boolean };
export const FORMATOS = { post: { nome: 'Post', w: 1080, h: 1350, cima: 70, baixo: 70 }, story: { nome: 'Story', w: 1080, h: 1920, cima: 250, baixo: 330 } } as const;

/** Abre a foto e acha onde o produto começa e termina: recorte com sobra em volta sairia pequeno. */
export async function abrirFoto(src: string, recortada: boolean): Promise<Imagem> {
  const img = new Image(); img.src = src; await img.decode(); const w = img.naturalWidth; const h = img.naturalHeight; if (!recortada) return { img, x: 0, y: 0, w, h, recortada };
  const e = Math.min(1, 240 / Math.max(w, h)); const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * e)); c.height = Math.max(1, Math.round(h * e)); const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(img, 0, 0, c.width, c.height); const d = x.getImageData(0, 0, c.width, c.height).data;
  let a = c.width; let b = c.height; let m = 0; let n = 0; for (let j = 0; j < c.height; j += 1) for (let i = 0; i < c.width; i += 1) if (d[(j * c.width + i) * 4 + 3] > 24) { a = Math.min(a, i); b = Math.min(b, j); m = Math.max(m, i + 1); n = Math.max(n, j + 1); }
  return m > a ? { img, x: a / e, y: b / e, w: (m - a) / e, h: (n - b) / e, recortada } : { img, x: 0, y: 0, w, h, recortada };
}

type Cores = { campo: string; claro: string; tinta: string; nome: string };
function coresDe(p: Pedido, f: Imagem): Cores {
  const liso = (c: string): Cores => { const t = tintaPara(c); return { campo: c, claro: `color-mix(in srgb, ${c} 80%, ${t === '#ffffff' ? '#000' : '#fff'})`, tinta: t, nome: t }; };
  if (p.fundo === 'loja') return liso(p.cor.fundo); if (p.fundo === 'claro') return { campo: '#f3f3f0', claro: '#ffffff', tinta: '#151617', nome: '#151617' }; if (p.fundo === 'escuro') return { campo: '#151617', claro: '#24262a', tinta: '#f6f6f4', nome: '#f6f6f4' }; if (p.fundoDaFoto) return liso(p.fundoDaFoto);
  const { h, c } = lerTom(f.img); return { campo: `oklch(.8 ${c} ${h})`, claro: `oklch(.925 ${c * 0.42} ${h})`, tinta: '#151617', nome: '#ffffff' };
}

type Escrito = { linhas: string[]; t: number; alto: number };
/** Desenha a arte inteira. As duas medidas usam a mesma ideia, cada uma no seu espaço. */
export async function desenhar(c: HTMLCanvasElement, qual: keyof typeof FORMATOS, p: Pedido, f: Imagem) {
  const F = FORMATOS[qual]; const { w: W, h: H } = F; const letra = FONTES.find((x) => x.id === p.fonte) ?? FONTES[0]; const estilo = `${'italico' in letra && letra.italico ? 'italic ' : ''}${letra.peso}`; const fam = `${letra.id}, corpo, sans-serif`;
  await Promise.all([document.fonts.load(`${estilo} 100px ${letra.id}`, `${p.texto}R$0`), document.fonts.load('600 40px corpo', 'Aa'), document.fonts.load('400 40px corpo', 'Aa')]).catch(() => undefined);
  const tela = document.createElement('canvas'); tela.width = W; tela.height = H; const x = tela.getContext('2d')!; const k = coresDe(p, f); const M = 64; const cima = F.cima; const fim = H - F.baixo; const dito = 'maiuscula' in letra ? p.texto.toLocaleUpperCase('pt-BR') : p.texto;
  const cor = (v: string) => { if (!v.startsWith('color-mix')) return v; const s = document.createElement('i'); s.style.color = v; document.body.append(s); const r = getComputedStyle(s).color; s.remove(); return r; };
  /** O maior tamanho em que o texto cabe na caixa, quebrando onde fica melhor. */
  const caber = (t: string, w: number, h: number, linhas: number, teto = 900): Escrito => { let m: Escrito = { linhas: [t], t: 0, alto: 0 }; for (const q of quebras(t.trim().split(/\s+/).slice(0, 8), linhas)) { const l = q.split('\n'); x.font = `${estilo} 100px ${fam}`; x.letterSpacing = '-3px'; const lar = Math.max(...l.map((y) => x.measureText(y).width)); const s = Math.min((w / lar) * 100, h / (l.length * 0.92), teto); if (s > m.t * 1.02) m = { linhas: l, t: s, alto: l.length * s * 0.92 }; } return m; };
  const escreve = (e: Escrito, y: number) => { x.font = `${estilo} ${e.t}px ${fam}`; x.letterSpacing = `${-e.t * 0.03}px`; x.textAlign = 'center'; x.textBaseline = 'middle'; e.linhas.forEach((l, i) => x.fillText(l, W / 2, y + e.t * 0.92 * (i + 0.53))); x.letterSpacing = '0px'; };
  const linha = (t: string, y: number, tam: number, peso = 600, lado: CanvasTextAlign = 'center') => { x.letterSpacing = '0px'; x.font = `${peso} ${tam}px corpo, sans-serif`; x.textAlign = lado; x.textBaseline = 'alphabetic'; let s = tam; while (x.measureText(t).width > W - M * 2 && s > 18) { s -= 2; x.font = `${peso} ${s}px corpo, sans-serif`; } x.fillText(t, lado === 'center' ? W / 2 : lado === 'left' ? M : W - M, y); };
  const produto = (cy: number, w: number, h: number) => {
    if (f.recortada) { const e = Math.min(w / f.w, h / f.h); const a = f.w * e; const b = f.h * e; x.save(); x.shadowColor = 'rgb(0 0 0 / .28)'; x.shadowBlur = 60; x.shadowOffsetY = 40; x.drawImage(f.img, f.x, f.y, f.w, f.h, (W - a) / 2, cy - b / 2, a, b); x.restore(); return; }
    // Foto com fundo: vira um quadro, cortada pelo meio.
    const e = Math.max(w / f.w, h / f.h); const sw = w / e; const sh = h / e; x.save(); x.beginPath(); x.roundRect((W - w) / 2, cy - h / 2, w, h, 44); x.clip(); x.drawImage(f.img, f.x + (f.w - sw) / 2, f.y + (f.h - sh) / 2, sw, sh, (W - w) / 2, cy - h / 2, w, h); x.restore();
  };
  const bola = (cy: number, r: number) => { if (!f.recortada) return; x.fillStyle = cor(k.claro); x.globalAlpha = 0.62; x.beginPath(); x.arc(W / 2, cy, r, 0, 7); x.fill(); x.globalAlpha = 1; };
  const marca = (y: number, lado: CanvasTextAlign = 'center') => { x.fillStyle = k.tinta; linha(p.loja, y, 40, 600, lado); };
  const valor = (y: number, tam: number) => { if (!p.preco) return; x.letterSpacing = '0px'; x.fillStyle = k.tinta; if (!p.de) { linha(p.preco, y, tam); return; } x.font = `400 ${tam * 0.62}px corpo, sans-serif`; const a = x.measureText(p.de).width; x.font = `600 ${tam}px corpo, sans-serif`; const b = x.measureText(p.preco).width; const x0 = (W - a - b - 24) / 2; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillText(p.preco, x0 + a + 24, y); x.font = `400 ${tam * 0.62}px corpo, sans-serif`; x.globalAlpha = 0.7; x.fillText(p.de, x0, y); x.fillRect(x0, y - tam * 0.21, a, 4); x.globalAlpha = 1; };
  x.fillStyle = cor(k.campo); x.fillRect(0, 0, W, H); const area = fim - cima;
  if (p.arranjo === 'atras') {
    const e = caber(dito, W - M * 1.2, area * 0.36, 3); const pe = p.frase ? 150 : 100; const cy = cima + e.alto * (f.recortada ? 0.72 : 1) + (fim - pe - cima - e.alto * (f.recortada ? 0.72 : 1)) / 2; const alto = (fim - pe - cy) * 2; bola(cy, Math.min(W * 0.4, alto * 0.47)); x.fillStyle = k.nome; escreve(e, cima); produto(cy + (f.recortada ? 0 : 14), W * (f.recortada ? 0.94 : 0.84), alto * (f.recortada ? 0.98 : 0.92));
    if (p.frase) { x.fillStyle = k.tinta; linha(p.frase, fim - 84, 42, 400); } if (p.preco) { x.fillStyle = k.tinta; x.font = '600 58px corpo'; linha(p.preco, fim, 58, 600, 'left'); marca(fim, 'right'); } else marca(fim);
  } else if (p.arranjo === 'preco') {
    const grande = caber(p.preco || dito, W - M * 1.4, area * 0.25, p.preco ? 1 : 2); const y = fim - (p.de ? 66 : 10) - grande.alto; const cabeca = cima + 50; const base = y - (p.frase ? 164 : 104); const cy = (cabeca + 20 + base) / 2; const alto = base - cabeca - 40; bola(cy, Math.min(W * 0.42, alto * 0.5)); marca(cabeca - 6); produto(cy, W * 0.88, alto * 0.96);
    x.fillStyle = k.tinta; if (p.preco) linha(p.texto, y - (p.frase ? 98 : 40), 54); if (p.frase) linha(p.frase, y - 38, 40, 400); x.fillStyle = k.nome; escreve(grande, y); x.fillStyle = k.tinta; if (p.de) { x.globalAlpha = 0.8; linha(`antes ${p.de}`, fim, 40, 400); x.globalAlpha = 1; }
  } else {
    const e = caber(dito, W - M * 3, area * 0.16, 2, 150); const pe = (p.preco ? 76 : 0) + (p.frase ? 62 : 0); const y = fim - pe - e.alto; const base = y - 40; const cabeca = cima + 60; const cy = (cabeca + base) / 2; const alto = base - cabeca; bola(cy, Math.min(W * 0.43, alto * 0.5)); marca(cima + 30); produto(cy, W * 0.86, alto * 0.94); x.fillStyle = k.tinta; escreve(e, y); if (p.frase) linha(p.frase, fim - (p.preco ? 80 : 6), 42, 400); valor(fim - 2, 56);
  }
  c.width = W; c.height = H; c.getContext('2d')!.drawImage(tela, 0, 0);
}
