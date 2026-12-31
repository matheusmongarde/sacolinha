import { useSyncExternalStore } from 'react';
import { abrirFoto, acharProduto, forcaInicial, montar, pelaCor, SemModelo, vazia, type Passo } from './recorte';

// A fila do tira-fundo não mora na tela: segue trabalhando enquanto a pessoa usa o resto do painel, e fica guardada
// neste navegador. Recarregou ou fechou? Ela volta de onde estava.
type Tela = HTMLCanvasElement;
export type Item = { n: number; nome: string; original: Tela; mascara?: Tela; saida?: Tela; passo?: Passo; erro?: string };
type Guardado = { n: number; de: string; nome: string; original: ArrayBuffer; mascara?: ArrayBuffer; saida?: ArrayBuffer };

let itens: Item[] = []; let de = ''; let abrindo = false; let vez = 0; let trabalhando = false; const ouvem = new Set<() => void>();
let foto = { itens, abrindo };
const avisa = () => { foto = { itens, abrindo }; ouvem.forEach((f) => f()); };
const poe = (l: Item[]) => { itens = l; avisa(); };

// ---- o que fica guardado
let banco: Promise<IDBDatabase> | null = null;
const abrir = () => { banco ??= new Promise<IDBDatabase>((ok, no) => { const p = indexedDB.open('sacolinha-tira-fundo', 1); p.onupgradeneeded = () => { p.result.createObjectStore('fotos', { keyPath: 'n' }); }; p.onsuccess = () => ok(p.result); p.onerror = () => no(p.error); }).catch((e) => { banco = null; throw e; }); return banco; };
const faz = async <T,>(modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => { const b = await abrir(); return new Promise<T>((ok, no) => { const t = b.transaction('fotos', modo); const p = f(t.objectStore('fotos')); t.oncomplete = () => ok(p.result); t.onerror = () => no(t.error); t.onabort = () => no(t.error); }); };
// PNG não perde nada: a foto que volta é igual à que entrou, ponto por ponto.
const emBytes = (c: Tela) => new Promise<ArrayBuffer>((ok, no) => { c.toBlob((b) => (b ? b.arrayBuffer().then(ok, no) : no(new Error('Não consegui guardar a foto.'))), 'image/png'); });
const emTela = (b: ArrayBuffer) => abrirFoto(new Blob([b], { type: 'image/png' }));
const guardar = async (n: number) => {
  const i = itens.find((x) => x.n === n); const dono = de; if (!i) return; const g: Guardado = { n, de: dono, nome: i.nome, original: await emBytes(i.original), ...(i.mascara && i.saida ? { mascara: await emBytes(i.mascara), saida: await emBytes(i.saida) } : {}) };
  // Enquanto virava arquivo a pessoa pode ter tirado da lista ou mexido de novo: aí vale o que veio depois.
  if (de === dono && itens.find((x) => x.n === n)?.saida === i.saida) await faz('readwrite', (s) => s.put(g));
};

// ---- a vez de cada uma
async function trabalhar() {
  if (trabalhando) return; trabalhando = true; const minha = vez;
  try {
    for (;;) {
      const i = itens.find((x) => !x.saida && !x.erro); if (!i || minha !== vez) break; const vale = () => minha === vez && itens.some((x) => x.n === i.n);
      try {
        let m = await acharProduto(i.original, (passo) => { if (vale()) muda(i.n, { passo }); }, vale).catch((e) => { if (e instanceof SemModelo) return null; throw e; }); if (!vale()) continue;
        if (!m || vazia(m)) m = pelaCor(i.original, forcaInicial(i.original)).mascara; muda(i.n, { mascara: m, saida: montar(i.original, m).canvas, passo: undefined }); await guardar(i.n).catch(() => {});
      } catch (e) { if (vale()) muda(i.n, { erro: (e as Error).message, passo: undefined }); }
    }
  } finally { trabalhando = false; if (minha !== vez) void trabalhar(); }
}
const muda = (n: number, x: Partial<Item>) => poe(itens.map((i) => (i.n === n ? { ...i, ...x } : i)));

/** Põe a foto no fim da fila. Devolve falso quando o navegador não deixou guardar: ela é feita, mas some se recarregar. */
export async function porNaFila(nome: string, original: Tela) {
  const n = Math.max(Date.now(), (itens.at(-1)?.n ?? 0) + 1); poe([...itens, { n, nome, original }]); void trabalhar();
  try { await guardar(n); return true; } catch { return false; }
}
export const tentarDeNovo = (n: number) => { muda(n, { erro: undefined }); void trabalhar(); };
export const ajustar = (n: number, saida: Tela, mascara: Tela) => { muda(n, { saida, mascara }); guardar(n).catch(() => {}); };
export const tirarDaFila = (fora: number[]) => { poe(itens.filter((i) => !fora.includes(i.n))); if (fora.length) faz('readwrite', (s) => fora.map((n) => s.delete(n)).at(-1)!).catch(() => {}); };

/** De quem é a fila. Mudou de loja ou de pessoa: a de antes sai da tela e entra a guardada desta. */
export async function filaDe(quem: string) {
  if (quem === de) return; de = quem; vez += 1; const minha = vez; abrindo = Boolean(quem); poe([]); if (!quem) return;
  try {
    const l = (await faz<Guardado[]>('readonly', (s) => s.getAll())).filter((g) => g.de === quem).sort((a, b) => a.n - b.n);
    for (const g of l) { const [original, mascara, saida] = await Promise.all([g.original, g.mascara, g.saida].map((b) => (b ? emTela(b) : undefined))); if (minha !== vez) return; poe([...itens, { n: g.n, nome: g.nome, original: original!, mascara, saida }].sort((a, b) => a.n - b.n)); }
  } catch (e) { console.error('Fila do tira-fundo:', e); } finally { if (minha === vez) { abrindo = false; avisa(); void trabalhar(); } }
}
/** A loja de teste foi embora: as fotos dela também. */
export async function esquecerFila(quem: string) { await filaDe(''); try { const l = (await faz<Guardado[]>('readonly', (s) => s.getAll())).filter((g) => g.de === quem); if (l.length) await faz('readwrite', (s) => l.map((g) => s.delete(g.n)).at(-1)!); } catch { /* sem lugar para guardar, não há o que apagar */ } }
export const useFila = () => useSyncExternalStore((f) => { ouvem.add(f); return () => { ouvem.delete(f); }; }, () => foto);
