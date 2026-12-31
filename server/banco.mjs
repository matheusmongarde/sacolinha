import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { tipoDe } from '../compartilhado/tipos.mjs';

const TABELAS = `
CREATE TABLE IF NOT EXISTS config (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS contas (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, email TEXT NOT NULL UNIQUE, senha TEXT NOT NULL, criada_em INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS cargos (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, cor TEXT NOT NULL, pode TEXT NOT NULL, criado_em INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessoes (hash TEXT PRIMARY KEY, conta_id INTEGER NOT NULL REFERENCES contas(id) ON DELETE CASCADE, expira INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS produtos (
  id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, nome TEXT NOT NULL, descricao TEXT NOT NULL DEFAULT '', categoria TEXT NOT NULL DEFAULT '',
  preco INTEGER NOT NULL, preco_de INTEGER, opcoes TEXT NOT NULL DEFAULT '[]', vitrine INTEGER NOT NULL DEFAULT 0, ativo INTEGER NOT NULL DEFAULT 1,
  exemplo INTEGER NOT NULL DEFAULT 0, criado_em INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS fotos (
  id INTEGER PRIMARY KEY, produto_id INTEGER NOT NULL REFERENCES produtos(id) ON DELETE CASCADE, arquivo TEXT NOT NULL,
  recortada INTEGER NOT NULL DEFAULT 0, fundo TEXT, valor TEXT, ordem INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS variantes (
  id INTEGER PRIMARY KEY, produto_id INTEGER NOT NULL REFERENCES produtos(id) ON DELETE CASCADE, valores TEXT NOT NULL,
  estoque INTEGER CHECK (estoque IS NULL OR estoque >= 0), preco INTEGER, ordem INTEGER NOT NULL, UNIQUE (produto_id, valores));
CREATE TABLE IF NOT EXISTS pedidos (
  id INTEGER PRIMARY KEY, codigo TEXT NOT NULL UNIQUE, repeticao TEXT NOT NULL UNIQUE, nome TEXT NOT NULL, telefone TEXT NOT NULL,
  entrega TEXT NOT NULL, endereco TEXT, observacao TEXT NOT NULL DEFAULT '', subtotal INTEGER NOT NULL, frete INTEGER NOT NULL, total INTEGER NOT NULL,
  pagamento TEXT NOT NULL, pix TEXT, pago_em INTEGER, etapa TEXT NOT NULL DEFAULT 'novo', rastreio TEXT NOT NULL DEFAULT '', criado_em INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS pedido_itens (
  id INTEGER PRIMARY KEY, pedido_id INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE, produto_id INTEGER, variante_id INTEGER,
  nome TEXT NOT NULL, opcao TEXT NOT NULL DEFAULT '', foto TEXT, fundo TEXT, preco INTEGER NOT NULL, quantidade INTEGER NOT NULL, tirou_estoque INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS pedido_passos (id INTEGER PRIMARY KEY, pedido_id INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE, passo TEXT NOT NULL, quando INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS colecoes (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, slug TEXT NOT NULL UNIQUE, descricao TEXT NOT NULL DEFAULT '', foto TEXT, ordem INTEGER NOT NULL DEFAULT 0, exemplo INTEGER NOT NULL DEFAULT 0, criado_em INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS colecao_produtos (colecao_id INTEGER NOT NULL REFERENCES colecoes(id) ON DELETE CASCADE, produto_id INTEGER NOT NULL REFERENCES produtos(id) ON DELETE CASCADE, ordem INTEGER NOT NULL, PRIMARY KEY (colecao_id, produto_id));
CREATE TABLE IF NOT EXISTS cupons (id INTEGER PRIMARY KEY, codigo TEXT NOT NULL UNIQUE, tipo TEXT NOT NULL, valor INTEGER NOT NULL DEFAULT 0, minimo INTEGER NOT NULL DEFAULT 0, limite INTEGER, comeca INTEGER, acaba INTEGER, ativo INTEGER NOT NULL DEFAULT 1, criado_em INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS juntos (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, produtos TEXT NOT NULL, tipo TEXT NOT NULL, valor INTEGER NOT NULL, ativo INTEGER NOT NULL DEFAULT 1, criado_em INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS campanhas (
  id INTEGER PRIMARY KEY, nome TEXT NOT NULL, frase TEXT NOT NULL DEFAULT '', comeca INTEGER NOT NULL, acaba INTEGER NOT NULL, desconto INTEGER NOT NULL DEFAULT 0, itens TEXT NOT NULL DEFAULT '[]', cores TEXT, conta INTEGER NOT NULL DEFAULT 1,
  clube INTEGER NOT NULL DEFAULT 0, cupom INTEGER NOT NULL DEFAULT 0, frete INTEGER NOT NULL DEFAULT 0, frete_minimo INTEGER NOT NULL DEFAULT 0, ativa INTEGER NOT NULL DEFAULT 1, criada_em INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS inscritos (email TEXT PRIMARY KEY, quando INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS visitas (dia TEXT PRIMARY KEY, quantas INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS notas (telefone TEXT PRIMARY KEY, nota TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS conversas (id INTEGER PRIMARY KEY, telefone TEXT NOT NULL, por TEXT NOT NULL, motivo TEXT NOT NULL, quando INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS i_conversas ON conversas(telefone, quando);
CREATE TABLE IF NOT EXISTS recados (id INTEGER PRIMARY KEY, filtro TEXT NOT NULL, assunto TEXT NOT NULL, texto TEXT NOT NULL, cupom TEXT NOT NULL DEFAULT '', por TEXT NOT NULL, quando INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS movimentos (id INTEGER PRIMARY KEY, variante_id INTEGER NOT NULL, quantidade INTEGER NOT NULL, motivo TEXT NOT NULL, quando INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS conexoes (id TEXT PRIMARY KEY, ligada INTEGER NOT NULL DEFAULT 0, segredos TEXT NOT NULL, estado TEXT NOT NULL DEFAULT 'nova', recado TEXT NOT NULL DEFAULT '', testada_em INTEGER, mudou_em INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS tarefas (
  id INTEGER PRIMARY KEY, tipo TEXT NOT NULL, dados TEXT NOT NULL, unica TEXT UNIQUE, estado TEXT NOT NULL DEFAULT 'espera', vezes INTEGER NOT NULL DEFAULT 0,
  quando INTEGER NOT NULL, erro TEXT NOT NULL DEFAULT '', criada_em INTEGER NOT NULL, terminou INTEGER);
CREATE TABLE IF NOT EXISTS pagamentos (
  id INTEGER PRIMARY KEY, pedido_id INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE, conexao TEXT NOT NULL, meio TEXT NOT NULL, valor INTEGER NOT NULL, estado TEXT NOT NULL DEFAULT 'abrindo',
  externo TEXT, intencao TEXT, referencia TEXT NOT NULL, chave TEXT NOT NULL UNIQUE, dados TEXT NOT NULL DEFAULT '{}', recado TEXT NOT NULL DEFAULT '', devolvido INTEGER NOT NULL DEFAULT 0, teste INTEGER NOT NULL DEFAULT 0,
  vence_em INTEGER, criado_em INTEGER NOT NULL, conferido_em INTEGER);
CREATE TABLE IF NOT EXISTS devolucoes (
  id INTEGER PRIMARY KEY, pagamento_id INTEGER NOT NULL REFERENCES pagamentos(id) ON DELETE CASCADE, valor INTEGER NOT NULL, estado TEXT NOT NULL DEFAULT 'pedida', motivo TEXT NOT NULL DEFAULT '',
  chave TEXT NOT NULL UNIQUE, erro TEXT NOT NULL DEFAULT '', criada_em INTEGER NOT NULL, terminou INTEGER);
CREATE TABLE IF NOT EXISTS compradores (email TEXT PRIMARY KEY, nome TEXT NOT NULL DEFAULT '', telefone TEXT NOT NULL DEFAULT '', documento TEXT NOT NULL DEFAULT '', criado_em INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS enderecos (id INTEGER PRIMARY KEY, email TEXT NOT NULL, dados TEXT NOT NULL, usado_em INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS codigos (email TEXT PRIMARY KEY, sal TEXT NOT NULL, hash TEXT NOT NULL, vezes INTEGER NOT NULL DEFAULT 0, expira INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessoes_compra (hash TEXT PRIMARY KEY, email TEXT NOT NULL, expira INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS envios (
  id INTEGER PRIMARY KEY, pedido_id INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE, conexao TEXT NOT NULL, servico TEXT NOT NULL DEFAULT '', nome TEXT NOT NULL DEFAULT '', externo TEXT, preco INTEGER NOT NULL DEFAULT 0,
  estado TEXT NOT NULL, rastreio TEXT NOT NULL DEFAULT '', acompanha INTEGER NOT NULL DEFAULT 0, fase TEXT NOT NULL DEFAULT '', erro TEXT NOT NULL DEFAULT '', criado_em INTEGER NOT NULL, conferido_em INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS rastros (
  id INTEGER PRIMARY KEY, pedido_id INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE, quando INTEGER NOT NULL, texto TEXT NOT NULL, cidade TEXT NOT NULL DEFAULT '', uf TEXT NOT NULL DEFAULT '', mao INTEGER NOT NULL DEFAULT 0, UNIQUE (pedido_id, quando, texto));
CREATE TABLE IF NOT EXISTS vales (id INTEGER PRIMARY KEY, codigo TEXT NOT NULL UNIQUE, email TEXT NOT NULL DEFAULT '', valor INTEGER NOT NULL, motivo TEXT NOT NULL DEFAULT '', teste INTEGER NOT NULL DEFAULT 0, criado_em INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS vale_usos (id INTEGER PRIMARY KEY, vale_id INTEGER NOT NULL REFERENCES vales(id) ON DELETE CASCADE, pedido_id INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE, valor INTEGER NOT NULL, vale INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS trocas (
  id INTEGER PRIMARY KEY, pedido_id INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE, estado TEXT NOT NULL DEFAULT 'pedida', motivo TEXT NOT NULL, texto TEXT NOT NULL DEFAULT '', fotos TEXT NOT NULL DEFAULT '[]',
  quer TEXT NOT NULL, valor INTEGER NOT NULL, frete INTEGER NOT NULL DEFAULT 0, bonus INTEGER NOT NULL DEFAULT 0, devolver_para TEXT NOT NULL DEFAULT '', como TEXT NOT NULL DEFAULT '', recado TEXT NOT NULL DEFAULT '', codigo TEXT NOT NULL DEFAULT '', resposta TEXT NOT NULL DEFAULT '',
  conexao TEXT NOT NULL DEFAULT '', servico TEXT NOT NULL DEFAULT '', externo TEXT, etiqueta TEXT NOT NULL DEFAULT '', preco INTEGER NOT NULL DEFAULT 0, erro TEXT NOT NULL DEFAULT '', conferido_em INTEGER NOT NULL DEFAULT 0,
  devolvido INTEGER NOT NULL DEFAULT 0, vale_id INTEGER, novo_id INTEGER, criada_em INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS troca_itens (
  id INTEGER PRIMARY KEY, troca_id INTEGER NOT NULL REFERENCES trocas(id) ON DELETE CASCADE, item_id INTEGER NOT NULL REFERENCES pedido_itens(id) ON DELETE CASCADE, quantidade INTEGER NOT NULL,
  variante_id INTEGER, opcao TEXT NOT NULL DEFAULT '', reservou INTEGER NOT NULL DEFAULT 0, voltou INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS troca_passos (id INTEGER PRIMARY KEY, troca_id INTEGER NOT NULL REFERENCES trocas(id) ON DELETE CASCADE, passo TEXT NOT NULL, quando INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS notas_fiscais (
  id INTEGER PRIMARY KEY, pedido_id INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE, troca_id INTEGER, tipo TEXT NOT NULL, conexao TEXT NOT NULL DEFAULT '', ref TEXT NOT NULL UNIQUE, estado TEXT NOT NULL, dados TEXT NOT NULL DEFAULT '{}',
  chave TEXT NOT NULL DEFAULT '', numero TEXT NOT NULL DEFAULT '', serie TEXT NOT NULL DEFAULT '', xml TEXT NOT NULL DEFAULT '', recado TEXT NOT NULL DEFAULT '', teste INTEGER NOT NULL DEFAULT 0, criada_em INTEGER NOT NULL, autorizada_em INTEGER);
CREATE TABLE IF NOT EXISTS assinaturas (
  id INTEGER PRIMARY KEY, codigo TEXT NOT NULL UNIQUE, email TEXT NOT NULL, nome TEXT NOT NULL DEFAULT '', conexao TEXT NOT NULL, externo TEXT, sessao TEXT, cliente TEXT, estado TEXT NOT NULL, preco INTEGER NOT NULL, chave TEXT NOT NULL UNIQUE, sobra INTEGER NOT NULL DEFAULT 0,
  valido_ate INTEGER NOT NULL DEFAULT 0, proxima INTEGER, volta_em INTEGER, comecou_em INTEGER, terminou_em INTEGER, recado TEXT NOT NULL DEFAULT '', dados TEXT NOT NULL DEFAULT '{}', teste INTEGER NOT NULL DEFAULT 0, criado_em INTEGER NOT NULL, conferido_em INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS assinatura_cobrancas (
  id INTEGER PRIMARY KEY, assinatura_id INTEGER NOT NULL REFERENCES assinaturas(id) ON DELETE CASCADE, externo TEXT NOT NULL, valor INTEGER NOT NULL, estado TEXT NOT NULL, em INTEGER NOT NULL, ate INTEGER NOT NULL DEFAULT 0, pagamento TEXT NOT NULL DEFAULT '', recado TEXT NOT NULL DEFAULT '', UNIQUE (assinatura_id, externo));
CREATE TABLE IF NOT EXISTS sacolas (
  id INTEGER PRIMARY KEY, codigo TEXT NOT NULL UNIQUE, email TEXT NOT NULL, itens TEXT NOT NULL, dela INTEGER NOT NULL DEFAULT 0, estado TEXT NOT NULL DEFAULT 'aberta', criada INTEGER NOT NULL, mexida INTEGER NOT NULL,
  lembrada INTEGER, lembrada2 INTEGER, voltou INTEGER, pedido_id INTEGER);
CREATE UNIQUE INDEX IF NOT EXISTS u_sacolas ON sacolas(email) WHERE estado = 'aberta';
CREATE INDEX IF NOT EXISTS i_sacolas ON sacolas(estado, mexida);
CREATE TABLE IF NOT EXISTS silencio (email TEXT PRIMARY KEY, quando INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS esperas (id INTEGER PRIMARY KEY, email TEXT NOT NULL, variante_id INTEGER NOT NULL REFERENCES variantes(id) ON DELETE CASCADE, criada INTEGER NOT NULL, avisada INTEGER, UNIQUE (email, variante_id));
CREATE INDEX IF NOT EXISTS i_esperas ON esperas(variante_id, avisada);
CREATE TABLE IF NOT EXISTS avaliacoes (
  id INTEGER PRIMARY KEY, pedido_id INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE, produto_id INTEGER NOT NULL REFERENCES produtos(id) ON DELETE CASCADE, nota INTEGER NOT NULL, texto TEXT NOT NULL DEFAULT '', fotos TEXT NOT NULL DEFAULT '[]',
  nome TEXT NOT NULL, opcao TEXT NOT NULL DEFAULT '', estado TEXT NOT NULL DEFAULT 'nova', resposta TEXT NOT NULL DEFAULT '', premio INTEGER NOT NULL DEFAULT 0, criada INTEGER NOT NULL, UNIQUE (pedido_id, produto_id));
CREATE INDEX IF NOT EXISTS i_avaliacoes ON avaliacoes(produto_id, estado);
CREATE INDEX IF NOT EXISTS i_assinaturas ON assinaturas(email);
CREATE INDEX IF NOT EXISTS i_vales ON vales(email);
CREATE INDEX IF NOT EXISTS i_vale_usos ON vale_usos(vale_id);
CREATE INDEX IF NOT EXISTS i_vale_pedido ON vale_usos(pedido_id);
CREATE INDEX IF NOT EXISTS i_trocas ON trocas(pedido_id);
CREATE INDEX IF NOT EXISTS i_troca_itens ON troca_itens(troca_id);
CREATE INDEX IF NOT EXISTS i_troca_passos ON troca_passos(troca_id);
CREATE TABLE IF NOT EXISTS notas_puladas (id INTEGER PRIMARY KEY, serie TEXT NOT NULL, numero TEXT NOT NULL, teste INTEGER NOT NULL DEFAULT 0, xml TEXT NOT NULL, quando INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS i_fiscais ON notas_fiscais(pedido_id);
CREATE TABLE IF NOT EXISTS zap_pedidos (pedido_id INTEGER PRIMARY KEY REFERENCES pedidos(id) ON DELETE CASCADE, contato TEXT NOT NULL, la TEXT NOT NULL, etapa TEXT NOT NULL, quando INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS zap_ordens (n INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, tipo TEXT NOT NULL, pedido_id INTEGER, resposta TEXT NOT NULL, quando INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS i_zap_ordens ON zap_ordens(pedido_id) WHERE pedido_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS zap_produtos (produto_id INTEGER PRIMARY KEY, foto TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS zap_sacolas (sacola_id INTEGER PRIMARY KEY, foto TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS pombo_contatos (email TEXT PRIMARY KEY, la TEXT NOT NULL, quando INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS equipe_eventos (id INTEGER PRIMARY KEY, tipo TEXT NOT NULL, titulo TEXT NOT NULL, texto TEXT NOT NULL DEFAULT '', lugar TEXT NOT NULL DEFAULT '', inicio TEXT NOT NULL, fim TEXT NOT NULL, inteiro INTEGER NOT NULL DEFAULT 0, de TEXT NOT NULL, por TEXT NOT NULL, serie TEXT NOT NULL DEFAULT '', criado_em INTEGER NOT NULL, mexido_em INTEGER NOT NULL, mexeu TEXT NOT NULL, cancelado_em INTEGER, motivo TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS i_equipe_eventos ON equipe_eventos(inicio);
CREATE TABLE IF NOT EXISTS equipe_convites (evento_id INTEGER NOT NULL REFERENCES equipe_eventos(id) ON DELETE CASCADE, quem TEXT NOT NULL, resposta TEXT NOT NULL, PRIMARY KEY (evento_id, quem));
CREATE INDEX IF NOT EXISTS i_equipe_convites ON equipe_convites(quem);
CREATE TABLE IF NOT EXISTS equipe_mural (id INTEGER PRIMARY KEY, titulo TEXT NOT NULL, texto TEXT NOT NULL DEFAULT '', fixado INTEGER NOT NULL DEFAULT 0, ciencia INTEGER NOT NULL DEFAULT 0, para TEXT NOT NULL DEFAULT '', de TEXT NOT NULL, por TEXT NOT NULL, criado_em INTEGER NOT NULL, vale_ate TEXT, tirado_em INTEGER);
CREATE TABLE IF NOT EXISTS equipe_mural_lidos (aviso_id INTEGER NOT NULL REFERENCES equipe_mural(id) ON DELETE CASCADE, quem TEXT NOT NULL, quando INTEGER NOT NULL, ciente INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (aviso_id, quem));
CREATE TABLE IF NOT EXISTS equipe_mensagens (id INTEGER PRIMARY KEY AUTOINCREMENT, sala TEXT NOT NULL, de TEXT NOT NULL, por TEXT NOT NULL, texto TEXT NOT NULL, quando INTEGER NOT NULL, apagada_em INTEGER);
CREATE INDEX IF NOT EXISTS i_equipe_mensagens ON equipe_mensagens(sala, id);
CREATE TABLE IF NOT EXISTS equipe_vistas (sala TEXT NOT NULL, quem TEXT NOT NULL, ate INTEGER NOT NULL, PRIMARY KEY (sala, quem));
CREATE INDEX IF NOT EXISTS i_envios ON envios(pedido_id);
CREATE INDEX IF NOT EXISTS i_enderecos ON enderecos(email);
CREATE INDEX IF NOT EXISTS i_pagamentos ON pagamentos(pedido_id);
CREATE INDEX IF NOT EXISTS i_pagamentos_estado ON pagamentos(estado, conferido_em);
CREATE INDEX IF NOT EXISTS i_devolucoes ON devolucoes(pagamento_id);
CREATE INDEX IF NOT EXISTS i_tarefas ON tarefas(estado, quando);
CREATE INDEX IF NOT EXISTS i_fotos ON fotos(produto_id);
CREATE INDEX IF NOT EXISTS i_variantes ON variantes(produto_id);
CREATE INDEX IF NOT EXISTS i_itens ON pedido_itens(pedido_id);
CREATE INDEX IF NOT EXISTS i_passos ON pedido_passos(pedido_id);
CREATE INDEX IF NOT EXISTS i_pedidos ON pedidos(criado_em);
`;

