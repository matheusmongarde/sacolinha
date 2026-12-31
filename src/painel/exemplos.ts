import { tipoDe } from '../../compartilhado/tipos.mjs';
import type { Colecao, Loja, LojaDona, Opcao, Produto, Vitrine } from '../modelo';

/** Os produtos de exemplo de um tipo, montados aqui para a prévia, sem gravar nada. */
export function exemplosDe(tipo: string): { produtos: Produto[]; colecoes: Colecao[] } {
  const t = tipoDe(tipo) as any;
  const produtos: Produto[] = (t.exemplos as any[]).map((e, i) => ({
    ...e, id: 9001 + i, slug: `exemplo-${i}`, marca: '', vitrine: e.vitrine ?? true, exemplo: true, novo: i < 3, situacao: 'ativo',
    fotos: e.fotos.map((f: any) => ({ arquivo: `exemplos/${f.arquivo}.webp`, recortada: !f.inteira, fundo: null, valor: f.valor ?? null })),
    variantes: (e.opcoes as Opcao[]).reduce<string[][]>((l, o) => l.flatMap((c) => o.valores.map((v) => [...c, v.nome])), [[]]).map((valores, j) => ({ id: 90000 + i * 100 + j, valores, estoque: e.estoque, preco: valores.map((x) => e.precos?.[x]).find(Boolean) ?? null })),
  }));
  const colecoes = [...new Set(produtos.map((p) => p.categoria))].slice(0, t.fotosColecoes.length).map((nome, i) => ({ id: 9001 + i, nome, slug: `exemplo-${i}`, descricao: '', foto: t.fotosColecoes[i], produtos: produtos.filter((p) => p.categoria === nome).map((p) => p.id) }));
  return { produtos, colecoes };
}
/** O jeito que o cliente vê a loja, a partir do que o dono está mexendo. */
export function comoCliente(l: LojaDona): Loja { return { ...l, categorias: tipoDe(l.tipo).categorias, nota: false, medir: null, campanha: null, muda: null, juntos: [], corte: l.frete.corte, recesso: l.frete.recesso, privacidade: null, clube: null, conta: true, lembra: false, avisa: false, cotar: false, gratis: l.gratis.filter((r) => r.liga && r.minimo > 0 && r.teto === null && !r.primeira && !r.produtos.length).map(({ minimo, ufs }) => ({ minimo, ufs })), pagamento: { pix: true, cartao: true, entrega: l.pagamento.entrega, entregaAte: 10, noCartao: null } }; }

/** A loja inteira de um tipo que ainda não foi criada, para a pessoa ver antes de abrir. */
export function lojaDeExemplo(tipo: string, nome: string): Vitrine {
  const t = tipoDe(tipo) as any; const n = nome.trim() || t.palavra;
  return { ...exemplosDe(tipo), maisVendidos: [], loja: { nota: false, medir: null, campanha: null, muda: null, juntos: [], corte: '', recesso: { de: '', ate: '' }, privacidade: null, clube: null, conta: true, lembra: false, avisa: false, cotar: false, gratis: [], trocas: { dias: 7, defeito: 90, bonus: 0 }, nome: n, tipo, aberta: true, adulto: false, visual: t.visual, recado: '', contato: { whatsapp: '11900000000', email: '', instagram: '', endereco: '', responsavel: '', documento: '' }, entregas: [{ id: 'casa', nome: 'Entrega em casa', preco: 0, prazo: '', endereco: true, gratisAcima: null }], horarios: [1, 2, 3, 4, 5].map((dia) => ({ dia, aberto: true, abre: '09:00', fecha: '18:00' })), pagina: t.pagina, politicas: { trocas: '', privacidade: '' }, categorias: t.categorias, regras: { minimo: 0, itens: 0, descontoPix: 0, parcelas: 0, parcelaMin: 0, prefixo: '' }, pagamento: { pix: true, cartao: true, entrega: false, entregaAte: 10, noCartao: null } } };
}
