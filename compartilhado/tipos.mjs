// Os tipos de loja. Cada um traz o visual, as categorias, o jeito de escolher o produto e os produtos de exemplo.
// Trocar o tipo muda só a cara e as sugestões: produtos, pedidos e textos que a pessoa escreveu ficam.

import { guiaPara, modeloDe } from './medidas.mjs';

/** Fontes dos títulos. `peso` e `italico` são os que existem no arquivo da fonte. `maiuscula`: letra de cartaz, o título sai em maiúsculas. */
export const FONTES = [
  { id: 'anton', nome: 'Anton', peso: 400, maiuscula: true },
  { id: 'big', nome: 'Big Shoulders', peso: 900, maiuscula: true },
  { id: 'brico', nome: 'Bricolage', peso: 600 },
  { id: 'unb', nome: 'Unbounded', peso: 800, maiuscula: true },
  { id: 'syne', nome: 'Syne', peso: 800 },
  { id: 'bodo', nome: 'Bodoni', peso: 400, italico: true },
  { id: 'instr', nome: 'Instrument', peso: 400 },
  { id: 'titan', nome: 'Titan', peso: 400 },
  { id: 'shrik', nome: 'Shrikhand', peso: 400 },
];

export const CANTOS = [
  { id: 'redondo', nome: 'Redondo', cartao: 30, botao: 999 },
  { id: 'suave', nome: 'Suave', cartao: 22, botao: 16 },
  { id: 'reto', nome: 'Reto', cartao: 0, botao: 0 },
];

/** Como no papel: a cor forte vai no cartão grande, `ponto` é a cor pequena do logo e dos selos, e o botão começa preto. */
const v = (fundo, tinta, ponto) => ({ fundo, tinta, botao: '#151617', ponto, chao: 'claro', fonte: 'brico', cantos: 'redondo' });
const cor = (nome, hex) => ({ nome, cor: hex });
const val = (...nomes) => nomes.map((nome) => ({ nome }));

export const TIPOS = [
  {
    id: 'calcados', nome: 'Calçados', palavra: 'PASSO', visual: v('#f04a2a', '#ffffff', '#ffe11f'),
    cores: [['#ff5418', '#ffffff', '#0b0b0c'], ['#2336ff', '#ffffff', '#ffc2cf'], ['#e6ff2b', '#0b0b0c', '#ff2d3f']],
    categorias: ['Corrida', 'Dia a dia', 'Trilha', 'Infantil'],
    opcoes: [{ nome: 'Numeração', valores: val('37', '38', '39', '40', '41') }],
  },
  {
    id: 'suplementos', nome: 'Suplementos', palavra: 'BRUTA', visual: v('#ff2a1c', '#ffffff', '#ff2a1c'),
    cores: [['#ff2a1c', '#0b0b0c', '#0b0b0c'], ['#0b0b0c', '#e5ff1f', '#e5ff1f'], ['#38d6ff', '#0b0b0c', '#0b0b0c']],
    categorias: ['Whey', 'Creatina', 'Pré-treino'],
    opcoes: [{ nome: 'Sabor', valores: val('Chocolate', 'Baunilha', 'Morango') }],
  },
  {
    id: 'moveis', nome: 'Móveis e decoração', palavra: 'sesta', visual: v('#0c4a39', '#ffd9b8', '#ff8a45'),
    cores: [['#0c4a39', '#ffd9b8', '#ff8a45'], ['#ffb3a0', '#0c3f45', '#0c3f45'], ['#d9d4ff', '#231a5e', '#231a5e']],
    categorias: ['Sala', 'Quarto', 'Varanda'],
    opcoes: [{ nome: 'Tecido', valores: [cor('Laranja', '#ff8a45'), cor('Petróleo', '#1f7f86')] }],
  },
  {
    id: 'sexshop', nome: 'Sexy shop', palavra: 'véu', adulto: true, visual: v('#5c0f24', '#ffcfae', '#c2274b'),
    cores: [['#33040f', '#ffcfae', '#ffcfae'], ['#f3c9bd', '#4a0a1e', '#4a0a1e'], ['#120a16', '#ff9ecb', '#ff9ecb']],
    categorias: ['Óleos', 'Géis', 'Velas', 'Presentes'],
    opcoes: [{ nome: 'Tamanho', valores: val('P', 'M', 'G') }],
  },
  {
    id: 'eletronicos', nome: 'Eletrônicos', palavra: 'GRAVE', visual: v('#b7a3ff', '#120a2e', '#7a55ff'),
    cores: [['#b7a3ff', '#120a2e', '#120a2e'], ['#0f1115', '#d9ff4a', '#d9ff4a'], ['#ff6a3d', '#160702', '#160702']],
    categorias: ['Som', 'Câmeras', 'Acessórios'],
    opcoes: [{ nome: 'Voltagem', valores: val('110 V', '220 V', 'Bivolt') }],
  },
  {
    id: 'doces', nome: 'Doces e comidas', palavra: 'bolota', visual: v('#ff8fc0', '#4a1420', '#ff4d97'),
    cores: [['#ff8fc0', '#4a1420', '#4a1420'], ['#ffd93b', '#4a1d06', '#4a1d06'], ['#8be3c4', '#143a2c', '#143a2c']],
    categorias: ['Bolinhos', 'Festas', 'Kits'],
    opcoes: [{ nome: 'Caixa com', valores: val('6', '12', '24') }],
  },
  {
    id: 'relogios', nome: 'Relógios e joias', palavra: 'QUARTZO', visual: v('#101513', '#e2bd6b', '#e2bd6b'),
    cores: [['#101513', '#e2bd6b', '#e2bd6b'], ['#f1ede4', '#191713', '#191713'], ['#0c2340', '#f4d9a0', '#f4d9a0']],
    categorias: ['Esportivos', 'Clássicos', 'Pulseiras', 'Brincos e colares'],
    opcoes: [{ nome: 'Aro', valores: val('14', '16', '18', '20') }],
  },
  {
    id: 'brinquedos', nome: 'Brinquedos', palavra: 'Zuzu', visual: v('#39b9ff', '#fff6d6', '#ffd21f'),
    cores: [['#39b9ff', '#fff6d6', '#ffd21f'], ['#ffd21f', '#17304a', '#ff4f4f'], ['#35d07f', '#0c2f1d', '#0c2f1d']],
    categorias: ['Pelúcias', 'Carrinhos', 'Jogos'],
    opcoes: [{ nome: 'Tamanho', valores: val('P', 'M', 'G') }],
  },
  {
    id: 'roupas', nome: 'Roupas', palavra: 'trama', visual: v('#e9e4da', '#1b1a17', '#1b1a17'),
    cores: [['#e9e4da', '#1b1a17', '#1b1a17'], ['#1f2bd6', '#ffffff', '#ffffff'], ['#f7b6d2', '#5a0f2e', '#5a0f2e']],
    categorias: ['Camisas', 'Conjuntos', 'Saias', 'Calças', 'Casacos', 'Bolsas'], opcoes: [{ nome: 'Tamanho', valores: val('PP', 'P', 'M', 'G', 'GG') }],
  },
  {
    id: 'beleza', nome: 'Beleza', palavra: 'pétala', visual: v('#f6d5cf', '#5b1d2a', '#5b1d2a'),
    cores: [['#f6d5cf', '#5b1d2a', '#5b1d2a'], ['#dfe8d2', '#24381c', '#24381c'], ['#4b1d3f', '#ffd7ec', '#ffd7ec']],
    categorias: ['Rosto', 'Corpo', 'Cabelo', 'Perfumes'], opcoes: [{ nome: 'Volume', valores: val('30 ml', '50 ml', '100 ml') }],
  },
  {
    id: 'pet', nome: 'Pet shop', palavra: 'focinho', visual: v('#ffc53d', '#3a2208', '#3a2208'),
    cores: [['#ffc53d', '#3a2208', '#3a2208'], ['#7fd6ff', '#0d2d44', '#0d2d44'], ['#ff9d7a', '#46160a', '#46160a']],
    categorias: ['Passeio', 'Brinquedos'], opcoes: [{ nome: 'Porte', valores: val('Pequeno', 'Médio', 'Grande') }],
  },
  {
    id: 'outro', nome: 'De tudo um pouco', palavra: 'loja', visual: v('#e5ff1f', '#0b0b0c', '#0b0b0c'),
    cores: [['#e5ff1f', '#0b0b0c', '#0b0b0c'], ['#0b0b0c', '#ffffff', '#ffffff'], ['#ff5418', '#ffffff', '#0b0b0c']],
    categorias: [], opcoes: [{ nome: 'Tamanho', valores: val('P', 'M', 'G') }],
  },
];