/** Colunas que nasceram depois: loja antiga ganha sem perder nada. */
const NOVAS = {
  cupons: { quem: "TEXT NOT NULL DEFAULT 'todos'", uma: 'INTEGER NOT NULL DEFAULT 0' },
  esperas: { codigo: 'TEXT', dela: 'INTEGER NOT NULL DEFAULT 0' },
  vales: { pedido_id: 'INTEGER', porque: "TEXT NOT NULL DEFAULT ''" },
  conversas: { como: "TEXT NOT NULL DEFAULT 'zap'" },
  contas: { cargo_id: 'INTEGER', ativa: 'INTEGER NOT NULL DEFAULT 1', cracha: 'TEXT' },
  cargos: { cracha: 'TEXT' },
  pedido_passos: { por: "TEXT NOT NULL DEFAULT ''" },
  produtos: { sub: "TEXT NOT NULL DEFAULT ''", ficha: "TEXT NOT NULL DEFAULT '{}'", custo: 'INTEGER', marca: "TEXT NOT NULL DEFAULT ''", situacao: 'TEXT', pontos: "TEXT NOT NULL DEFAULT '[]'", medidas: "TEXT NOT NULL DEFAULT '[]'", peso: 'INTEGER', caixa: 'TEXT', ncm: "TEXT NOT NULL DEFAULT ''", origem: 'INTEGER NOT NULL DEFAULT 0', clube: 'INTEGER', clube_ate: 'INTEGER', preparo: 'INTEGER', guia: 'TEXT', cuidados: "TEXT NOT NULL DEFAULT ''" },
  zap_pedidos: { foto: "TEXT NOT NULL DEFAULT ''" },
  variantes: { sku: "TEXT NOT NULL DEFAULT ''" },
  pedidos: { visto_em: 'INTEGER', separado_em: 'INTEGER', embalado_em: 'INTEGER', espera: 'TEXT', desconto: 'INTEGER NOT NULL DEFAULT 0', cupom: "TEXT NOT NULL DEFAULT ''", nota: "TEXT NOT NULL DEFAULT ''", email: "TEXT NOT NULL DEFAULT ''", documento: "TEXT NOT NULL DEFAULT ''", desconto_pix: 'INTEGER NOT NULL DEFAULT 0', devolvido: 'INTEGER NOT NULL DEFAULT 0', teste: 'INTEGER NOT NULL DEFAULT 0', vence_em: 'INTEGER', frete_cheio: 'INTEGER', frete_regra: "TEXT NOT NULL DEFAULT ''", credito: 'INTEGER NOT NULL DEFAULT 0', devolvido_fora: 'INTEGER NOT NULL DEFAULT 0', troca_de: 'INTEGER', endereco_nota: 'TEXT', clube_id: 'INTEGER', clube_poupou: 'INTEGER NOT NULL DEFAULT 0', custos: 'TEXT', frete_custo: 'INTEGER', junto: 'INTEGER NOT NULL DEFAULT 0', juntos: 'TEXT', campanha_id: 'INTEGER', campanha_deu: 'INTEGER NOT NULL DEFAULT 0', prazo: 'TEXT', sai: 'TEXT', chega: 'TEXT' },
  pagamentos: { taxa: 'INTEGER' },
  notas_fiscais: { assinada: "TEXT NOT NULL DEFAULT ''", saiu: 'INTEGER NOT NULL DEFAULT 0', protocolo: "TEXT NOT NULL DEFAULT ''", livre: 'INTEGER NOT NULL DEFAULT 0', cancelamento: "TEXT NOT NULL DEFAULT ''", carta: "TEXT NOT NULL DEFAULT ''", carta_texto: "TEXT NOT NULL DEFAULT ''", cartas: 'INTEGER NOT NULL DEFAULT 0' },
  pedido_itens: { servico: 'INTEGER NOT NULL DEFAULT 0', faltou: 'INTEGER NOT NULL DEFAULT 0', custo: 'INTEGER', ncm: "TEXT NOT NULL DEFAULT ''", origem: 'INTEGER NOT NULL DEFAULT 0' },
};

