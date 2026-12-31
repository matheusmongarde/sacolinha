// O que cada cargo pode. O servidor confere em toda rota; a tela só esconde o que não vale a pena mostrar.
/** Cada área: 0 não vê, 1 só vê, 2 vê e mexe. */
export const AREAS = /** @type {const} */ ([
  ['pedidos', 'Pedidos', 'Vender'], ['preparo', 'Separar e embalar', 'Vender'], ['envio', 'Etiquetas e envio', 'Vender'], ['trocas', 'Trocas', 'Vender'],
  ['clientes', 'Clientes', 'Clientes'], ['sacolas', 'Sacolas esquecidas', 'Clientes'], ['avaliacoes', 'Avaliações', 'Clientes'], ['clube', 'Clube', 'Clientes'],
  ['produtos', 'Produtos e coleções', 'Catálogo'], ['estoque', 'Estoque', 'Catálogo'], ['promocoes', 'Promoções', 'Catálogo'],
  ['dinheiro', 'Vendas e devoluções', 'Loja'], ['notas', 'Notas fiscais', 'Loja'], ['pagina', 'Página da loja', 'Loja'], ['configuracoes', 'Configurações', 'Loja'],
]);
export const EXTRAS = /** @type {const} */ ([
  ['valores', 'Ver preço e total dos pedidos'], ['lucro', 'Ver custo e lucro'], ['contato', 'Ver telefone, e-mail e CPF dos clientes'],
  ['folha', 'Imprimir telefone e valor a cobrar na folha do entregador'], ['vender', 'Lançar venda à mão, já paga ou não'], ['receber', 'Confirmar pagamento antes da entrega'], ['cancelar', 'Cancelar pedido'], ['devolver', 'Devolver dinheiro e dar crédito'],
  ['equipe', 'Cuidar da equipe: escrever no mural, lançar folga e plantão'], ['planilha', 'Baixar planilhas'], ['apagar', 'Apagar produtos e dados de clientes'],
]);
const nada = Object.fromEntries(AREAS.map(([k]) => [k, 0]));
export const MODELOS = [
  { nome: 'Atendimento', cor: '#3b82f6', areas: { ...nada, pedidos: 2, preparo: 1, envio: 1, trocas: 2, clientes: 2, sacolas: 2, avaliacoes: 2, clube: 1, produtos: 1, estoque: 1, promocoes: 1 }, extras: ['valores', 'contato', 'vender'] },
  { nome: 'Separação', cor: '#f0654a', areas: { ...nada, pedidos: 1, preparo: 2, envio: 2, estoque: 2 }, extras: ['folha'] },
  { nome: 'Financeiro', cor: '#2bb489', areas: { ...nada, pedidos: 1, trocas: 1, clientes: 1, clube: 1, dinheiro: 2, notas: 2 }, extras: ['valores', 'lucro', 'contato', 'receber', 'devolver', 'planilha'] },
  { nome: 'Catálogo', cor: '#a855f7', areas: { ...nada, avaliacoes: 1, produtos: 2, estoque: 2, promocoes: 2, pagina: 2 }, extras: ['planilha'] },
];
/** Quem não tem cargo é o dono: pode tudo.
 * @param {{ areas: Record<string, number>, extras: string[] } | null | undefined} cargo @param {string} area @param {number} [nivel] */
export const pode = (cargo, area, nivel = 1) => !cargo || (cargo.areas[area] ?? 0) >= nivel;
/** @param {{ areas: Record<string, number>, extras: string[] } | null | undefined} cargo @param {string} extra */
export const tem = (cargo, extra) => !cargo || cargo.extras.includes(extra);
