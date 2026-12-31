import { AREAS, EXTRAS, MODELOS, pode, tem } from '../compartilhado/cargos.mjs';
import { emailDeConta, embaralhar } from './contas.mjs';
import { Aviso, texto } from './erro.mjs';

const ler = (c) => ({ id: c.id, nome: c.nome, cor: c.cor, ...JSON.parse(c.pode) });
const limpo = (d) => {
  if (!/^#[0-9a-f]{6}$/i.test(d.cor ?? '')) throw new Aviso('Escolha uma cor para o cargo.');
  const areas = Object.fromEntries(AREAS.map(([k]) => [k, [0, 1, 2].includes(d.areas?.[k]) ? d.areas[k] : 0])); const extras = EXTRAS.map(([k]) => k).filter((k) => d.extras?.includes?.(k));
  if (!Object.values(areas).some(Boolean)) throw new Aviso('Dê pelo menos uma área para este cargo.'); return { nome: texto(d.nome, 40, 'Nome do cargo', true), cor: d.cor, pode: JSON.stringify({ areas, extras }) };
};

export function criarCargos(banco) {
  const um = (id) => { const c = banco.um('SELECT * FROM cargos WHERE id = ?', id); if (!c) throw new Aviso('Esse cargo não existe mais.', 404); return ler(c); };
  /** Quatro cargos prontos, uma vez só: quem apagar não vê voltar. */
  // A folha de entrega sempre levou telefone e valor. Virou uma escolha do dono: quem já imprimia continua, até ele tirar.
  if (!banco.ler('cargos-folha')) { for (const c of banco.todos('SELECT id, pode FROM cargos')) { const p = JSON.parse(c.pode); if (p.areas.envio && !p.extras.includes('folha')) banco.faz('UPDATE cargos SET pode = ? WHERE id = ?', JSON.stringify({ ...p, extras: [...p.extras, 'folha'] }), c.id); } banco.guardar('cargos-folha', true); }
  const semear = () => { if (banco.ler('cargos-prontos')) return; for (const m of MODELOS) banco.faz('INSERT INTO cargos (nome, cor, pode, criado_em) VALUES (?,?,?,?)', m.nome, m.cor, JSON.stringify({ areas: m.areas, extras: m.extras }), Date.now()); banco.guardar('cargos-prontos', true); };
  const gente = () => banco.todos('SELECT id, nome, email, cargo_id AS cargo, ativa, (SELECT MAX(quando) FROM pedido_passos WHERE por = contas.nome) AS mexeu FROM contas ORDER BY cargo_id IS NOT NULL, nome').map((x) => ({ ...x, ativa: Boolean(x.ativa) }));
  const daEquipe = (id) => { const c = banco.um('SELECT * FROM contas WHERE id = ?', id); if (!c) throw new Aviso('Essa pessoa não está mais na equipe.', 404); if (c.cargo_id === null) throw new Aviso('A conta do dono não muda por aqui.', 409); return c; };
  const emailLivre = (e, id = 0) => { const m = emailDeConta(e); if (banco.um('SELECT 1 FROM contas WHERE email = ? AND id <> ?', m, id)) throw new Aviso('Já tem alguém com esse e-mail.', 409); return m; };
  return {
    um, listar() { semear(); return { cargos: banco.todos('SELECT * FROM cargos ORDER BY id').map(ler), pessoas: gente() }; },
    salvar(id, d) { const c = limpo(d); if (id) { um(id); banco.faz('UPDATE cargos SET nome = ?, cor = ?, pode = ? WHERE id = ?', c.nome, c.cor, c.pode, id); return um(id); } return um(Number(banco.faz('INSERT INTO cargos (nome, cor, pode, criado_em) VALUES (?,?,?,?)', c.nome, c.cor, c.pode, Date.now()).lastInsertRowid)); },
    apagar(id) { um(id); if (banco.um('SELECT 1 FROM contas WHERE cargo_id = ?', id)) throw new Aviso('Tem gente com este cargo. Mude o cargo dela antes de apagar.', 409); banco.faz('DELETE FROM cargos WHERE id = ?', id); },
    async chamar(d) { const nome = texto(d.nome, 80, 'Nome', true); const email = emailLivre(d.email); um(d.cargo); const senha = await embaralhar(d.senha); banco.faz('INSERT INTO contas (nome, email, senha, criada_em, cargo_id) VALUES (?,?,?,?,?)', nome, emailLivre(email), senha, Date.now(), d.cargo); },
    async mudar(id, d) {
      const c = daEquipe(id); const nome = texto(d.nome ?? c.nome, 80, 'Nome', true); const email = emailLivre(d.email ?? c.email, id); const cargo = um(d.cargo ?? c.cargo_id).id; const ativa = d.ativa === undefined ? c.ativa : d.ativa ? 1 : 0; const senha = d.senha ? await embaralhar(d.senha) : c.senha;
      banco.junto(() => { banco.faz('UPDATE contas SET nome = ?, email = ?, cargo_id = ?, ativa = ?, senha = ? WHERE id = ?', nome, email, cargo, ativa, senha, id); if (!ativa || d.senha) banco.faz('DELETE FROM sessoes WHERE conta_id = ?', id); });
    },
    tirar(id) { daEquipe(id); banco.faz('DELETE FROM contas WHERE id = ?', id); },
  };
}

// ---- que permissão cada endereço do painel pede. O que não está aqui é só do dono.
const N = '[^/]+';
/** método, endereço, áreas que servem (basta uma) com o nível, e o extra que também precisa. */
const REGRAS = [
  ['GET', 'tudo'], ['POST', 'senha'], ['GET', 'procurar'], ['GET', `(estrelas|ranking(/logo/${N})?)`],
  // Calendário, mural e conversas são de todo mundo que entra no painel. O que cada um pode mexer ali dentro quem confere é a equipe.mjs.
  ['GET', `agenda(/${N})?`], ['POST', 'agenda(/conflitos)?'], ['PUT', `agenda/${N}`], ['POST', `agenda/${N}/(responder|cancelar)`], ['GET|POST', 'mural'], ['POST', `mural/${N}/(ler|fixar|tirar)`], ['GET', 'conversas'], ['GET|POST', `conversas/${N}`], ['POST', `conversas/${N}/vi`], ['DELETE', `conversas/${N}/${N}`],
  ['GET', 'pedidos', ['pedidos', 'preparo', 'envio']], ['GET', `pedidos/${N}`, ['pedidos', 'preparo', 'envio', 'trocas', 'clientes', 'dinheiro']],
  ['GET', 'planilha/pedidos', ['pedidos'], 1, 'planilha'], ['GET', 'planilha/clientes', ['clientes'], 1, 'planilha'],
  ['POST', 'vendas', null, 0, 'vender'],
  ['PUT', `pedidos/${N}/nota`, ['pedidos', 'preparo', 'envio']], ['PUT', `pedidos/${N}/endereco`, ['pedidos'], 2], ['POST', `pedidos/${N}/faltou`, ['pedidos', 'preparo'], 2], ['PUT', `pedidos/${N}/frete`, null, 0, 'lucro'],
  ['POST', `pedidos/${N}/avisado`, ['pedidos', 'preparo', 'envio', 'trocas']], ['PUT', `pedidos/${N}/prazo`, ['pedidos', 'envio'], 2],
  ['POST', 'preparo', ['preparo'], 2], ['POST', `pedidos/${N}/(separado|embalado|desfazer)`, ['preparo'], 2],
  ['POST', `pedidos/${N}/(pago|nao-pago)`, null, 0, 'receber'], ['POST', `pedidos/${N}/(cancelado|reaberto)`, null, 0, 'cancelar'], ['POST', `pedidos/${N}/devolver`, null, 0, 'devolver'],
  ['POST', `pedidos/${N}/(enviado|entregue|voltar|simular|rastro|problema)`, ['envio', 'trocas'], 2], ['POST', 'envios/postar', ['envio'], 2], ['POST', 'envios/imprimir', ['envio']], ['GET', 'etiquetas/papel', ['envio']],
  ['GET', `pedidos/${N}/(etiqueta|previa)`, ['envio']], ['POST|DELETE', `pedidos/${N}/etiqueta`, ['envio'], 2], ['GET', `pedidos/${N}/rastro`, ['envio', 'pedidos']], ['DELETE', `pedidos/${N}/rastro/${N}`, ['envio'], 2],
  ['GET', `pedidos/${N}/zap`, ['pedidos', 'preparo', 'envio']], ['POST', `demonstracao/${N}`, ['pedidos'], 2],
  ['GET', 'conversar', null, 0, 'contato'],
  ['GET', 'trocas', ['trocas']], ['GET', `trocas/${N}(/opcoes)?`, ['trocas']], ['POST', `pedidos/${N}/trocas`, ['trocas'], 2], ['POST', `trocas/${N}/(aprovar|recusar|codigo|chegou|terminar|mudar|simular)`, ['trocas'], 2], ['POST', `trocas/${N}/nota`, ['notas'], 2],
  ['GET', 'clientes', ['clientes']], ['GET', `clientes/${N}`, ['clientes']], ['GET', 'recados', ['clientes'], 2, 'contato'], ['POST', 'recados', ['clientes'], 2, 'contato'], ['PUT', `clientes/${N}/nota`, ['clientes'], 2], ['POST', `clientes/${N}/falei`, ['clientes', 'sacolas', 'avaliacoes', 'clube'], 1, 'contato'], ['POST', `clientes/${N}/credito`, ['clientes'], 1, 'devolver'], ['DELETE', `clientes/${N}`, ['clientes'], 2, 'apagar'],
  ['PUT', `avaliacoes/${N}`, ['avaliacoes'], 2], ['GET', 'avaliacoes/calados', ['avaliacoes'], 1, 'contato'], ['POST', 'avaliacoes/pedir', ['avaliacoes'], 2, 'contato'], ['POST', 'sacolas/oferecer', ['sacolas'], 2, 'contato'], ['GET', 'clube/convidar', ['clube'], 1, 'contato'], ['POST', 'clube/convidar', ['clube'], 2, 'contato'], ['PUT', 'ajustes/avaliar', ['avaliacoes'], 2], ['PUT', 'ajustes/lembrar', ['sacolas'], 2], ['PUT', 'ajustes/clube', ['clube'], 2], ['POST', 'clube/simular', ['clube']], ['POST', `clube/${N}/(cancelar|demonstracao)`, ['clube'], 2], ['POST', `clube/cobrancas/${N}/devolver`, ['clube'], 2, 'devolver'],
  ['POST|PUT', `produtos(/${N})?`, ['produtos'], 2], ['DELETE', `produtos/${N}`, ['produtos'], 2, 'apagar'], ['POST|PUT|DELETE', `colecoes(/${N})?`, ['produtos'], 2], ['POST|DELETE', 'exemplos', ['produtos'], 2], ['GET|POST', 'recorte(/baixar)?', ['produtos'], 2],
  ['POST', 'fotos', ['produtos', 'pagina', 'promocoes'], 2], ['POST', 'estoque', ['estoque'], 2],
  ['POST|PUT|DELETE', `(juntos|campanhas|cupons)(/${N})?`, ['promocoes'], 2], ['GET', 'juntos/ideias', ['promocoes']],
  ['PUT', 'ajustes/meta', ['dinheiro'], 2], ['GET', 'analises', ['dinheiro']], ['GET', 'devolucoes', ['dinheiro']], ['POST', `devolucoes/${N}/(de-novo|por-fora)`, ['dinheiro'], 1, 'devolver'],
  ['POST', `notas/${N}/carta`, ['notas'], 2], ['GET', `notas/(${N}\\.(pdf|xml|carta)|mes/.*)`, ['notas'], 1, 'contato'], ['GET', `notas(/.*)?`, ['notas']], ['POST', 'notas/(arrumar|emitir)', ['notas'], 2], ['GET', 'ncm', ['notas', 'produtos']], ['DELETE', `notas/${N}`, ['notas'], 2],
  ['PUT', 'ajustes/(aparencia|pagina)', ['pagina'], 2],
  ['GET', '(versao|conexoes|conexoes/parcelas|frete)', ['configuracoes']], ['PUT', 'ajustes/(geral|contato|horarios|entregas|gratis|frete|regras|avisos|politicas|trocas|fiscal)', ['configuracoes'], 2], ['POST', '(frete/(provar|simular)|avisos/[^/]+/(previa|teste)|tarefas/[^/]+/de-novo)', ['configuracoes'], 2],
].map(([m, u, areas = null, nivel = 1, extra = null]) => ({ m: new RegExp(`^(${m})$`), u: new RegExp(`^/${u}/?$`), areas, nivel, extra }));
export function podeIr(cargo, metodo, caminho) {
  if (!cargo) return true; const r = REGRAS.find((x) => x.m.test(metodo) && x.u.test(caminho)); if (!r) return false;
  return (!r.areas || r.areas.some((a) => pode(cargo, a, r.nivel))) && (!r.extra || tem(cargo, r.extra));
}

// ---- o que some da resposta para quem não pode ver
const SEM_VALOR = { subtotal: 0, desconto: 0, frete: 0, total: 0, devolvido: 0, credito: 0, junto: 0, juntos: [], campanha: null, freteCheio: null, freteRegra: '', cupom: '', clube: null, devolucoes: [], emTroca: 0 };
export function podarPedido(cargo, p) {
  if (!cargo || !p) return p; const x = { ...p };
  if (!tem(cargo, 'lucro')) Object.assign(x, { lucro: null, freteCusto: null });
  if (!tem(cargo, 'valores')) Object.assign(x, SEM_VALOR, { itens: x.itens.map((i) => ({ ...i, preco: 0 })), envios: x.envios?.map((e) => ({ ...e, preco: 0 })), servico: x.servico && { ...x.servico, preco: 0 } }); if (x.trocas) x.trocas = x.trocas.map((t) => podarTroca(cargo, t));
  if (!tem(cargo, 'contato')) Object.assign(x, { telefone: '', email: '', documento: '', codigo: '', pix: null }); return x;
}
export function podarTroca(cargo, t) {
  if (!cargo || !t) return t; const x = { ...t };
  if (!tem(cargo, 'valores')) Object.assign(x, { valor: 0, frete: 0, bonus: 0, devolvido: 0, credito: null, preco: 0, itens: x.itens.map((i) => ({ ...i, preco: 0 })) });
  if (!tem(cargo, 'contato')) Object.assign(x, { telefone: '', codigoPedido: '', devolverPara: '', novo: x.novo && { numero: x.novo.numero, codigo: '' } });
  if (x.credito && !tem(cargo, 'devolver')) x.credito = { ...x.credito, codigo: '' }; return x; // o código do crédito é dinheiro: quem tem, gasta
}
/** Quanto cada promoção vendeu é o faturamento da loja: só para quem vê valores. */
export const podarPromo = (cargo, x) => (tem(cargo, 'valores') || !x ? x : { ...x, ...('vendeu' in x ? { vendeu: 0 } : {}), ...('dado' in x ? { dado: 0 } : {}), ...('deu' in x ? { deu: 0 } : {}), ...('dias' in x && Array.isArray(x.dias) ? { dias: [] } : {}), ...('ritmo' in x ? { ritmo: null } : {}) });
const SEM_CLUBE = { socios: 0, porMes: 0, entrou: 0, deu: 0, compraram: 0, mudou: null };
/** O que a folha de entrega pode mostrar. O motoboy precisa do telefone e do valor a cobrar; quem decide se este cargo imprime isso é o dono. */
export const naFolha = (cargo) => ({ contato: tem(cargo, 'contato') || tem(cargo, 'folha'), valores: tem(cargo, 'valores') || tem(cargo, 'folha') });
export const podarLoja = (cargo, l) => (tem(cargo, 'lucro') ? l : { ...l, custos: { embalagem: 0, imposto: 0, taxas: { pix: null, cartao: null, entrega: null } } });
export const podarProduto = (cargo, p) => (tem(cargo, 'lucro') ? p : { ...p, custo: null, semCusto: true });
export function podarTudo(cargo, d) {
  if (!cargo) return d; const x = { ...d }; const ve = (...a) => a.some((k) => pode(cargo, k)); const contato = tem(cargo, 'contato');
  x.pedidos = ve('pedidos', 'preparo', 'envio') ? d.pedidos.map((p) => podarPedido(cargo, p)) : []; x.trocas = ve('trocas') ? d.trocas.map((t) => podarTroca(cargo, t)) : [];
  x.produtos = ve('produtos', 'estoque', 'promocoes', 'pagina') || tem(cargo, 'vender') ? d.produtos.map((p) => podarProduto(cargo, p)) : [];
  x.loja = podarLoja(cargo, d.loja);
  if (!ve('clube')) x.clube = { ...SEM_CLUBE, cobra: d.clube.cobra, pessoas: [] }; else { x.clube = { ...d.clube, ...(tem(cargo, 'valores') ? {} : { ...SEM_CLUBE, socios: d.clube.socios }) }; if (!contato) x.clube.pessoas = d.clube.pessoas.map((p) => ({ ...p, email: '', telefone: '' })); }
  x.sacolas = ve('sacolas') ? (contato ? d.sacolas : { ...d.sacolas, lista: d.sacolas.lista.map((s) => ({ ...s, email: '', telefone: '', codigo: '' })) }) : { recuperado: 0, voltaram: 0, lembradas: 0, lista: [], esperas: ve('estoque') ? d.sacolas.esperas : {} };
  x.avaliacoes = ve('avaliacoes') ? (contato ? d.avaliacoes : d.avaliacoes.map((a) => ({ ...a, telefone: '' }))) : [];
  x.dinheiro = { notas: ve('notas') ? d.dinheiro.notas : 0, devolucoes: ve('dinheiro') ? d.dinheiro.devolucoes : 0 };
  if (!ve('promocoes')) Object.assign(x, { cupons: [], juntos: [], campanhas: [] }); else for (const k of ['cupons', 'juntos', 'campanhas']) x[k] = d[k].map((c) => podarPromo(cargo, c)); if (!ve('clientes')) x.clientes = 0; if (!ve('clientes') || !contato) x.inscritos = []; if (!contato) x.falados = {}; return x;
}