export function lojaPadrao(tipo = 'outro', nome = '') {
  const t = tipoDe(tipo);
  return {
    nome, tipo: t.id, aberta: true, adulto: Boolean(t.adulto), visual: { ...t.visual }, recado: '',
    contato: { whatsapp: '', email: '', instagram: '', endereco: '', responsavel: '', documento: '' },
    pagamento: { quem: { pix: null, cartao: null }, entrega: false, entregaAte: 10 },
    entregas: [{ id: 'retirada', nome: 'Retirar na loja', preco: 0, prazo: '', endereco: false, gratisAcima: null }],
    gratis: [],
    frete: { origem: { cep: '', rua: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '' }, ie: '', dias: 1, caixa: { peso: 500, altura: 10, largura: 20, comprimento: 25 }, reserva: null, fora: [], corte: '', recesso: { de: '', ate: '' } },
    regras: { prefixo: '', minimo: 0, itens: 0, porDia: 0, descontoPix: 0, parcelas: 0, parcelaMin: 0, expira: 0, estoqueBaixo: 3, foraDoHorario: true, preparo: 'completo' },
    avisos: { site: '', dono: true, cliente: Object.fromEntries(['recebido', 'falta', 'pago', 'enviado', 'chegando', 'entregue', 'cancelado', 'devolvido', 'nota', 'trocaPedida', 'trocaAprovada', 'trocaRecusada', 'trocaFeita', 'clubeComecou', 'clubeFalhou', 'clubeVolta', 'clubeAcabou', 'clubeAntes', 'avaliar', 'sacola', 'sacola2', 'voltou'].map((k) => [k, { liga: true, recado: '' }])) },
    clube: { liga: false, nome: 'Clube', frase: '', preco: 1990, quem: null, desconto: 10, comCupom: true, frete: { liga: true, minimo: 0, teto: null, vale: 'barata' } },
    lembrar: { liga: true, horas: 2, segundo: true, cupom: '' },
    avaliar: { liga: true, dias: 3, sozinha: false, premio: 0, minimo: null },
    // Taxa e imposto em centésimos de por cento: 499 é 4,99%. Taxa null: a loja não sabe e diz que não sabe.
    meta: null,
    custos: { embalagem: 0, imposto: 0, taxas: { pix: null, cartao: null, entrega: null } },
    // Quem compra pede a troca sozinho. `sozinha`: a loja aprova na hora o que está no prazo e já manda a etiqueta de volta.
    trocas: { dias: 7, defeito: 90, bonus: 0, sozinha: false, cancelar: true },
    fiscal: { quando: 'pago', regime: 1, dentro: '5102', fora: '6102', csosn: '102', pis: '49', cofins: '49', natureza: 'Venda de mercadoria', recado: '', reforma: { situacao: '', classe: '', uf: '', municipio: '', cbs: '' } },
    horarios: [1, 2, 3, 4, 5, 6, 0].map((dia) => ({ dia, aberto: dia !== 0, abre: '09:00', fecha: dia === 6 ? '14:00' : '18:00' })),
    pagina: structuredClone(t.pagina),
    politicas: {
      trocas: '',
      // Vazio: a loja escreve sozinha, só com o que está ligado (compartilhado/privacidade.mjs).
      privacidade: '',
    },
  };
}

