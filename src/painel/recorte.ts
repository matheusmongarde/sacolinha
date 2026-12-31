import { api, Erro, srcFoto } from '../util';

// Tirar o fundo tem três passos: achar o produto (modelo na loja, ou pela cor do fundo quando ele não roda),
// corrigir com o pincel se precisar, e limpar a cor que o fundo deixou na borda.
const LADO = 1600;
const VISTO = 1024;

const tela = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export const copia = (o: HTMLCanvasElement) => { const c = tela(o.width, o.height); c.getContext('2d')!.drawImage(o, 0, 0); return c; };

type Estado = { nivel: 'forte' | 'leve' | null; pronto: boolean; baixando: boolean; quanto: number; megas: number; erro: string };
export type Passo = { fase: 'baixando'; quanto: number; megas: number } | { fase: 'achando' };
export class SemModelo extends Error {}

/** Pede para a loja achar o produto. A resposta é uma máscara do tamanho da foto: opaca onde é produto. */
export async function acharProduto(o: HTMLCanvasElement, aviso: (p: Passo) => void, vale: () => boolean = () => true): Promise<HTMLCanvasElement> {
  let e = await api<Estado>('GET', '/painel/recorte'); if (!e.nivel) throw new SemModelo('Neste computador o tira-fundo trabalha só pela cor do fundo.');
  if (!e.pronto) {
    e = await api<Estado>('POST', '/painel/recorte/baixar', {});
    while (!e.pronto) { if (!vale()) throw new Error('Cancelado'); if (e.erro) throw new SemModelo(e.erro); aviso({ fase: 'baixando', quanto: e.quanto, megas: e.megas }); await new Promise((ok) => setTimeout(ok, 700)); e = await api<Estado>('GET', '/painel/recorte'); }
  }
  aviso({ fase: 'achando' });
  const p = tela(VISTO, VISTO); const x = p.getContext('2d', { willReadFrequently: true })!; x.fillStyle = '#fff'; x.fillRect(0, 0, VISTO, VISTO); x.imageSmoothingQuality = 'high'; x.drawImage(o, 0, 0, VISTO, VISTO);
  const d = x.getImageData(0, 0, VISTO, VISTO); const rgb = new Uint8Array(VISTO * VISTO * 3); for (let i = 0; i < VISTO * VISTO; i += 1) { rgb[i * 3] = d.data[i * 4]; rgb[i * 3 + 1] = d.data[i * 4 + 1]; rgb[i * 3 + 2] = d.data[i * 4 + 2]; }
  let r: Response; try { r = await fetch('/api/painel/recorte', { method: 'POST', headers: { 'x-loja': '1', 'content-type': 'application/octet-stream' }, body: rgb }); } catch { throw new Erro('Sem conexão com a loja. Confira a internet e tente de novo.', 0, {}); }
  if (!r.ok) throw new Erro((await r.json().catch(() => ({}))).erro || 'Não consegui tirar o fundo dessa foto.', r.status, {});
  const alfa = new Uint8Array(await r.arrayBuffer()); for (let i = 0; i < alfa.length; i += 1) { d.data[i * 4] = 0; d.data[i * 4 + 1] = 0; d.data[i * 4 + 2] = 0; d.data[i * 4 + 3] = alfa[i] < 10 ? 0 : alfa[i] > 245 ? 255 : alfa[i]; }
  x.putImageData(d, 0, 0); const m = tela(o.width, o.height); const y = m.getContext('2d', { willReadFrequently: true })!; y.imageSmoothingQuality = 'high'; y.drawImage(p, 0, 0, m.width, m.height); return m;
}

export const vazia = (m: HTMLCanvasElement) => { const d = m.getContext('2d')!.getImageData(0, 0, m.width, m.height).data; let s = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 128) s += 1; return s < d.length / 4 * 0.004; };

