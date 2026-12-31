// As regras do frete, uma só vez: a tela mostra com elas e o servidor cobra com elas.
const FAIXAS = [[1000, 19999, 'SP'], [20000, 28999, 'RJ'], [29000, 29999, 'ES'], [30000, 39999, 'MG'], [40000, 48999, 'BA'], [49000, 49999, 'SE'], [50000, 56999, 'PE'], [57000, 57999, 'AL'], [58000, 58999, 'PB'], [59000, 59999, 'RN'], [60000, 63999, 'CE'], [64000, 64999, 'PI'], [65000, 65999, 'MA'], [66000, 68899, 'PA'], [68900, 68999, 'AP'], [69000, 69299, 'AM'], [69300, 69399, 'RR'], [69400, 69899, 'AM'], [69900, 69999, 'AC'], [70000, 72799, 'DF'], [72800, 72999, 'GO'], [73000, 73699, 'DF'], [73700, 76799, 'GO'], [76800, 76999, 'RO'], [77000, 77999, 'TO'], [78000, 78899, 'MT'], [79000, 79999, 'MS'], [80000, 87999, 'PR'], [88000, 89999, 'SC'], [90000, 99999, 'RS']];
/** @type {string[]} */
export const UFS = [...new Set(FAIXAS.map((f) => f[2]))].sort();
export const cepLimpo = (v) => { const d = String(v ?? '').replace(/\D/g, ''); return d.length === 8 ? d : ''; };
/** O estado sai do CEP, não do que a pessoa escreveu: é ele que decide a regra. */
export function ufDoCep(cep) { const c = cepLimpo(cep); if (!c) return ''; const n = Number(c.slice(0, 5)); return FAIXAS.find(([a, b]) => n >= a && n <= b)?.[2] ?? ''; }

/** "01, 04500-04999, 13010": começos de CEP e faixas, separados por vírgula. Vazio atende o Brasil todo. */
export function atende(lista, cep) {
  const partes = String(lista ?? '').split(/[,;\n]/).map((x) => x.trim()).filter(Boolean); if (!partes.length) return true; const c = cepLimpo(cep); if (!c) return false;
  return partes.some((p) => { const f = p.match(/^([\d-]+?)\s*(?:a|até|-)\s*(\d[\d-]*)$/i); const so = p.replace(/\D/g, '');
    if (f && !/^\d{5}-\d{3}$/.test(p)) { const [de, ate] = [f[1], f[2]].map((x) => x.replace(/\D/g, '')); return c >= de.padEnd(8, '0') && c <= ate.padEnd(8, '9'); } return Boolean(so) && c.startsWith(so); });
}

/** Põe as regras de frete grátis em cima dos preços. Cada opção sai com o que o cliente paga (`preco`), o que custaria (`cheio`) e por qual regra.
 * @param {any[]} opcoes @param {{ regras?: any[], subtotal: number, cep?: string, produtos?: number[], primeira?: boolean | null }} compra */
export function comRegras(opcoes, { regras = [], subtotal, cep = '', produtos = [], primeira = null }) {
  const uf = ufDoCep(cep); const casa = opcoes.filter((o) => o.endereco); const pagas = casa.filter((o) => o.preco > 0); const barata = pagas.reduce((m, o) => (!m || o.preco < m.preco ? o : m), null);
  const cotadas = pagas.filter((o) => o.servico); const cotada = cotadas.reduce((m, o) => (!m || o.preco < m.preco ? o : m), null);
  const valem = regras.filter((r) => r.liga && subtotal >= r.minimo && (!r.ufs.length || r.ufs.includes(uf)) && (!r.produtos.length || (produtos.length > 0 && produtos.every((p) => r.produtos.includes(p)))) && (!r.primeira || primeira === true));
  return opcoes.map((o) => {
    let preco = o.preco; let regra = '';
    if (o.gratisAcima !== null && o.gratisAcima !== undefined && subtotal >= o.gratisAcima && preco > 0) { preco = 0; regra = `${o.nome}, grátis a partir de um valor`; }
    if (o.endereco) for (const r of valem) { if (r.vale === 'barata' && o !== barata) continue; const p = r.teto === null ? 0 : Math.max(0, o.preco - r.teto); if (p < preco) { preco = p; regra = r.nome; } }
    // Cupom de frete grátis: vale na entrega mais barata das transportadoras e em todas as da loja.
    return { ...o, preco, cheio: o.preco, regra, gratisAcima: null, cupomVale: !o.servico || o === cotada };
  });
}
/** O que falta para o frete sair grátis, para contar a quem compra. */
export function quaseGratis(regras, { subtotal, cep = '' }) {
  const uf = ufDoCep(cep); const l = regras.filter((r) => r.minimo > 0 && (!r.ufs.length || r.ufs.includes(uf))).sort((a, b) => a.minimo - b.minimo); if (!l.length) return null;
  const menor = l[0]; return { falta: Math.max(0, menor.minimo - subtotal), minimo: menor.minimo };
}
/** Latitude e longitude viram um ponto no desenho do Brasil de src/loja/brasil.json. */
export const noMapa = ([lat, lon]) => ({ x: Math.round((lon + 74) * Math.cos((14 * Math.PI) / 180) * 100) / 10, y: Math.round((6 - lat) * 100) / 10 });