// Produtos de exemplo: nome, categoria, preço, foto e o que contar. `com` são as fotos de outras cores do mesmo produto.
const TEN = { opcao: ['Numeração', '37', '38', '39', '40', '41'], pontos: [['Malha que respira', 'O ar circula e o pé não esquenta.'], ['Espuma macia', 'Amortece a pisada do primeiro ao último passo.'], ['Sola com aderência', 'Segura no piso molhado.']], medidas: [['240 g', 'cada pé'], ['30 mm', 'de sola'], ['8 mm', 'de inclinação']] };
const POTE = { pontos: [['Dose no rótulo', 'O que está escrito é o que tem dentro.'], ['Mistura fácil', 'Dissolve na água, sem bolinha.'], ['Pote que fecha', 'Tampa de rosca com lacre.']] };
const MOV = { pontos: [['Veludo macio', 'Toque suave e fácil de limpar com pano úmido.'], ['Estrutura firme', 'Madeira por dentro, sem rangido.'], ['Chega montado', 'Tirou da embalagem, sentou.']] };
const VEU = { pontos: [['Perfume suave', 'Fica na pele sem tomar o quarto.'], ['Toque seco', 'Não mancha o lençol.'], ['Caixa lisa', 'Vai sem o nome da loja por fora.']], medidas: [['100 ml', 'no frasco'], ['24', 'meses de validade']] };
const REL = { pontos: [['Vidro resistente', 'Aguenta o dia a dia sem marcar.'], ['Dois jeitos de ler', 'Ponteiro e visor digital.'], ['À prova d’água', 'Pode lavar a mão sem tirar.']], medidas: [['46 mm', 'de caixa'], ['50 m', 'na água'], ['2 anos', 'de garantia']] };
const BRI = { pontos: [['Material seguro', 'Sem ponta e sem peça solta.'], ['Aguenta queda', 'Feito para o chão da sala.'], ['Fácil de limpar', 'Pano úmido resolve.']] };
const COM = { pontos: [['Feito no dia', 'Sai do forno e vai para a caixa.'], ['Recheio de creme', 'Do começo ao fim da mordida.'], ['Caixa para presente', 'Já vai pronta para levar.']], medidas: [['80 g', 'cada um'], ['3 dias', 'na geladeira']] };
const SOM = { pontos: [['Som forte', 'Enche a sala e o quintal.'], ['Alça firme', 'Vai com você para qualquer canto.'], ['Rádio e entrada', 'Toca mesmo sem internet.']] };
// Medidas e cuidados dos exemplos: a loja troca pelos dela.
const pe = (n) => (((n + 2) * 2) / 3 - 1.5); const nr = (n) => n.toFixed(1).replace('.', ',');
const CORPO = { PP: ['84', '66', '92'], P: ['88', '70', '96'], M: ['94', '76', '102'], G: ['100', '82', '108'], GG: ['108', '90', '116'] }; const BICHO = { Pequeno: ['25 a 35', '35 a 50', 'até 10'], Médio: ['35 a 45', '50 a 70', '10 a 25'], Grande: ['45 a 60', '70 a 95', '25 a 45'] };
const guiaDe = (opcoes) => { const m = modeloDe(opcoes); if (!m) return null; const g = guiaPara(opcoes, m.modelo); g.linhas = g.linhas.map(([n]) => [n, ...(m.modelo.nome === 'Calçado' ? [nr(pe(Number(n))), nr(pe(Number(n)) + 0.8)] : (CORPO[n] ?? BICHO[n] ?? []))]); return g.linhas.every((l) => l.length === g.colunas.length) ? g : null; };
TEN.cuidados = 'Limpe com pano úmido e sabão neutro. Seque na sombra, com papel dentro para manter a forma. Não vai na máquina nem na secadora.'; MOV.cuidados = 'Aspire uma vez por semana e passe a mão no sentido do pelo. Derramou, seque na hora com pano branco, sem esfregar. Longe do sol direto a cor dura mais.';
VEU.cuidados = 'Teste antes numa parte pequena da pele. Guarde fechado, longe do sol e do calor. Só para uso externo, fora do alcance de crianças.'; REL.cuidados = 'Seque depois de molhar e limpe a pulseira com pano macio. A troca de bateria é melhor num relojoeiro, para manter a vedação.';
BRI.cuidados = 'Limpe com pano úmido e sabão neutro e deixe secar na sombra. Tire a embalagem e as etiquetas antes do primeiro uso.'; SOM.cuidados = 'Limpe com pano seco. Longe de água e de sol forte. Tire da tomada antes de limpar.'; COM.cuidados = 'Guarde na geladeira, na própria caixa. Tire 15 minutos antes de servir. Contém trigo, leite e ovos.'; POTE.cuidados = 'Guarde em lugar seco e feche bem depois de usar. A colher medidora vem dentro do pote. Não substitui uma refeição.';
const e = (nome, categoria, preco, foto, descricao, base = {}, mais = {}) => {
  const { opcao, pontos = [], medidas = [], cuidados = '' } = base; const { com, precoDe, estoque = 8, precos, opcoes } = mais;
  const cores = com ? [{ nome: 'Cor', valores: com.map(([n, c]) => cor(n, c)) }] : [];
  const escolhas = opcoes ?? [...cores, ...(opcao ? [{ nome: opcao[0], valores: val(...opcao.slice(1)) }] : [])];
  return { nome, categoria, preco, precoDe: precoDe ?? null, cuidados, guia: mais.guia ?? guiaDe(escolhas), custo: Math.round(preco * 0.48), estoque, precos, descricao, pontos: pontos.map(([titulo, texto]) => ({ titulo, texto })), medidas: medidas.map(([valor, n]) => ({ valor, nome: n })),
    opcoes: escolhas, fotos: com ? com.map(([n, , f]) => ({ arquivo: f, valor: n })) : [{ arquivo: foto, inteira: foto.startsWith('cena-') }] };
};
const EXEMPLOS = {
  calcados: [
    e('Brisa', 'Corrida', 38900, '', 'Tênis de malha leve, para correr e para passar o dia em pé.', TEN, { com: [['Azul', '#2f86b8', 'tenis'], ['Rosa', '#e3b3b8', 'tenis2'], ['Menta', '#a9d8bd', 'tenis6']] }),
    e('Noturno', 'Dia a dia', 41900, 'tenis3', 'Preto com detalhe vermelho, combina com tudo.', TEN), e('Rubro', 'Corrida', 42900, 'tenis4', 'Vermelho forte para quem gosta de ser visto.', TEN, { precoDe: 49900 }),
    e('Folha', 'Trilha', 45900, 'tenis5', 'Verde vivo, com sola que segura na terra.', TEN), e('Nuvem', 'Dia a dia', 36900, 'tenis7', 'Claro, leve e fácil de combinar.', TEN), e('Mar', 'Infantil', 24900, 'tenis6', 'Macio e fácil de calçar, para criança que não para.', { ...TEN, opcao: ['Numeração', '28', '29', '30', '31', '32'] }),
  ],
  suplementos: [
    e('Whey concentrado 900 g', 'Whey', 14900, 'pote', '25 g de proteína por dose, sabor chocolate.', { ...POTE, medidas: [['25 g', 'de proteína'], ['30', 'doses'], ['900 g', 'no pote']] }, { estoque: 12 }), e('Creatina pura 300 g', 'Creatina', 8900, 'creatina', '3 g por dose, sem sabor.', { ...POTE, medidas: [['3 g', 'por dose'], ['100', 'doses']] }, { estoque: 20 }),
    e('Pré-treino frutas 300 g', 'Pré-treino', 11900, 'pre', '200 mg de cafeína por dose. Não tome à noite.', { ...POTE, medidas: [['200 mg', 'de cafeína'], ['30', 'doses']] }, { precoDe: 13900 }), e('Isolado 900 g', 'Whey', 19900, 'pote2', 'Proteína isolada, com menos carboidrato.', POTE), e('Blend 900 g', 'Whey', 12900, 'pote3', 'Mistura de proteínas para o dia a dia.', POTE), e('Pump 300 g', 'Pré-treino', 10900, 'pre2', 'Sem cafeína, para treinar à noite.', POTE),
  ],
  moveis: [
    e('Lina', 'Sala', 129000, '', 'Poltrona de veludo com botões e pés de madeira.', { ...MOV, medidas: [['74 cm', 'de largura'], ['78 cm', 'de altura'], ['120 kg', 'aguenta']] }, { com: [['Laranja', '#ff8a45', 'cadeira'], ['Petróleo', '#1f7f86', 'cadeira2'], ['Menta', '#58c983', 'cadeira3'], ['Ouro', '#ffab1f', 'cadeira4']], estoque: 3 }),
    e('Curva', 'Sala', 289000, '', 'Sofá curvo de dois lugares.', { ...MOV, medidas: [['160 cm', 'de largura'], ['82 cm', 'de altura']] }, { com: [['Azul', '#3a4a8c', 'sofa'], ['Vinho', '#7c2836', 'sofa2'], ['Oliva', '#657a2c', 'sofa3']], estoque: 2 }),
    e('Pitanga', 'Varanda', 119000, 'cadeira4', 'Poltrona amarela para o canto que pega sol.', MOV, { precoDe: 139000 }), e('Hortelã', 'Quarto', 125000, 'cadeira3', 'Poltrona de leitura, macia e baixa.', MOV), e('Merlot', 'Sala', 295000, 'sofa2', 'Sofá curvo em veludo vinho.', MOV),
  ],
  sexshop: [
    e('Óleo de massagem 100 ml', 'Óleos', 8900, 'frasco', 'Perfume suave e toque seco.', VEU), e('Gel hidratante 100 ml', 'Géis', 6900, 'frasco2', 'À base de água, sem cor e sem cheiro forte.', VEU), e('Noite 100 ml', 'Óleos', 9900, 'frasco3', 'Óleo com lavanda, para antes de dormir.', VEU),
    e('Âmbar 100 ml', 'Óleos', 9900, 'frasco4', 'Óleo quente, com cheiro de baunilha.', VEU, { precoDe: 11900 }), e('Fresco 100 ml', 'Géis', 7400, 'frasco5', 'Gel com sensação gelada.', VEU),
  ],
  eletronicos: [
    e('Caixa de som portátil', 'Som', 45900, 'som', 'Som forte, alça para carregar e rádio.', { ...SOM, opcao: ['Voltagem', '110 V', '220 V', 'Bivolt'] }, { precoDe: 52900 }), e('Câmera de fole', 'Câmeras', 159000, 'camera', 'Peça de coleção, com tripé de madeira.', { pontos: [['Fole original', 'Couro conservado e sem furo.'], ['Tripé de madeira', 'Firme e com altura regulável.'], ['Peça única', 'Só tem esta.']], cuidados: 'Tire o pó com pincel macio. Guarde longe de umidade, com o fole fechado.' }, { estoque: 1 }),
    e('Relógio digital', 'Acessórios', 39900, 'relogio3', 'Visor digital, ponteiro e alarme.', REL), e('Relógio prata', 'Acessórios', 42900, 'relogio4', 'Caixa prateada e pulseira resistente.', REL),
  ],
  doces: [
    e('Bolinho de chocolate', 'Bolinhos', 5400, 'bolo', 'Massa molhadinha, recheio de creme e cobertura de chocolate.', { ...COM, opcao: ['Caixa com', '6', '12', '24'] }, { precos: { 12: 9900, 24: 18900 }, estoque: null }),
    e('Bolinho de frutas', 'Bolinhos', 5900, 'bolo2', 'Cobertura de frutas vermelhas.', { ...COM, opcao: ['Caixa com', '6', '12', '24'] }, { precos: { 12: 10900, 24: 19900 }, estoque: null }), e('Bolinho de caramelo', 'Festas', 5900, 'bolo3', 'Cobertura de caramelo com um toque de sal.', { ...COM, opcao: ['Caixa com', '6', '12', '24'] }, { precos: { 12: 10900, 24: 19900 }, estoque: null }),
  ],
  relogios: [
    e('Cronógrafo', 'Esportivos', 89000, '', 'Ponteiros e visor digital na mesma caixa.', REL, { com: [['Dourado', '#c9a24d', 'relogio'], ['Vermelho', '#d3202b', 'relogio2'], ['Azul', '#5d7396', 'relogio3'], ['Prata', '#c7c9cc', 'relogio4']], estoque: 4 }),
    e('Prata', 'Clássicos', 79000, 'relogio4', 'Prateado de ponta a ponta.', REL, { precoDe: 92000 }), e('Oceano', 'Esportivos', 84000, 'relogio3', 'Azul fechado, para usar todo dia.', REL), e('Rubi', 'Clássicos', 95000, 'relogio2', 'Detalhe vermelho na caixa.', REL),
  ],
  brinquedos: [
    e('Urso de pelúcia', 'Pelúcias', 11900, '', 'Pelo macio e laço no pescoço. A partir de 3 anos.', { ...BRI, medidas: [['35 cm', 'sentado'], ['3+', 'anos']] }, { com: [['Caramelo', '#b9772f', 'urso'], ['Rosa', '#c4627f', 'urso2'], ['Azul', '#6fa9bd', 'urso3']] }),
    e('Carrinho de corda', 'Carrinhos', 7900, '', 'Dá corda e ele anda sozinho. A partir de 5 anos.', { ...BRI, medidas: [['12 cm', 'de comprimento'], ['5+', 'anos']] }, { com: [['Verde', '#1e7a3c', 'carrinho'], ['Azul', '#1d3f9c', 'carrinho2'], ['Vinho', '#8c1c3c', 'carrinho3']] }),
    e('Ursa Rosa', 'Pelúcias', 12900, 'urso2', 'A irmã do urso, com laço listrado.', BRI, { precoDe: 14900 }), e('Urso Azul', 'Pelúcias', 12900, 'urso3', 'Para dormir abraçado.', BRI),
  ],
};
// O que faltava em cada tipo: toda categoria sugerida já nasce com alguma coisa dentro.
const LUZ = { pontos: [['Vidro montado à mão', 'Peça por peça, com a luz passando pela cor.'], ['Base pesada', 'Não tomba com esbarrão.'], ['Lâmpada comum', 'Rosca E27, fácil de achar.']], cuidados: 'Desligue da tomada e tire o pó com pano seco. Não molhe a parte elétrica.' };
const JOIA = { pontos: [['Banho dourado', 'Brilho que dura com cuidado simples.'], ['Fecho firme', 'Não abre sozinho.'], ['Vai na caixinha', 'Pronta para presente.']], cuidados: 'Guarde separado, longe de perfume e água. Limpe com flanela seca.' };
const CHEIRO = { pontos: [['Fica na pele', 'Dura do começo ao fim do dia.'], ['Frasco para deixar à vista', 'Vidro grosso, tampa de metal.'], ['Vai embalado', 'Protegido para não quebrar no caminho.']], medidas: [['50 ml', 'no frasco'], ['36', 'meses de validade']], cuidados: 'Guarde longe do sol e do calor do banheiro.' };
const DOCE = { pontos: [['Feito no dia', 'Sai do forno e vai para a caixa.'], ['Chocolate de verdade', 'Sem essência e sem gordura vegetal.'], ['Dá para dividir', 'Ou não.']], medidas: [['5 dias', 'fora da geladeira']], cuidados: 'Guarde em pote fechado, longe do calor.' };
EXEMPLOS.moveis.push(e('Aurora', 'Quarto', 69000, 'abajur', 'Abajur de vitral laranja, para a luz de antes de dormir.', { ...LUZ, medidas: [['56 cm', 'de altura'], ['40 cm', 'de largura']] }, { estoque: 2 }), e('Cogumelo', 'Quarto', 48000, 'abajur2', 'Luminária pequena de cabeceira, de vidro âmbar.', { ...LUZ, medidas: [['32 cm', 'de altura']] }, { precoDe: 54000 }), e('Toco', 'Varanda', 39000, 'banco', 'Banco de madeira entalhado à mão. Serve de assento e de apoio.', { pontos: [['Uma peça só', 'Esculpido no mesmo tronco, sem emenda.'], ['Madeira tratada', 'Aguenta a varanda coberta.'], ['Leve de mudar', 'Vai para onde a visita sentar.']], medidas: [['42 cm', 'de altura']], cuidados: 'Passe cera incolor uma vez por ano e evite chuva direta.' }));
EXEMPLOS.sexshop.push(e('Castiçal', 'Velas', 12900, 'castical', 'Dourado, para a luz baixa do jantar ao quarto.', { pontos: [['Base larga', 'Fica firme na mesa de cabeceira.'], ['Vela comum', 'Encaixa vela de qualquer mercado.'], ['Caixa lisa', 'Vai sem o nome da loja por fora.']], cuidados: 'Tire a cera fria com pano morno.' }), e('Caixa de segredos', 'Presentes', 15900, 'caixa', 'Laqueada em vermelho. Cabe o que você quiser guardar.', { pontos: [['Forro macio', 'Nada fica batendo lá dentro.'], ['Tampa justa', 'Fecha sem folga.'], ['Caixa lisa', 'Vai sem o nome da loja por fora.']], medidas: [['26 cm', 'de comprimento']], cuidados: 'Limpe com pano seco.' }));
EXEMPLOS.relogios.push(e('Bracelete Pombas', 'Pulseiras', 48000, 'pulseira', 'Mosaico azul e branco em aro dourado.', JOIA, { estoque: 2 }), e('Brinco Pagode', 'Brincos e colares', 32000, 'brinco', 'Par com pérolas e gota verde.', JOIA, { precoDe: 38000 }), e('Colar Contas', 'Brincos e colares', 39000, 'colar', 'Contas douradas com duas pedras âmbar.', JOIA));
EXEMPLOS.brinquedos.push(e('Xadrez de madeira', 'Jogos', 24900, 'xadrez', 'Tabuleiro de nogueira com as 32 peças. A partir de 6 anos.', { pontos: [['Peças com peso', 'Não caem com qualquer esbarrão.'], ['Feltro embaixo', 'Desliza sem riscar.'], ['Joga a família toda', 'Dos 6 aos 90.']], medidas: [['40 cm', 'de lado'], ['6+', 'anos']], cuidados: 'Pano seco. Guarde longe de umidade.' }));
EXEMPLOS.doces.push(e('Bolo de festa', 'Festas', 14900, 'cena-doces-7', 'Chocolate do começo ao fim. Serve dez pessoas.', DOCE, { estoque: null }), e('Caixa de cookies', 'Kits', 4900, 'cena-doces-4', 'Doze cookies com gotas de chocolate.', DOCE, { estoque: null }));
const ROU = { opcao: ['Tamanho', 'PP', 'P', 'M', 'G', 'GG'], pontos: [['Tecido que respira', 'Bom para o dia inteiro.'], ['Costura reforçada', 'Aguenta lavar e usar de novo.'], ['Cai bem', 'Nem justo nem largo.']], cuidados: 'Lave do avesso, em água fria, com cores parecidas. Seque na sombra. Passe em temperatura média, também do avesso.' };
const PET = { opcao: ['Porte', 'Pequeno', 'Médio', 'Grande'], pontos: [['Material resistente', 'Aguenta puxão e chuva.'], ['Não machuca', 'Sem quina e sem ponta.'], ['Fácil de limpar', 'Água, sabão e pronto.']], cuidados: 'Lave à mão com sabão neutro e seque na sombra. Confira a costura e a fivela de tempos em tempos, ainda mais com cachorro que puxa.' };
EXEMPLOS.roupas = [e('Camisa Jeans', 'Camisas', 16900, 'camisa', 'Jeans macio, gola larga e dois bolsos na frente.', ROU), e('Conjunto Jeans', 'Conjuntos', 28900, 'conjunto', 'Camisa e saia que saem juntas ou separadas.', ROU, { precoDe: 33900 }), e('Bolsa Ubud', 'Bolsas', 14900, 'bolsa', 'Palha trançada à mão, com alça de couro.', { pontos: [['Trançada à mão', 'Nenhuma sai igual à outra.'], ['Alça de couro', 'Fica no ombro ou atravessada.'], ['Fecho firme', 'Não abre andando.']], cuidados: 'Limpe com pano quase seco. Não molhe nem dobre a palha. Guarde com papel dentro, para manter a forma.' }), e('Saia Rosa', 'Saias', 15900, 'cena-roupas-13', 'Cintura marcada e movimento quando você anda.', ROU), e('Calça Areia', 'Calças', 18900, 'cena-roupas-6', 'Barra ajustada, para usar com tênis ou bota.', ROU), e('Casaco Turquesa', 'Casacos', 27900, 'cena-roupas-9', 'Segura o vento sem pesar no ombro.', ROU, { precoDe: 32900 })];
EXEMPLOS.beleza = [e('Gel hidratante 100 ml', 'Rosto', 6900, 'frasco2', 'Leve, some na pele em segundos.', VEU), e('Gel refrescante 100 ml', 'Rosto', 7400, 'frasco5', 'Para depois do sol.', VEU), e('Óleo corporal 100 ml', 'Corpo', 8900, 'frasco', 'Perfume suave e toque seco.', VEU, { precoDe: 9900 }), e('Óleo de lavanda 100 ml', 'Corpo', 9900, 'frasco3', 'Para o fim do dia.', VEU)];
EXEMPLOS.beleza.push(e('Pente Lírio', 'Cabelo', 8900, 'pente', 'Prende o coque e enfeita o cabelo.', { pontos: [['Dentes lisos', 'Não puxa nem quebra o fio.'], ['Segura firme', 'Do café à festa.'], ['Flores em relevo', 'Detalhe de pérola em cada uma.']], cuidados: 'Lave com água e sabão neutro.' }), e('Perfume Âmbar 50 ml', 'Perfumes', 18900, 'perfume', 'Quente e amadeirado, para a noite.', CHEIRO, { precoDe: 21900 }), e('Perfume Maré 50 ml', 'Perfumes', 18900, 'perfume2', 'Fresco e salgado, para o dia.', CHEIRO));
EXEMPLOS.pet = [e('Guia retrátil', 'Passeio', 7900, 'guia', 'Solta e recolhe no toque do dedo.', PET, { guia: { colunas: ['Porte', 'Peso, kg', 'Fita, m'], linhas: [['Pequeno', 'até 12', '3'], ['Médio', '12 a 25', '5'], ['Grande', '25 a 45', '5']], dica: 'Escolha pelo peso. Se o seu cachorro puxa muito, fique com o tamanho de cima.' } }), e('Peitoral Azul', 'Passeio', 8900, 'peitoral', 'Prende no corpo, não no pescoço.', PET), e('Coleira Osso', 'Passeio', 5900, 'coleira', 'Fivela em forma de osso e plaquinha para o nome.', PET), e('Urso para dormir junto', 'Brinquedos', 6900, 'urso', 'Companhia macia para a caminha.', BRI), e('Urso Azul', 'Brinquedos', 6900, 'urso3', 'Leve, para carregar pela casa.', BRI)];
// Loja de tudo um pouco: um de cada tipo, intercalados. O `true` é quem passa na abertura.
const DE_TUDO = [
  ['relogios', 'Cronógrafo', 'Cronógrafo', 'Relógios'], ['calcados', 'Nuvem', 'Tênis Nuvem', 'Calçados'], ['beleza', 'Gel hidratante 100 ml', 'Gel Hidratante', 'Beleza'], ['roupas', 'Saia Rosa', 'Saia Rosa', 'Moda'],
  ['pet', 'Guia retrátil', 'Guia Retrátil', 'Pet'], ['moveis', 'Pitanga', 'Poltrona Pitanga', 'Casa'], ['brinquedos', 'Urso de pelúcia', 'Urso de Pelúcia', 'Brinquedos', true], ['eletronicos', 'Caixa de som portátil', 'Caixa de Som', 'Eletrônicos'],
  ['calcados', 'Folha', 'Tênis Folha', 'Calçados'], ['relogios', 'Rubi', 'Relógio Rubi', 'Relógios', true], ['roupas', 'Conjunto Jeans', 'Conjunto Jeans', 'Moda'], ['beleza', 'Gel refrescante 100 ml', 'Gel Refrescante', 'Beleza'],
  ['moveis', 'Curva', 'Sofá Curva', 'Casa'], ['brinquedos', 'Carrinho de corda', 'Carrinho de Corda', 'Brinquedos'], ['eletronicos', 'Câmera de fole', 'Câmera de Fole', 'Eletrônicos', true], ['calcados', 'Noturno', 'Tênis Noturno', 'Calçados'],
  ['relogios', 'Oceano', 'Relógio Oceano', 'Relógios'], ['roupas', 'Camisa Jeans', 'Camisa Jeans', 'Moda'], ['beleza', 'Óleo de lavanda 100 ml', 'Óleo de Lavanda', 'Beleza', true], ['moveis', 'Lina', 'Poltrona Lina', 'Casa', true],
  ['pet', 'Coleira Osso', 'Coleira Osso', 'Pet'], ['moveis', 'Hortelã', 'Poltrona Hortelã', 'Casa'], ['calcados', 'Rubro', 'Tênis Rubro', 'Calçados'], ['relogios', 'Prata', 'Relógio Prata', 'Relógios'],
  ['roupas', 'Bolsa Ubud', 'Bolsa Ubud', 'Moda', true], ['beleza', 'Óleo corporal 100 ml', 'Óleo Corporal', 'Beleza'], ['roupas', 'Casaco Turquesa', 'Casaco Turquesa', 'Moda'], ['pet', 'Peitoral Azul', 'Peitoral Azul', 'Pet'],
  ['moveis', 'Merlot', 'Sofá Merlot', 'Casa'], ['calcados', 'Brisa', 'Tênis Brisa', 'Calçados', true],
];
EXEMPLOS.outro = DE_TUDO.map(([t, era, nome, categoria, vitrine = false]) => ({ ...EXEMPLOS[t].find((x) => x.nome === era), nome, categoria, vitrine }));

