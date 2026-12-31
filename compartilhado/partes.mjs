/** As partes da página que mudam de lugar. A abertura é sempre a primeira e o rodapé, o último. */
export const ORDEM = ['categorias', 'ofertas', 'novidades', 'chamada', 'vendidos', 'prateleiras', 'colecoes', 'detalhe', 'frase'];
/** A ordem que o dono escolheu. Parte nova, que ele ainda não viu, entra no fim. */
export const naOrdem = (ordem) => { const l = [...new Set(Array.isArray(ordem) ? ordem : [])].filter((x) => ORDEM.includes(x)); return l.length ? [...l, ...ORDEM.filter((x) => !l.includes(x))] : ORDEM; };
export const NA_ABERTURA = 7;
/** Quem passa na abertura: os marcados, na ordem escolhida. Sem nenhum marcado, os primeiros com foto. */
export function daAbertura(produtos, ordem = []) {
  const foto = produtos.filter((p) => p.fotos.length); const l = foto.filter((p) => p.vitrine); const n = (p) => { const i = ordem.indexOf(p.id); return i < 0 ? 1e6 : i; };
  return (l.length ? l.map((p, i) => [p, n(p), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(([p]) => p) : foto).slice(0, NA_ABERTURA);
}