// O texto que vinha pronto antes de a troca existir mandava falar com a loja. Quem não mexeu nele fica só com os prazos de verdade.
const ANTES = 'Você pode desistir da compra em até 7 dias depois de receber o produto. Fale com a loja para combinar a devolução.';
const PRIVACIDADE_ANTES = ['Usamos seu nome, telefone e endereço só para entregar o pedido e falar com você sobre ele. Para apagar seus dados, fale com a loja.', 'Usamos seu nome, telefone, e-mail, CPF e endereço só para entregar o pedido e falar com você sobre ele. Quem paga, entrega e rastreia o pedido recebe só o que precisa para isso. Se você entrar na sua conta, guardamos seus endereços para a próxima compra. Para apagar tudo, use Apagar a conta ou fale com a loja.'];
export function abrirBanco(pasta) {
  let fundo = 0;
  fs.mkdirSync(path.join(pasta, 'fotos'), { recursive: true }); try { fs.chmodSync(pasta, 0o700); } catch { /* pasta de outro dono, ou Windows */ } // aqui tem nome, CPF e endereço de cliente: só quem roda a loja abre
  const db = new DatabaseSync(path.join(pasta, 'loja.sqlite'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  db.exec(TABELAS);
  for (const [tabela, colunas] of Object.entries(NOVAS)) {
    const tem = new Set(db.prepare(`PRAGMA table_info(${tabela})`).all().map((c) => c.name));
    for (const [nome, tipo] of Object.entries(colunas)) if (!tem.has(nome)) db.exec(`ALTER TABLE ${tabela} ADD COLUMN ${nome} ${tipo}`);
  }
  db.exec('CREATE INDEX IF NOT EXISTS i_pedidos_email ON pedidos(email); CREATE INDEX IF NOT EXISTS i_pedidos_etapa ON pedidos(etapa); CREATE INDEX IF NOT EXISTS i_pedidos_telefone ON pedidos(telefone);');
  db.function('limpo', { deterministic: true }, (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());
  db.exec("UPDATE produtos SET situacao = CASE ativo WHEN 1 THEN 'ativo' ELSE 'rascunho' END WHERE situacao IS NULL");
  // Crédito dado por produto que faltou, de antes de ele guardar de qual pedido veio.
  db.exec("UPDATE vales SET porque = 'falta', pedido_id = CAST(substr(motivo, 26) AS INTEGER) WHERE pedido_id IS NULL AND motivo LIKE 'Faltou produto no pedido %'; UPDATE vales SET porque = 'foto', pedido_id = CAST(substr(motivo, 21) AS INTEGER) WHERE pedido_id IS NULL AND motivo LIKE 'Avaliação do pedido %'");
  // Consulta pronta fica guardada. As que mudam a cada chamada não podem crescer para sempre: sai a mais antiga.
  const prontas = new Map();
  const q = (sql) => { let s = prontas.get(sql); if (s) return s; s = db.prepare(sql); if (prontas.size >= 600) prontas.delete(prontas.keys().next().value); prontas.set(sql, s); return s; };
  const banco = {
    pasta,
    um: (sql, ...p) => q(sql).get(...p),
    todos: (sql, ...p) => q(sql).all(...p),
    faz: (sql, ...p) => q(sql).run(...p),
    /** Tudo ou nada: se algo der erro no meio, nada fica gravado. */
    /** Tudo ou nada. Dentro de outro `junto`, o de dentro se desfaz sozinho se der errado. */
    junto(f) {
      const n = (fundo += 1); db.exec(n === 1 ? 'BEGIN IMMEDIATE' : `SAVEPOINT s${n}`);
      try { const r = f(); db.exec(n === 1 ? 'COMMIT' : `RELEASE s${n}`); return r; } catch (e) { db.exec(n === 1 ? 'ROLLBACK' : `ROLLBACK TO s${n}`); if (n > 1) db.exec(`RELEASE s${n}`); throw e; } finally { fundo -= 1; }
    },
    ler(chave) { const l = this.um('SELECT valor FROM config WHERE chave = ?', chave); return l ? JSON.parse(l.valor) : null; },
    guardar(chave, valor) { this.faz('INSERT INTO config (chave, valor) VALUES (?, ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor', chave, JSON.stringify(valor)); },
    /** A loja com o que ela ainda não tinha quando foi criada. */
    loja() { const l = this.ler('loja'); if (!l) return null; if (l.politicas?.trocas === ANTES) l.politicas.trocas = ''; if (PRIVACIDADE_ANTES.includes(l.politicas?.privacidade)) l.politicas.privacidade = ''; const p = lojaPadrao(l.tipo, l.nome); return { ...p, ...l, regras: { ...p.regras, ...l.regras }, visual: { ...p.visual, ...l.visual }, frete: { ...p.frete, ...l.frete }, trocas: { ...p.trocas, ...l.trocas }, lembrar: { ...p.lembrar, ...l.lembrar }, avaliar: { ...p.avaliar, ...l.avaliar }, custos: { ...p.custos, ...l.custos, taxas: { ...p.custos.taxas, ...l.custos?.taxas } }, clube: { ...p.clube, ...l.clube, frete: { ...p.clube.frete, ...l.clube?.frete } }, fiscal: { ...p.fiscal, ...l.fiscal, reforma: { ...p.fiscal.reforma, ...l.fiscal?.reforma } }, entregas: (l.entregas ?? p.entregas).map((e) => ({ ceps: '', dias: null, ...e })), regras: { ...p.regras, ...l.regras }, pagina: Object.fromEntries(Object.entries(p.pagina).map(([k, v]) => [k, l.pagina?.[k] ?? v])), pagamento: { quem: { ...p.pagamento.quem, ...l.pagamento?.quem }, entrega: Boolean(l.pagamento?.entrega), entregaAte: l.pagamento?.entregaAte ?? p.pagamento.entregaAte }, avisos: { ...p.avisos, ...l.avisos, cliente: { ...p.avisos.cliente, ...l.avisos?.cliente } } }; },
    fechar: () => db.close(),
  };
  return banco;
}
