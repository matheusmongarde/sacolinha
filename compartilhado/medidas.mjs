/** Os guias mais comuns. A loja começa por eles e muda o que quiser. */
export const MODELOS = [
  { nome: 'Calçado', se: /numera|calçado/i, colunas: ['Numeração', 'Pé, cm', 'Palmilha, cm'], dica: 'Pise numa folha encostada na parede, marque a ponta do dedo maior e meça da parede até a marca. Entre dois números, fique com o maior.' },
  { nome: 'Roupa', se: /tamanho|manequim/i, colunas: ['Tamanho', 'Busto, cm', 'Cintura, cm', 'Quadril, cm'], dica: 'São as medidas do corpo. Passe a fita sem apertar, na parte mais larga do busto e do quadril e na mais fina da cintura.' },
  { nome: 'Pet', se: /porte/i, colunas: ['Porte', 'Pescoço, cm', 'Peito, cm', 'Peso, kg'], dica: 'Meça o pescoço onde a coleira fica e o peito logo atrás das patas da frente. Deixe dois dedos de folga.' },
  { nome: 'Anel', se: /aro|anel/i, colunas: ['Aro', 'Diâmetro, mm', 'Volta do dedo, mm'], dica: 'Meça por dentro um anel que já serve em você, de um lado ao outro.' },
];
export const modeloDe = (opcoes) => { for (const o of opcoes) { const m = MODELOS.find((x) => x.se.test(o.nome)); if (m) return { modelo: m, opcao: o }; } return null; };
/** O guia em branco, já com os tamanhos deste produto. Sem um modelo que sirva, usa a primeira escolha que não é cor. */
export function guiaPara(opcoes, modelo = modeloDe(opcoes)?.modelo ?? null) {
  const o = (modelo && opcoes.find((x) => modelo.se.test(x.nome))) || modeloDe(opcoes)?.opcao || opcoes.find((x) => !x.valores.some((v) => v.cor)); const nomes = (o?.valores ?? []).map((v) => v.nome).filter(Boolean); const colunas = modelo ? [...modelo.colunas] : [o?.nome || 'Tamanho', 'Largura, cm', 'Altura, cm'];
  return { colunas, linhas: (nomes.length ? nomes : ['']).map((n) => colunas.map((_, i) => (i ? '' : n))), dica: modelo?.dica ?? '' };
}
/** De qual escolha do produto o guia fala: a que tem os mesmos nomes da primeira coluna. -1 quando nenhuma. */
export const escolhaDoGuia = (guia, opcoes) => (guia ? opcoes.findIndex((o) => o.valores.some((v) => guia.linhas.some((l) => igual(l[0], v.nome)))) : -1);
export const igual = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
