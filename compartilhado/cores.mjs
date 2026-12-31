// Contas de cor usadas pela loja e pelo painel. Tudo em #rrggbb.
export const corValida = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
const canais = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));

export function luz(c) {
  const [r, g, b] = canais(c).map((v) => {
    const x = v / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contraste(a, b) {
  const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

const PRETO = '#0b0b0c';
const BRANCO = '#ffffff';
export const tintaPara = (fundo) => (contraste(PRETO, fundo) >= contraste(BRANCO, fundo) ? PRETO : BRANCO);

/** Fecha as cores de uma tela a partir do fundo: se a tinta ou o botão da loja sumirem nele, troca. */
export function paleta(visual, fundo) {
  const f = corValida(fundo) ? fundo : visual.fundo;
  const tinta = contraste(visual.tinta, f) >= 3 ? visual.tinta : tintaPara(f);
  const botao = contraste(visual.botao, f) >= 1.5 ? visual.botao : tinta;
  return { fundo: f, tinta, botao, textoBotao: tintaPara(botao) };
}