/** Junta foto e máscara. Na borda, pelo e tecido misturam a cor do fundo antigo: ali entra a cor de dentro do produto. */
export function montar(o: HTMLCanvasElement, m: HTMLCanvasElement): { canvas: HTMLCanvasElement; x: number; y: number } {
  const w = o.width; const h = o.height; const n = w * h; const img = o.getContext('2d')!.getImageData(0, 0, w, h); const c = img.data; const a = m.getContext('2d')!.getImageData(0, 0, w, h).data; const L = w + 1;
  const somar = (v: (i: number) => number) => { const s = new Float64Array(L * (h + 1)); for (let y = 0; y < h; y += 1) { let l = 0; for (let x = 0; x < w; x += 1) { l += v(y * w + x); s[(y + 1) * L + x + 1] = s[y * L + x + 1] + l; } } return s; };
  const janela = (x: number, y: number, r: number) => [Math.max(0, y - r) * L, Math.min(h, y + r + 1) * L, Math.max(0, x - r), Math.min(w, x + r + 1)] as const;
  const ler = (s: Float64Array, [a0, a1, b0, b1]: readonly [number, number, number, number]) => s[a1 + b1] - s[a0 + b1] - s[a1 + b0] + s[a0 + b0];
  const fora = somar((i) => (a[i * 4 + 3] < 16 ? 1 : 0)); const falho = somar((i) => (a[i * 4 + 3] < 248 ? 1 : 0)); const dentro = new Uint8Array(n);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) dentro[y * w + x] = ler(falho, janela(x, y, 2)) === 0 ? 1 : 0;
  const peso = somar((i) => dentro[i]); const cor = [0, 1, 2].map((k) => somar((i) => (dentro[i] ? c[i * 4 + k] : 0)));
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const i = y * w + x; let alfa = Math.min(c[i * 4 + 3], a[i * 4 + 3]);
    // Dúvida no miolo, longe de qualquer fundo, é produto: fica inteira e com a cor dela.
    if (alfa > 60 && !dentro[i] && x > 9 && y > 9 && x < w - 10 && y < h - 10 && ler(fora, janela(x, y, 9)) === 0) alfa = c[i * 4 + 3];
    else if (alfa && !dentro[i]) {
      const perto = ler(peso, janela(x, y, 1)) / 9;
      for (const r of [2, 4, 8, 14, 24]) { const j = janela(x, y, r); const p = ler(peso, j); if (p < (r < 24 ? r * r * 0.12 : 1)) continue; for (let k = 0; k < 3; k += 1) c[i * 4 + k] = c[i * 4 + k] * perto + (ler(cor[k], j) / p) * (1 - perto); break; }
    }
    c[i * 4 + 3] = alfa;
  }
  const s = tela(w, h); s.getContext('2d')!.putImageData(img, 0, 0); return apertado(s);
}

export async function abrirFoto(arquivo: Blob): Promise<HTMLCanvasElement> {
  let b: ImageBitmap;
  try { b = await createImageBitmap(arquivo, { imageOrientation: 'from-image' }); } catch { throw new Error('Não consegui abrir essa foto. Mande em JPG, PNG ou WebP.'); }
  const k = Math.min(1, LADO / Math.max(b.width, b.height)); const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k));
  const x = c.getContext('2d', { willReadFrequently: true })!; x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, c.width, c.height); b.close();
  return c;
}

/** Já veio sem fundo? Olha se os cantos são transparentes. */
export function jaRecortada(c: HTMLCanvasElement) {
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data; const w = c.width; const h = c.height;
  return [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]].filter(([x, y]) => d[(y * w + x) * 4 + 3] < 10).length >= 3;
}

