import { pode, tem } from '../../compartilhado/cargos.mjs';
import type { Cargo } from '../modelo';
import type { NomeIcone } from './comum';

export type Aba = { u: string; nome: string; areas: string[]; n?: number };
/** O painel inteiro: onze lugares, cada um com as partes que são dele. */
export const MENU: { k: string; nome: string; ic: NomeIcone; abas: Aba[] }[] = [
  { k: '', nome: 'Hoje', ic: 'inicio', abas: [{ u: '', nome: 'Hoje', areas: [] }] },
  { k: 'pedidos', nome: 'Pedidos', ic: 'pedidos', abas: [{ u: '', nome: 'Pedidos', areas: ['pedidos', 'preparo', 'envio'] }, { u: 'trocas', nome: 'Trocas', areas: ['trocas'] }] },
  { k: 'clientes', nome: 'Clientes', ic: 'clientes', abas: [{ u: '', nome: 'Quem comprou', areas: ['clientes'] }, { u: 'sacolas', nome: 'Sacolas esquecidas', areas: ['sacolas'] }, { u: 'avaliacoes', nome: 'Avaliações', areas: ['avaliacoes'] }, { u: 'clube', nome: 'Clube', areas: ['clube'] }] },
  { k: 'produtos', nome: 'Produtos', ic: 'produtos', abas: [{ u: '', nome: 'Todos', areas: ['produtos'] }, { u: 'estoque', nome: 'Estoque', areas: ['estoque'] }, { u: 'colecoes', nome: 'Coleções', areas: ['produtos'] }, { u: 'tirar-fundo', nome: 'Tirar fundo', areas: ['produtos'] }, { u: 'arte', nome: 'Arte para post', areas: ['produtos'] }] },
  { k: 'promocoes', nome: 'Promoções', ic: 'descontos', abas: [{ u: '', nome: 'Cupons', areas: ['promocoes'] }, { u: 'juntos', nome: 'Compre junto', areas: ['promocoes'] }, { u: 'campanhas', nome: 'Campanhas', areas: ['promocoes'] }] },
  { k: 'dinheiro', nome: 'Dinheiro', ic: 'analises', abas: [{ u: '', nome: 'Vendas e lucro', areas: ['dinheiro'] }, { u: 'devolucoes', nome: 'Devoluções', areas: ['dinheiro'] }, { u: 'notas', nome: 'Notas fiscais', areas: ['notas'] }] },
  { k: 'equipe', nome: 'Equipe', ic: 'equipe', abas: [{ u: 'conversas', nome: 'Conversas', areas: [] }, { u: 'calendario', nome: 'Calendário', areas: [] }, { u: 'mural', nome: 'Mural', areas: [] }] },
  { k: 'pagina', nome: 'Página da loja', ic: 'pagina', abas: [{ u: '', nome: 'Página da loja', areas: ['pagina'] }] },
  { k: 'configuracoes', nome: 'Configurações', ic: 'ajustes', abas: [{ u: '', nome: 'Configurações', areas: ['configuracoes'] }] },
  { k: 'ranking', nome: 'Ranking', ic: 'trofeu', abas: [{ u: '', nome: 'Ranking', areas: [] }] },
  { k: 'atualizacoes', nome: 'Atualizações', ic: 'estrela', abas: [{ u: '', nome: 'Atualizações', areas: [] }] },
];
export const endereco = (k: string, u = '') => ['/painel', k, u].filter(Boolean).join('/');
/** O menu desta pessoa: o que o cargo não vê nem aparece. */
export const menuDe = (cargo: Cargo | null) => MENU.map((m) => ({ ...m, abas: m.abas.filter((a) => !a.areas.length || a.areas.some((x) => pode(cargo, x))) })).filter((m) => m.abas.length);
/** Endereços de antes da mudança: favorito e link de e-mail continuam abrindo. */
const ANTIGOS: Record<string, string> = { despacho: 'pedidos/separar', trocas: 'pedidos/trocas', sacolas: 'clientes/sacolas', avaliacoes: 'clientes/avaliacoes', clube: 'clientes/clube', descontos: 'promocoes', estoque: 'produtos/estoque', colecoes: 'produtos/colecoes', 'tirar-fundo': 'produtos/tirar-fundo', arte: 'produtos/arte', analises: 'dinheiro' };
export function novoEndereco(rota: string) { const [, , a, ...r] = rota.split('/'); if (!ANTIGOS[a] || (a === 'trocas' && /^\d+$/.test(r[0] ?? ''))) return null; return ['/painel', ANTIGOS[a], ...r].join('/'); }
export const sabe = (cargo: Cargo | null) => ({ ve: (...a: string[]) => a.some((x) => pode(cargo, x)), mexe: (...a: string[]) => a.some((x) => pode(cargo, x, 2)), faz: (x: string) => tem(cargo, x), dono: !cargo });
