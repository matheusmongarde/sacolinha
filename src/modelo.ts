export type Visual = { fundo: string; tinta: string; botao: string; ponto: string; chao: 'claro' | 'escuro'; fonte: string; cantos: string };
export type Foto = { arquivo: string; recortada: boolean; fundo: string | null; valor: string | null };
export type Opcao = { nome: string; valores: { nome: string; cor?: string }[] };
export type Variante = { id: number; valores: string[]; preco: number | null; cheio?: number; antes?: number; estoque: number | null; sku?: string; vendidos30?: number };
export type Situacao = 'ativo' | 'rascunho' | 'arquivado';
export type Caixa = { altura: number | null; largura: number | null; comprimento: number | null };
export type Avaliacao = { id: number; nota: number; texto: string; fotos: string[]; nome: string; opcao: string; resposta: string; quando: number };
export type AvaliacaoDona = Avaliacao & { estado: 'nova' | 'publicada' | 'escondida'; pedido: number; produto: number; produtoNome: string; foto: string | null; fundo: string | null; cliente: string; telefone: string; teste: boolean };
export type ParaAvaliar = { id: number; produto: number; nome: string; opcao: string; foto: string | null; fundo: string | null; dada: { nota: number; texto: string; fotos: string[] } | null };
/** Uma venda desmontada: o que entrou, o que saiu e o que sobrou. `falta`: a loja não sabe. `estimado`: calculou sem o valor de verdade. */
export type Lucro = { venda: number; credito: number; produtos: number; taxa: number; frete: number; volta: number; embalagem: number; imposto: number; sobra: number; falta: ('custo' | 'taxa')[]; estimado: ('taxa' | 'frete')[] };
export type Custos = { embalagem: number; imposto: number; taxas: { pix: number | null; cartao: number | null; entrega: number | null } };
/** Guia de medidas: a primeira coluna é o tamanho que a pessoa escolhe. */
export type Guia = { colunas: string[]; linhas: string[][]; dica: string };
export type Produto = {
  estrelas?: { media: number; total: number; notas: number[] } | null; guia: Guia | null; cuidados: string;
  id: number; slug: string; nome: string; descricao: string; categoria: string; sub: string; ficha: Record<string, string[]>; marca: string; preco: number; precoDe: number | null; opcoes: Opcao[]; vitrine: boolean; novo: boolean; clube?: number | null; clubeAte?: number | null; cheio?: number; campanha?: boolean; antes?: number; preparo?: number | null;
  pontos: { titulo: string; texto: string }[]; medidas: { valor: string; nome: string }[]; fotos: Foto[]; variantes: Variante[];
  situacao?: Situacao; custo?: number | null; peso?: number | null; caixa?: Caixa | null; ncm?: string; origem?: number; criadoEm?: number; vendidos7?: number; exemplo?: boolean;
};
export type Colecao = { id: number; nome: string; slug: string; descricao: string; foto: string | null; produtos: number[] };
export type Entrega = { id: string; nome: string; preco: number; prazo: string; endereco: boolean; gratisAcima: number | null; ceps?: string; area?: 'cidade' | 'tudo' | 'ceps'; dias?: number | null };
/** O desconto de levar o conjunto. */
export type Junto = { id: number; nome: string; produtos: number[]; tipo: 'percentual' | 'valor'; valor: number };
export type JuntoDono = Junto & { ativo: boolean; vezes: number; deu: number; vendeu: number };
export type CampanhaLoja = { id: number; nome: string; frase: string; acaba: number; conta: boolean; clube: boolean; cupom: boolean; frete: number | null; tudo: boolean };
export type CampanhaDona = Omit<CampanhaLoja, 'tudo' | 'frete'> & { comeca: number; desconto: number; itens: { produto: number; preco: number | null }[]; cores: Omit<Visual, 'fonte' | 'cantos'> | null; frete: boolean; freteMinimo: number; ativa: boolean; pedidos: number; vendeu: number; deu: number; ritmo: { durante: number; antes: number } | null; situacao: 'desligada' | 'agendada' | 'encerrada' | 'valendo' };
export type Oferta = Entrega & { cheio: number; regra: string; cupomVale: boolean; chega?: string; ate?: string | null };
export type Cotacao = { uf: string; opcoes: Oferta[]; falhou: boolean; demonstracao: boolean; quase: { falta: number; minimo: number } | null; primeira: boolean };
export type Regra = { id: string; liga: boolean; nome: string; minimo: number; ufs: string[]; produtos: number[]; primeira: boolean; teto: number | null; vale: 'barata' | 'todas' };
export type Frete = { origem: Endereco; ie: string; dias: number; caixa: { peso: number; altura: number; largura: number; comprimento: number }; reserva: number | null; fora: string[]; corte: string; recesso: { de: string; ate: string } };
export type Envio = { id: number; conexao: string; nome: string; preco: number; estado: 'carrinho' | 'paga' | 'pronta' | 'fora'; rastreio: string; fase: string; erro: string };
export type Ponto = { x: number; y: number };
export type Caminho = { fase: 'andando' | 'chegando' | 'retirar' | 'problema' | 'entregue'; destino: { cidade: string; uf: string; ponto: Ponto | null }; passos: { id: number; quando: number; texto: string; cidade: string; uf: string; mao: boolean; ponto: Ponto | null }[] };
export type Contato = { whatsapp: string; email: string; instagram: string; endereco: string; responsavel: string; documento: string };
export type Dia = { dia: number; aberto: boolean; abre: string; fecha: string };
export type PaginaTextos = {
  categorias: { nome: string; foto: string | null }[]; frase: string; ofertasTitulo: string; novidadesTitulo: string; colecoesTitulo: string; colecoesTexto: string; chamadaTitulo: string; chamadaTexto: string; chamadaProduto: number | null;
  detalheTitulo: string; detalheTexto: string; detalheProduto: number | null; vendidosTitulo: string; sobre: string; promessas: { titulo: string; texto: string }[]; mosaico: string[]; fora: string[]; logo: string | null; ordem: string[]; vitrine: number[]; divulga: { titulo: string; texto: string; foto: string | null };
};
export type Regras = { prefixo: string; minimo: number; itens: number; porDia: number; descontoPix: number; parcelas: number; parcelaMin: number; expira: number; estoqueBaixo: number; foraDoHorario: boolean; preparo: 'completo' | 'separar' | 'direto' };
/** Sem cargo é o dono. */
export type Cargo = { id: number; nome: string; cor: string; areas: Record<string, number>; extras: string[] };
/** O clube do lado do dono, e o que quem compra vê. */
export type ClubeDono = { liga: boolean; nome: string; frase: string; preco: number; quem: string | null; desconto: number; comCupom: boolean; frete: { liga: boolean; minimo: number; teto: number | null; vale: 'barata' | 'todas' } };
export type ClubeLoja = Omit<ClubeDono, 'liga' | 'quem'> & { aberto: boolean; como: 'formulario' | 'pagina' | 'direto' | null; conexao: string | null; publica?: string };
export type Mensalidade = { id: number; valor: number; estado: 'paga' | 'devolvendo' | 'devolvida' | 'falhou' | 'contestada' | 'esperando'; em: number; recado: string };
export type Assinatura = { id: number; estado: 'abrindo' | 'aberta' | 'confirmando' | 'ativa' | 'pausada' | 'atrasada' | 'cancelada'; vale: boolean; ate: number | null; proxima: number | null; parado: boolean; preco: number; desde: number | null; recado: string; conexao: string; teste: boolean; url: string | null; desfaz: boolean; cartao: 'formulario' | 'pagina' | 'direto' | null; arrepende: boolean; poupou: number; cobrancas: Mensalidade[] };
export type AssinaturaDona = Assinatura & { nome: string; email: string; servico: string; pedidos: number; telefone: string; usou: number | null };
type Base = { nome: string; tipo: string; aberta: boolean; adulto: boolean; visual: Visual; recado: string; contato: Contato; entregas: Entrega[]; horarios: Dia[]; pagina: PaginaTextos; politicas: { trocas: string; privacidade: string } };
export type Loja = Base & { nota: boolean; medir: { analytics?: string; meta?: string; tiktok?: string } | null; campanha: CampanhaLoja | null; muda: number | null; juntos: Junto[]; corte: string; recesso: { de: string; ate: string }; privacidade: { titulo: string; texto: string }[] | null; clube: ClubeLoja | null; categorias: string[]; trocas: { dias: number; defeito: number; bonus: number }; regras: Pick<Regras, 'minimo' | 'itens' | 'descontoPix' | 'prefixo' | 'parcelas' | 'parcelaMin'>; conta: boolean; lembra: boolean; avisa: boolean; cotar: boolean; gratis: { minimo: number; ufs: string[]; campanha?: boolean }[]; pagamento: { pix: boolean; cartao: boolean; entrega: boolean; entregaAte: number; noCartao: { conexao: string; como: Jeito['como']; publica?: string; tetos?: Record<string, number> } | null } };
export type Fiscal = { quando: 'pago' | 'enviado' | 'mao'; regime: 1 | 4; dentro: string; fora: string; csosn: string; pis: string; cofins: string; natureza: string; recado: string; reforma: { situacao: string; classe: string; uf: string; municipio: string; cbs: string } };
export type LojaDona = Base & { custos: Custos; lembrar: { liga: boolean; horas: number; segundo: boolean; cupom: string }; avaliar: { liga: boolean; dias: number; sozinha: boolean; premio: number; minimo: number | null }; clube: ClubeDono; trocas: { dias: number; defeito: number; bonus: number; sozinha: boolean; cancelar: boolean }; fiscal: Fiscal; gratis: Regra[]; frete: Frete; regras: Regras; pagamento: { quem: { pix: string | null; cartao: string | null }; entrega: boolean; entregaAte: number }; avisos: { site: string; dono: boolean; cliente: Record<string, { liga: boolean; recado: string; zap?: boolean }> } };
export type Vitrine = { prova?: boolean; loja: Loja | null; produtos: Produto[]; colecoes: Colecao[]; maisVendidos: number[] };
export type Cupom = { codigo: string; tipo: 'percentual' | 'valor' | 'frete'; valor: number; minimo: number; quem?: 'todos' | 'primeira'; uma?: boolean };
export type CupomDono = Cupom & { id: number; limite: number | null; comeca: number | null; acaba: number | null; ativo: boolean; usos: number; dado: number; vendeu: number; dias: number[]; hoje: string; novos: number; ultimo: number | null; situacao: 'ativo' | 'desligado' | 'agendado' | 'encerrado' | 'esgotado' };
export type Endereco = { cep: string; rua: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string };
export type Cobranca = { meio: 'pix' | 'cartao'; conexao: string; estado: 'abrindo' | 'aberto' | 'pago' | 'recusado' | 'cancelado' | 'contestado'; recado: string; vence: number | null; copia: string | null; url: string | null };
export type Jeito = { meio: 'pix' | 'cartao'; conexao: string; como: 'direto' | 'formulario' | 'pagina'; total: number; publica?: string; tetos?: Record<string, number> };
export type Devolucao = { id: number; valor: number; estado: 'pedida' | 'feita' | 'falhou'; motivo: string; erro: string; quando: number };
export type Quer = 'dinheiro' | 'credito' | 'troca';
export type Troca = {
  id: number; estado: 'pedida' | 'aprovada' | 'voltando' | 'chegou' | 'feita' | 'recusada' | 'desistiu'; motivo: 'desistiu' | 'tamanho' | 'defeito' | 'errado'; texto: string; fotos: string[]; quer: Quer; valor: number; frete: number; bonus: number;
  como: '' | 'etiqueta' | 'fora' | 'loja' | 'nada'; recado: string; codigo: string; transporte: string; resposta: string; devolvido: number; credito: { codigo: string; valor: number } | null; novo: { numero: number; codigo: string } | null; quando: number;
  itens: { id: number; nome: string; opcao: string; foto: string | null; fundo: string | null; preco: number; quantidade: number; nova: string; voltou: number }[]; passos: { passo: string; quando: number }[];
  devolverPara?: string; etiqueta?: string; preco?: number | null; erro?: string; demo?: boolean;
};
export type TrocaDona = Troca & { pedido: number; codigoPedido: string; nome: string; telefone: string; teste: boolean };
/** O que a página de troca recebe. */
export type Trocavel = {
  itens: { id: number; nome: string; opcao: string; foto: string | null; fundo: string | null; preco: number; quantidade: number; restam: number; opcoes: { id: number; nome: string; restam: number | null; mesma: boolean; foto: string | null }[] }[];
  subtotal: number; desconto: number; frete: number; antes: number; bonus: number; chegou: number | null; porFora: boolean; arrependeu: boolean; freteVolta: boolean; motivos: { id: Troca['motivo']; nome: string; foto: boolean; dias: number; vale: boolean }[];
};
export type NotaFiscal = { id: number; troca: number | null; tipo: 'venda' | 'devolucao'; estado: 'falta' | 'enviando' | 'processando' | 'autorizada' | 'erro' | 'cancelada'; numero: string; chave: string; teste: boolean; temXml: boolean; quando: number; autorizada: number | null; recado?: string; cartas?: number; carta?: string };
export type Pedido = {
  avaliar?: { itens: ParaAvaliar[]; premio: number } | null; lucro?: Lucro | null; freteCusto?: number | null;
  numero: number; codigo: string; nome: string; telefone: string; entrega: { nome: string; prazo: string; endereco: boolean }; endereco: Endereco | null; observacao: string;
  subtotal: number; desconto: number; cupom: string; frete: number; total: number; pagamento: 'pix' | 'cartao' | 'whatsapp' | 'entrega' | 'credito' | 'troca'; credito: number; trocaDe: number | null; trocas: Troca[]; emTroca?: number; notas: NotaFiscal[]; podeCancelar?: boolean; podeTrocar?: boolean; cobranca: Cobranca | null; devolvido: number; teste: boolean; temDocumento: boolean; vence: number | null; jeitos?: Jeito[]; dono?: boolean; rastro?: Caminho | null; demo?: boolean; servico?: { conexao: string; id: string; nome: string; preco: number } | null; freteCheio?: number | null; freteRegra?: string; clube?: { poupou: number } | null; chega?: string | null; sai?: string | null; junto: number; juntos: { id: number; nome: string; vezes: number; valor: number }[]; campanha?: { id: number; nome: string; deu: number } | null; envios?: Envio[]; devolucoes?: Devolucao[]; selo?: 'novo' | 'mudou' | null; datas?: { pago: number | null; enviado: number | null; entregue: number | null; cancelado?: number | null }; pago: boolean; etapa: 'novo' | 'enviado' | 'entregue' | 'cancelado'; rastreio: string; criadoEm: number;
  pix: string | null; qr?: string | null; email?: string; documento?: string; nota?: string; itens: { nome: string; opcao: string; foto: string | null; fundo: string | null; preco: number; quantidade: number; variante?: number; id?: number; faltou?: number; produto?: number | null }[]; passos?: { passo: string; quando: number; por?: string }[];
  separado?: number | null; embalado?: number | null; espera?: string | null; vez?: number; avisado?: { quando: number; por: string } | null;
};
/** Se a loja está dando conta: o que entra, o que sai, a demora e as entregas no dia certo. */
export type Ritmo = { dias: { dia: string; entrou: number; saiu: number }[]; entra: number; sai: number; fila: number; horas: number | null; chegaram: number; noDia: number };
export type ContaCliente = { email: string; nome: string; telefone: string; documento: string; novidades: boolean; enderecos: (Endereco & { id: number })[]; pedidos: Pedido[]; creditos: { codigo: string; saldo: number }[]; clube: Assinatura | null };