/** Corta a sobra transparente em volta e diz de onde o pedaço saiu. */
function apertado(c: HTMLCanvasElement) {
  const { width: w, height: h } = c; const d = c.getContext('2d')!.getImageData(0, 0, w, h).data; let x0 = w; let y0 = h; let x1 = 0; let y1 = 0;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (d[(y * w + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0 || y1 <= y0) return { canvas: c, x: 0, y: 0 };
  const s = tela(x1 - x0 + 1, y1 - y0 + 1); s.getContext('2d')!.drawImage(c, -x0, -y0); return { canvas: s, x: x0, y: y0 };
}

// Cópia sem o granulado da câmera, para comparar cor com cor. Diminuir e aumentar serve em todo navegador, `filter` não.
function semGranulado(o: HTMLCanvasElement) {
  const p = document.createElement('canvas'); p.width = Math.max(1, Math.round(o.width / 4)); p.height = Math.max(1, Math.round(o.height / 4));
  const a = p.getContext('2d')!; a.imageSmoothingQuality = 'high'; a.drawImage(o, 0, 0, p.width, p.height);
  const g = document.createElement('canvas'); g.width = o.width; g.height = o.height; const b = g.getContext('2d', { willReadFrequently: true })!; b.imageSmoothingQuality = 'high'; b.drawImage(p, 0, 0, o.width, o.height);
  return b.getImageData(0, 0, o.width, o.height).data;
}

// Quanto a cor pula de um ponto para o vizinho na borda. Fundo bem liso pede pouca força: assim não come sola branca nem tampa clara.
function granulado(o: HTMLCanvasElement, d: Uint8ClampedArray) {
  const w = o.width; const h = o.height; const saltos: number[] = [];
  const mede = (i: number, j: number) => saltos.push(Math.max(...[0, 1, 2].map((k) => Math.abs(d[i * 4 + k] - d[j * 4 + k]))));
  for (let x = 6; x < w; x += 3) { mede(x, x - 6); mede((h - 1) * w + x, (h - 1) * w + x - 6); }
  for (let y = 6; y < h; y += 3) { mede(y * w, (y - 6) * w); mede(y * w + w - 1, (y - 6) * w + w - 1); }
  saltos.sort((a, b) => a - b); return saltos[Math.floor(saltos.length * 0.9)] ?? 0;
}
function paraComparar(o: HTMLCanvasElement) { const d = o.getContext('2d')!.getImageData(0, 0, o.width, o.height).data; return granulado(o, d) > 3 ? semGranulado(o) : d; }
export const forcaInicial = (o: HTMLCanvasElement) => Math.round(Math.min(40, 3 + granulado(o, paraComparar(o)) * 3));

/** Sem o modelo: entra pelas bordas e apaga o que parece com o fundo, parando no contorno. `forca` vai de 0 a 100. Pede fundo liso. */
export function pelaCor(origem: HTMLCanvasElement, forca: number): { mascara: HTMLCanvasElement; bom: boolean } {
  const w = origem.width; const h = origem.height; const n = w * h;
  const img = origem.getContext('2d')!.getImageData(0, 0, w, h); const cru = img.data; const d = paraComparar(origem); const macio = granulado(origem, cru) > 3;
  const borda: number[] = [];
  for (let x = 0; x < w; x += 1) borda.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y += 1) borda.push(y * w, y * w + w - 1);
  // Cor do fundo em nove pontos da borda: aguenta parede com sombra de um lado.
  const mediana = (l: number[], c: number) => { const v = l.map((i) => d[i * 4 + c]).sort((a, b) => a - b); return v[v.length >> 1]; };
  const perto = (cx: number, cy: number) => borda.filter((i) => Math.abs((i % w) - cx) <= w / 4 && Math.abs(Math.floor(i / w) - cy) <= h / 4);
  const pontos = [0, 0.5, 1].flatMap((fy) => [0, 0.5, 1].filter((fx) => fx !== 0.5 || fy !== 0.5).map((fx) => { const l = perto(fx * (w - 1), fy * (h - 1)); return { x: fx * w, y: fy * h, c: [0, 1, 2].map((k) => mediana(l, k)) }; }));
  const fundo = (i: number, k: number) => { let s = 0; let t = 0; const x = i % w; const y = (i - x) / w; for (const p of pontos) { const q = 1 / (((x - p.x) / w) ** 2 + ((y - p.y) / h) ** 2 + 0.03); s += p.c[k] * q; t += q; } return s / t; };
  const dist = new Float32Array(n).fill(-1);
  const longe = (i: number) => { if (dist[i] < 0) { const a = d[i * 4] - fundo(i, 0); const b = d[i * 4 + 1] - fundo(i, 1); const c = d[i * 4 + 2] - fundo(i, 2); dist[i] = Math.sqrt(a * a + b * b + c * c); } return dist[i]; };
  const max = 5 + forca * 1.2; const passo = 3 + forca * 0.26;
  const fora = new Uint8Array(n); const fila = new Int32Array(n); let ini = 0; let fim = 0;
  for (const i of borda) if (!fora[i] && longe(i) < max) { fora[i] = 1; fila[fim] = i; fim += 1; }
  const entrou = fim;
  while (ini < fim) {
    const i = fila[ini]; ini += 1; const x = i % w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
      if (j < 0 || j >= n || fora[j] || longe(j) >= max) continue;
      const salto = Math.max(Math.abs(d[i * 4] - d[j * 4]), Math.abs(d[i * 4 + 1] - d[j * 4 + 1]), Math.abs(d[i * 4 + 2] - d[j * 4 + 2]));
      if (salto > passo + (longe(j) < max * 0.45 ? Math.min(12, forca) : 0)) continue;
      fora[j] = 1; fila[fim] = j; fim += 1;
    }
  }
  // A cópia borra uns pixels em volta do produto: aqui o contorno é acertado na foto original.
  for (let volta = 0; macio && volta < 5; volta += 1) {
    const novos: number[] = [];
    for (let i = 0; i < n; i += 1) { if (fora[i]) continue; const x = i % w; if (!((x > 0 && fora[i - 1]) || (x < w - 1 && fora[i + 1]) || (i >= w && fora[i - w]) || (i < n - w && fora[i + w]))) continue; let s = 0; for (let k = 0; k < 3; k += 1) s += (cru[i * 4 + k] - fundo(i, k)) ** 2; if (Math.sqrt(s) < max + 14) novos.push(i); }
    for (const i of novos) fora[i] = 1;
  }
  // Fica só com as partes grandes: sujeira solta no fundo some.
  const grupo = new Int32Array(n); const tam: number[] = [0]; let g = 0;
  for (let s = 0; s < n; s += 1) { if (fora[s] || grupo[s]) continue; g += 1; let a = 0; let b = 0; fila[b] = s; b += 1; grupo[s] = g; while (a < b) { const i = fila[a]; a += 1; const x = i % w; for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && !fora[j] && !grupo[j]) { grupo[j] = g; fila[b] = j; b += 1; } } tam.push(b); }
  const maior = Math.max(...tam.slice(0, 100000), 1);
  const alfa = new Uint8ClampedArray(n); let resta = 0;
  for (let i = 0; i < n; i += 1) if (!fora[i] && tam[grupo[i]] > maior * 0.02) { alfa[i] = 255; resta += 1; }
  // Contorno macio: média 3x3 e um pouco para dentro, para não sobrar a linha da cor do fundo.
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const i = y * w + x; let s = 0; let q = 0;
    for (let b = -1; b <= 1; b += 1) for (let a = -1; a <= 1; a += 1) { const u = x + a; const v = y + b; if (u >= 0 && u < w && v >= 0 && v < h) { s += alfa[v * w + u]; q += 1; } }
    cru[i * 4 + 3] = Math.min(cru[i * 4 + 3], alfa[i] ? Math.max(0, (s / q - 90) * 1.55) : 0);
  }
  const c = tela(w, h); c.getContext('2d')!.putImageData(img, 0, 0);
  return { mascara: c, bom: entrou > borda.length * 0.75 && resta > n * 0.02 && resta < n * 0.85 };
}