// Os textos da página inicial de cada tipo. A pessoa troca tudo no painel; aqui é só o ponto de partida, sem prometer frete nem prazo por ela.
const COMUM = {
  categorias: [], ofertasTitulo: 'Ofertas', novidadesTitulo: 'Novidades', colecoesTitulo: 'Explore a loja', colecoesTexto: 'Tudo separado do jeito que você procura.',
  vendidosTitulo: 'Mais vendidos', chamadaProduto: null, detalheProduto: null, sobre: '', fora: [], mosaico: [],
  promessas: [{ titulo: 'Atendimento de verdade', texto: 'Uma pessoa responde você no WhatsApp' }, { titulo: '7 dias para desistir', texto: 'Contados do dia em que você recebe' }, { titulo: 'Pedido acompanhado', texto: 'Um link mostra cada passo até chegar' }],
};
const pg = (frase, chamadaTitulo, chamadaTexto, detalheTitulo, detalheTexto) => ({ ...COMUM, frase, chamadaTitulo, chamadaTexto, detalheTitulo, detalheTexto });
const PAGINAS = {
  calcados: pg('Tênis para quem anda muito, corre leve e chega em casa inteiro.', 'Vá mais longe, com leveza', 'O par para usar o dia todo sem lembrar que está usando.', 'Conforto que você sente', 'Veja de perto o que faz diferença no pé.'),
  suplementos: pg('Treino pesado, rótulo claro e nada escondido na dose.', 'Mais uma repetição', 'Tudo para o treino render e a recuperação acompanhar.', 'O que tem dentro', 'Dose, rendimento e sabor, sem letra miúda.'),
  moveis: pg('Móveis para sentar sem pressa e ficar com vontade de receber gente.', 'A melhor cadeira da casa', 'Aquela peça que todo mundo disputa na sala.', 'Feito para ficar', 'Material, medida e acabamento, antes de você decidir.'),
  sexshop: pg('Cuidado, prazer e discrição, do carrinho até a sua porta.', 'Uma noite sem pressa', 'Escolha com calma. A caixa chega lisa, sem o nome da loja.', 'Suave de perto', 'Tudo que você quer saber antes de escolher.'),
  eletronicos: pg('Som alto, bateria cheia e a voltagem certa para a sua casa.', 'Aumenta o volume', 'Leve para a praia, para a laje ou para o quintal.', 'Por dentro e por fora', 'O que ele faz, sem ficha técnica de três páginas.'),
  doces: pg('Doce feito no dia, para dividir ou para fingir que ia dividir.', 'Só mais um', 'Peça a caixa e deixe a dieta para segunda.', 'Mordida por mordida', 'Massa, recheio e cobertura, do jeito que tem que ser.'),
  relogios: pg('Relógios e joias para o dia comum parecer uma data.', 'Na hora certa', 'Uma peça que combina com tudo que você já tem.', 'Cada detalhe', 'Caixa, visor e pulseira, vistos de perto.'),
  brinquedos: pg('Brinquedo para inventar história, cair no chão e continuar inteiro.', 'Hoje é dia de brincar', 'Presente que a criança larga a caixa para usar.', 'Aguenta a brincadeira', 'Tamanho, idade e material, para escolher sem erro.'),
  roupas: pg('Roupa boa de vestir, fácil de combinar e difícil de largar.', 'Vista e saia', 'A peça que resolve o dia inteiro.', 'Caimento de perto', 'Tecido, corte e medida antes de escolher.'),
  beleza: pg('Cuidado simples, que cabe na sua manhã.', 'Um minuto só seu', 'O passo que faltava na sua rotina.', 'O que vai na pele', 'Textura, volume e como usar.'),
  pet: pg('Tudo para quem abana o rabo quando você chega.', 'Hora do passeio', 'Escolha pelo porte e saia para a rua.', 'Feito para focinho', 'Tamanho, material e o que ele vai achar.'),
  outro: pg('Escolha com calma. A gente leva até você.', 'Feito para você', 'Dê uma olhada de perto.', 'Veja de perto', 'O que importa saber antes de comprar.'),
};
// Fotos livres que ilustram as coleções de exemplo (na ordem das categorias) e os lados do cartão grande. Autores em CREDITOS.md.
const cena = (...l) => l.map((x) => (x ? `exemplos/cena-${x}.webp` : null));
const CENAS = {
  calcados: [cena('suplementos-0', 'calcados-11', 'calcados-13'), cena('calcados-8', 'calcados-9', 'calcados-14', 'calcados-16')],
  suplementos: [cena(null, 'suplementos2-9', 'suplementos-0'), []],
  moveis: [cena('moveis-20', 'moveis-5', 'moveis-21'), cena('moveis-13', 'moveis-10', 'moveis-4', 'moveis-7')],
  sexshop: [cena('sexshop-2', 'sexshop-6'), cena('sexshop-1')],
  eletronicos: [cena('eletronicos-14', 'eletronicos-5', 'eletronicos-16'), cena('eletronicos-12', 'eletronicos-10', 'eletronicos-0', 'eletronicos-3')],
  doces: [cena('doces-4', 'doces-3'), cena('doces-7', 'doces-6', 'doces-2', 'doces-0')],
  relogios: [cena('relogios-2', 'relogios-10'), cena('relogios-11', 'relogios-7', 'relogios-1', 'relogios-3')],
  roupas: [cena('roupas-3', 'roupas-1', 'roupas-4'), cena('roupas-0', 'roupas-5')],
  beleza: [cena(null, 'beleza-1'), []],
  pet: [cena('pet-10', 'pet-11'), cena('pet-13', 'pet-9', 'pet-7', 'pet-12')],
  outro: [],
};
// O que cada tipo de loja costuma filtrar, além do que o cliente escolhe na hora de comprar. É só sugestão: o dono escreve qualquer outro no produto.
const GENERO = ['Feminino', 'Masculino', 'Unissex'];
const FILTROS = {
  calcados: { Gênero: GENERO, Idade: ['Bebê', 'Infantil', 'Adulto'], Material: ['Malha', 'Couro', 'Sintético'] }, suplementos: { Objetivo: ['Força', 'Energia', 'Recuperação'], Sem: ['Lactose', 'Glúten', 'Açúcar'] },
  moveis: { Lugares: ['1', '2', '3', '4 ou mais'], Material: ['Madeira', 'Veludo', 'Linho', 'Metal', 'Couro'] }, sexshop: { 'Para quem': ['Ela', 'Ele', 'Casal'], Base: ['Água', 'Óleo', 'Silicone'] },
  eletronicos: { Conexão: ['Bluetooth', 'Wi-Fi', 'USB-C', 'Com fio'], Estado: ['Novo', 'Usado', 'Recondicionado'] }, doces: { Sem: ['Glúten', 'Lactose', 'Açúcar'], Ocasião: ['Aniversário', 'Casamento', 'Presente'] },
  relogios: { Gênero: GENERO, Material: ['Aço', 'Couro', 'Ouro', 'Prata', 'Borracha'] }, brinquedos: { Idade: ['0 a 2 anos', '3 a 5 anos', '6 a 8 anos', '9 anos ou mais'], Gênero: ['Menina', 'Menino', 'Unissex'], Material: ['Pelúcia', 'Madeira', 'Metal', 'Plástico', 'Papel'] },
  roupas: { Gênero: GENERO, Idade: ['Bebê', 'Infantil', 'Juvenil', 'Adulto'], Material: ['Algodão', 'Jeans', 'Linho', 'Malha', 'Palha'] }, beleza: { Gênero: GENERO, 'Tipo de pele': ['Todas', 'Seca', 'Oleosa', 'Sensível'] },
  pet: { Bicho: ['Cachorro', 'Gato'], Fase: ['Filhote', 'Adulto', 'Idoso'] }, outro: { Gênero: GENERO, Idade: ['Infantil', 'Adulto'], Material: ['Madeira', 'Metal', 'Tecido', 'Plástico'] },
};
// Subcategoria e filtros dos produtos de exemplo.
const U = 'Unissex'; const AD = 'Adulto';
const FICHAS = {
  calcados: { Brisa: ['Leves', { Gênero: ['Feminino'], Idade: [AD], Material: ['Malha'] }], Noturno: ['Casuais', { Gênero: ['Masculino'], Idade: [AD], Material: ['Malha'] }], Rubro: ['Leves', { Gênero: ['Masculino'], Idade: [AD], Material: ['Malha'] }], Folha: ['Terra', { Gênero: [U], Idade: [AD], Material: ['Sintético'] }], Nuvem: ['Casuais', { Gênero: ['Feminino'], Idade: [AD], Material: ['Malha'] }], Mar: ['Escola', { Gênero: [U], Idade: ['Infantil'], Material: ['Malha'] }] },
  suplementos: { 'Whey concentrado 900 g': ['Concentrado', { Objetivo: ['Recuperação'] }], 'Creatina pura 300 g': ['Monohidratada', { Objetivo: ['Força'], Sem: ['Lactose', 'Glúten', 'Açúcar'] }], 'Pré-treino frutas 300 g': ['Com cafeína', { Objetivo: ['Energia'], Sem: ['Lactose'] }], 'Isolado 900 g': ['Isolado', { Objetivo: ['Recuperação'], Sem: ['Lactose', 'Açúcar'] }], 'Blend 900 g': ['Blend', { Objetivo: ['Recuperação'] }], 'Pump 300 g': ['Sem cafeína', { Objetivo: ['Força'], Sem: ['Lactose'] }] },
  moveis: { Lina: ['Poltronas', { Lugares: ['1'], Material: ['Veludo', 'Madeira'] }], Curva: ['Sofás', { Lugares: ['2'], Material: ['Veludo'] }], Pitanga: ['Poltronas', { Lugares: ['1'], Material: ['Veludo'] }], Hortelã: ['Poltronas', { Lugares: ['1'], Material: ['Veludo'] }], Merlot: ['Sofás', { Lugares: ['2'], Material: ['Veludo'] }], Aurora: ['Luminárias', { Material: ['Metal'] }], Cogumelo: ['Luminárias', { Material: ['Metal'] }], Toco: ['Bancos', { Lugares: ['1'], Material: ['Madeira'] }] },
  sexshop: { 'Óleo de massagem 100 ml': ['Massagem', { 'Para quem': ['Casal'], Base: ['Óleo'] }], 'Gel hidratante 100 ml': ['Neutros', { 'Para quem': ['Ela', 'Ele'], Base: ['Água'] }], 'Noite 100 ml': ['Massagem', { 'Para quem': ['Casal'], Base: ['Óleo'] }], 'Âmbar 100 ml': ['Que esquentam', { 'Para quem': ['Casal'], Base: ['Óleo'] }], 'Fresco 100 ml': ['Que gelam', { 'Para quem': ['Ela', 'Ele'], Base: ['Água'] }], Castiçal: ['Castiçais', { 'Para quem': ['Casal'] }], 'Caixa de segredos': ['Caixas', { 'Para quem': ['Ela', 'Ele', 'Casal'] }] },
  eletronicos: { 'Caixa de som portátil': ['Caixas de som', { Conexão: ['Com fio'], Estado: ['Novo'] }], 'Câmera de fole': ['Coleção', { Estado: ['Usado'] }], 'Relógio digital': ['Relógios', { Estado: ['Novo'] }], 'Relógio prata': ['Relógios', { Estado: ['Novo'] }] },
  doces: { 'Bolinho de chocolate': ['Chocolate', { Ocasião: ['Aniversário', 'Presente'] }], 'Bolinho de frutas': ['Frutas', { Ocasião: ['Presente'] }], 'Bolinho de caramelo': ['Para dividir', { Ocasião: ['Aniversário', 'Casamento'] }], 'Bolo de festa': ['Bolos', { Ocasião: ['Aniversário'] }], 'Caixa de cookies': ['Cookies', { Ocasião: ['Presente'] }] },
  relogios: { Cronógrafo: ['Cronógrafos', { Gênero: ['Masculino'], Material: ['Borracha'] }], Prata: ['Metal', { Gênero: [U], Material: ['Aço'] }], Oceano: ['Cronógrafos', { Gênero: ['Masculino'], Material: ['Borracha'] }], Rubi: ['Metal', { Gênero: ['Feminino'], Material: ['Aço'] }], 'Bracelete Pombas': ['Braceletes', { Gênero: ['Feminino'], Material: ['Ouro'] }], 'Brinco Pagode': ['Brincos', { Gênero: ['Feminino'], Material: ['Ouro'] }], 'Colar Contas': ['Colares', { Gênero: ['Feminino'], Material: ['Ouro'] }] },
  brinquedos: { 'Urso de pelúcia': ['Ursos', { Idade: ['3 a 5 anos', '6 a 8 anos'], Gênero: [U], Material: ['Pelúcia'] }], 'Carrinho de corda': ['De corda', { Idade: ['6 a 8 anos', '9 anos ou mais'], Gênero: [U], Material: ['Metal'] }], 'Ursa Rosa': ['Ursos', { Idade: ['3 a 5 anos'], Gênero: [U], Material: ['Pelúcia'] }], 'Urso Azul': ['Ursos', { Idade: ['3 a 5 anos'], Gênero: [U], Material: ['Pelúcia'] }], 'Xadrez de madeira': ['Tabuleiro', { Idade: ['6 a 8 anos', '9 anos ou mais'], Gênero: [U], Material: ['Madeira'] }] },
  roupas: { 'Camisa Jeans': ['Manga longa', { Gênero: [U], Idade: [AD], Material: ['Jeans'] }], 'Conjunto Jeans': ['Saia e camisa', { Gênero: ['Feminino'], Idade: [AD], Material: ['Jeans'] }], 'Bolsa Ubud': ['De ombro', { Gênero: ['Feminino'], Idade: [AD], Material: ['Palha'] }], 'Saia Rosa': ['Midi', { Gênero: ['Feminino'], Idade: [AD], Material: ['Algodão'] }], 'Calça Areia': ['Jogger', { Gênero: [U], Idade: [AD], Material: ['Algodão'] }], 'Casaco Turquesa': ['Leves', { Gênero: ['Feminino'], Idade: [AD], Material: ['Malha'] }] },
  beleza: { 'Gel hidratante 100 ml': ['Hidratantes', { Gênero: [U], 'Tipo de pele': ['Oleosa', 'Todas'] }], 'Gel refrescante 100 ml': ['Pós-sol', { Gênero: [U], 'Tipo de pele': ['Todas'] }], 'Óleo corporal 100 ml': ['Óleos', { Gênero: ['Feminino'], 'Tipo de pele': ['Seca'] }], 'Óleo de lavanda 100 ml': ['Óleos', { Gênero: [U], 'Tipo de pele': ['Seca'] }], 'Pente Lírio': ['Pentes', { Gênero: ['Feminino'] }], 'Perfume Âmbar 50 ml': ['Amadeirados', { Gênero: [U] }], 'Perfume Maré 50 ml': ['Frescos', { Gênero: [U] }] },
  pet: { 'Guia retrátil': ['Guias', { Bicho: ['Cachorro'], Fase: ['Adulto', 'Idoso'] }], 'Peitoral Azul': ['Peitorais', { Bicho: ['Cachorro'], Fase: ['Filhote', 'Adulto'] }], 'Coleira Osso': ['Coleiras', { Bicho: ['Cachorro', 'Gato'], Fase: ['Adulto'] }], 'Urso para dormir junto': ['Pelúcias', { Bicho: ['Cachorro', 'Gato'], Fase: ['Filhote'] }], 'Urso Azul': ['Pelúcias', { Bicho: ['Cachorro'], Fase: ['Filhote', 'Adulto'] }] },
};
FICHAS.outro = Object.fromEntries(DE_TUDO.map(([t, era, nome]) => [nome, FICHAS[t][era]]));
for (const t of TIPOS) { const [cols = [], mosaico = []] = CENAS[t.id] ?? []; t.pagina = { ...PAGINAS[t.id], mosaico, logo: null, ordem: [], vitrine: [], divulga: { titulo: '', texto: '', foto: null } }; t.exemplos = EXEMPLOS[t.id].map((x) => { const [sub = '', ficha = {}] = FICHAS[t.id]?.[x.nome] ?? []; return { ...x, sub, ficha }; }); t.filtros = Object.entries(FILTROS[t.id]).map(([nome, valores]) => ({ nome, valores })); t.fotosColecoes = cols; }

export const tipoDe = (id) => TIPOS.find((t) => t.id === id) || TIPOS[TIPOS.length - 1];