export const comoArquivo = (c: HTMLCanvasElement, qualidade = 0.9) => new Promise<Blob>((ok, no) => {
  // Safari antigo não grava WebP e devolve PNG: serve do mesmo jeito, o servidor aceita os dois.
  c.toBlob((b) => (b ? ok(b) : no(new Error('Não consegui preparar a foto.'))), 'image/webp', qualidade);
});
export const prontaParaRecortar = (c: HTMLCanvasElement) => apertado(c).canvas;

export async function mandarTela(c: HTMLCanvasElement, solta = false) { const { arquivo } = await api<{ arquivo: string }>('POST', `/painel/fotos${solta ? '?solta=1' : ''}`, await comoArquivo(c)); return arquivo; }
export const abrirArquivo = async (arquivo: string) => abrirFoto(await (await fetch(srcFoto(arquivo))).blob());
/** Foto de lugar ou de gente: só diminui e manda. Se já veio sem fundo, fica marcada. */
export async function mandarFoto(a: Blob) { const c = await abrirFoto(a); return jaRecortada(c) ? mandarTela(prontaParaRecortar(c), true) : mandarTela(c); }

export async function baixarPng(c: HTMLCanvasElement, nome: string) { const b = await new Promise<Blob | null>((ok) => { c.toBlob(ok, 'image/png'); }); if (!b) throw new Error('Não consegui preparar a foto.'); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${nome.replace(/\.[^.]+$/, '') || 'produto'}-sem-fundo.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
