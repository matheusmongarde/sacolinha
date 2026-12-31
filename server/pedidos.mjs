import crypto from 'node:crypto';
import { regraClube } from '../compartilhado/clube.mjs';
import { contaDo } from '../compartilhado/conta.mjs';
import { comRegras, ufDoCep } from '../compartilhado/frete.mjs';
import { contaJunto } from '../compartilhado/junto.mjs';
import { promessa } from '../compartilhado/prazo.mjs';
import { campanhaDe, precoDe, vestir } from './campanhas.mjs';
import { juntosDe } from './juntos.mjs';
import { recebendo } from './ajustes.mjs';
import { diaDe } from './analises.mjs';
import { quemMexe } from './quem.mjs';
import { usarCupom } from './cupons.mjs';
import { Aviso, centavos, texto } from './erro.mjs';
import { esquecer } from './compradores.mjs';
import { fotoDosCustos, lucroDe } from './lucro.mjs';
import { cobrancaDe } from './pagamentos.mjs';
import { abrirVale, criarVale, gastarVale, saldoDe } from './vales.mjs';
import { dadoEmTroca, temTroca, trocasDe } from './trocas.mjs';
import { notasDe } from './notas.mjs';
import { limparFoto } from './fotos.mjs';
import { cnpjValido, cpfValido } from './documento.mjs';

export const telefoneLimpo = (v) => {
  let d = String(v || '').replace(/\D/g, '');
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2);
  if (!/^[1-9]\d{9,10}$/.test(d)) throw new Aviso('Confira o WhatsApp: DDD e número.');
  return d;
};

/** Quantas horas o pedido espera o pagamento. O dono escolhe; sem escolha é um dia, e bem menos para quem segura muita mercadoria sem pagar. */
export const horasDe = (loja, unidades) => loja.regras.expira || (unidades > 30 ? 2 : 24);
export const emailLimpo = (v) => { const e = texto(v, 120, 'E-mail', true).toLowerCase(); if (!/^[^\s@:<>,;"()?&%=#\\[\]|]+@[^\s@:<>,;"()?&%=#\\[\]|]+\.[^\s@:<>,;"()?&%=#\\[\]|]+$/.test(e)) throw new Aviso('Confira o e-mail.'); return e; }; // sem sinal que mude de sentido num link, num cabeçalho ou no nome do código de entrada
export const documentoLimpo = (v) => { const d = String(v || '').toUpperCase().replace(/[^0-9A-Z]/g, ''); if (d && !cpfValido(d) && !cnpjValido(d)) throw new Aviso('Confira o CPF ou CNPJ.'); return d; };

/** O dia em que sai e o dia em que chega, contados a partir de agora. Quem paga depois ganha a data de quando pagou. */
function contarDias(banco, p, agora) { const l = banco.loja(); return p.prazo ? promessa({ horarios: l.horarios, corte: l.frete.corte, recesso: l.frete.recesso }, JSON.parse(p.prazo), agora) : null; }
function prometer(banco, id, agora) { const d = contarDias(banco, banco.um('SELECT prazo FROM pedidos WHERE id = ?', id), agora); if (d) banco.faz('UPDATE pedidos SET sai = ?, chega = ? WHERE id = ?', d.sai, d.chega, id); }
/** Cada passo fica gravado e quem cuida dos avisos fica sabendo, na mesma transação. */
export const passo = (banco, id, p, agora = Date.now()) => { if (['pago', 'reaberto'].includes(p)) prometer(banco, id, agora); banco.faz('INSERT INTO pedido_passos (pedido_id, passo, quando, por) VALUES (?, ?, ?, ?)', id, p, Date.now(), quemMexe()); banco.aoPassar?.(id, p); };
/** `solto`: entrega própria combinada por conversa. Basta a rua e a cidade; o resto se completa depois, no pedido. */
export function enderecoLimpo(e, solto = false) {
  const cep = String(e?.cep || '').replace(/\D/g, ''); if (cep.length !== 8 && !(solto && !cep)) throw new Aviso('Confira o CEP.');
  return { cep, rua: texto(e.rua, 120, 'Rua', true), numero: texto(e.numero, 20, 'Número', !solto), complemento: texto(e.complemento, 80, 'Complemento'), bairro: texto(e.bairro, 80, 'Bairro', !solto), cidade: texto(e.cidade, 80, 'Cidade', true), uf: texto(e.uf, 2, 'Estado', !solto).toUpperCase() };
}

export function ver(banco, p, painel) {
  if (!p) return null;
  const { servico, ...entrega } = JSON.parse(p.entrega); const dias = p.etapa === 'novo' && !p.pago_em && p.pagamento !== 'entrega' ? contarDias(banco, p, Date.now()) : p;
  return {
    numero: p.id, codigo: p.codigo, nome: p.nome, entrega, endereco: p.endereco ? JSON.parse(p.endereco) : null, observacao: p.observacao,
    subtotal: p.subtotal, desconto: p.desconto, cupom: p.cupom, frete: p.frete, total: p.total, pagamento: p.pagamento, pago: Boolean(p.pago_em), etapa: p.etapa, rastreio: p.rastreio, criadoEm: p.criado_em, telefone: p.telefone,
    cobranca: cobrancaDe(banco, p.id), devolvido: p.devolvido, credito: p.credito, trocaDe: p.troca_de, chega: dias?.chega ?? null, junto: p.junto, juntos: p.juntos ? JSON.parse(p.juntos) : [], clube: p.clube_id ? { poupou: p.clube_poupou } : null, trocas: trocasDe(banco, p.id, painel), ...(painel ? { emTroca: Math.max(0, dadoEmTroca(banco, p.id) - p.credito) } : {}), notas: notasDe(banco, p.id, painel), teste: Boolean(p.teste), temDocumento: Boolean(p.documento), vence: p.vence_em,
    // Pix feito na mão pela versão antiga. Copia e cola só enquanto falta pagar: some depois de pago ou cancelado para ninguém pagar duas vezes.
    pix: p.pagamento === 'pix' && !p.pago_em && p.etapa !== 'cancelado' ? p.pix : null,
    itens: banco.todos(painel ? 'SELECT id, nome, opcao, foto, fundo, preco, quantidade, faltou, produto_id AS produto, variante_id AS variante FROM pedido_itens WHERE pedido_id = ? ORDER BY id' : 'SELECT nome, opcao, foto, fundo, preco, quantidade, variante_id AS variante FROM pedido_itens WHERE pedido_id = ? ORDER BY id', p.id),
    ...(painel ? { separado: p.separado_em, embalado: p.embalado_em, espera: p.espera, sai: dias?.sai ?? null, campanha: p.campanha_id ? { id: p.campanha_id, nome: banco.um('SELECT nome FROM campanhas WHERE id = ?', p.campanha_id)?.nome ?? 'Campanha', deu: p.campanha_deu } : null, avisado: banco.um("SELECT quando, por FROM pedido_passos WHERE pedido_id = ? AND passo = 'avisado' ORDER BY id DESC LIMIT 1", p.id) ?? null, lucro: lucroDe(banco, painel, p), freteCusto: p.frete_custo, servico: servico ?? null, freteCheio: p.frete_cheio, freteRegra: p.frete_regra, envios: banco.todos("SELECT id, conexao, nome, preco, estado, rastreio, fase, erro FROM envios WHERE pedido_id = ? AND estado <> 'cancelada' ORDER BY id", p.id), devolucoes: banco.todos('SELECT d.id, d.valor, d.estado, d.motivo, d.erro, d.criada_em AS quando FROM devolucoes d JOIN pagamentos g ON g.id = d.pagamento_id WHERE g.pedido_id = ? AND d.estado <> \'fora\' ORDER BY d.id', p.id), email: p.email, documento: p.documento, nota: p.nota, passos: banco.todos('SELECT passo, quando, por FROM pedido_passos WHERE pedido_id = ? ORDER BY quando, id', p.id) } : {}),
  };
}

/** `entregas`: os jeitos de entregar que valem para este CEP, com o preço das transportadoras. `nova`: é a primeira compra desta pessoa? */
export function criarPedido(banco, lojaCrua, d, meios = {}, { agora = Date.now(), entregas = lojaCrua.entregas, nova = null, dono = false, socio = null, fechado = () => false } = {}) {
  const campanha = campanhaDe(banco, agora); const loja = vestir(lojaCrua, campanha); const repeticao = String(d.repeticao || '');
  if (!/^[\w-]{16,64}$/.test(repeticao)) throw new Aviso('Atualize a página e tente de novo.');
  const ja = banco.um('SELECT * FROM pedidos WHERE repeticao = ?', repeticao);
  if (ja) return ver(banco, ja); // clicou duas vezes ou a internet caiu na volta: é o mesmo pedido
  if (!recebendo(loja)) throw new Aviso('A loja está fechada para pedidos agora.', 409);

  const nome = texto(d.nome, 90, 'Seu nome', true); const telefone = telefoneLimpo(d.telefone); const email = emailLimpo(d.email); const documento = documentoLimpo(d.documento); const observacao = texto(d.observacao, 500, 'Observação');
  const escolha = entregas.find((e) => e.id === d.entrega); if (!escolha && /^frete-/.test(d.entrega ?? '')) throw new Aviso('O preço da entrega mudou. Confira e termine de novo.', 409, { mudou: true }); if (!escolha) throw new Aviso('Escolha como quer receber.');
  let endereco = null;
  if (escolha.endereco) endereco = enderecoLimpo(d.endereco); const ufCep = endereco && ufDoCep(endereco.cep); if (ufCep && ufCep !== endereco.uf) throw new Aviso(`Este CEP é de ${ufCep}, e o endereço está com ${endereco.uf}. Confira o CEP: é por ele que o frete é calculado.`);
  const aceita = { pix: Boolean(meios.pix), cartao: Boolean(meios.cartao), entrega: loja.pagamento.entrega, credito: Boolean(d.vale) };
  if (!Object.hasOwn(aceita, d.pagamento) || !aceita[d.pagamento]) throw new Aviso('Escolha como quer pagar.');
  if (!documento && String(d.entrega).startsWith('frete-')) throw new Aviso('Preencha o CPF ou CNPJ: a transportadora precisa dele.');
  if (d.pagamento !== 'entrega' && !documento) throw new Aviso('Preencha o CPF ou CNPJ: o pagamento precisa dele.');

  if (!Array.isArray(d.itens) || !d.itens.length) throw new Aviso('Sua sacola está vazia.');
  if (d.itens.length > 60) throw new Aviso('São itens demais num pedido só.');
  const somados = new Map();
  for (const i of d.itens) {
    if (!Number.isInteger(i?.variante) || !Number.isInteger(i?.quantidade) || i.quantidade < 1 || i.quantidade > 999) throw new Aviso('Tem um item estranho na sacola. Tire e coloque de novo.');
    somados.set(i.variante, (somados.get(i.variante) || 0) + i.quantidade);
  }

  const { minimo, itens: maxItens, porDia, descontoPix, expira } = loja.regras; const unidades = [...somados.values()].reduce((a, b) => a + b, 0);
  if (maxItens && unidades > maxItens) throw new Aviso(`A loja aceita até ${maxItens} itens por pedido.`, 409);
  // Quem paga ao receber segura o estoque sem ter pago nada: por isso tem um teto só dele.
  if (d.pagamento === 'entrega' && loja.pagamento.entregaAte && unidades > loja.pagamento.entregaAte) throw new Aviso(`Para pagar ao receber são até ${loja.pagamento.entregaAte} unidades por pedido. Diminua ou escolha outro jeito de pagar.`, 409);
  vencerPedidos(banco, expira);
  if (porDia && banco.todos("SELECT criado_em FROM pedidos WHERE criado_em > ? AND etapa <> 'cancelado' AND (pago_em IS NOT NULL OR pagamento = 'entrega')", Date.now() - 864e5).filter((x) => diaDe(x.criado_em) === diaDe(Date.now())).length >= porDia) throw new Aviso('A loja já recebeu todos os pedidos de hoje. Volte amanhã.', 409);

  return banco.junto(() => {
    // Preço e estoque saem sempre daqui, nunca do que o navegador mandou.
    const faltas = []; let subtotal = 0; let poupou = 0; let deu = 0;
    const itens = [...somados].map(([vid, quantidade]) => {
      const v = banco.um('SELECT v.*, p.nome, p.preco AS preco_produto, p.custo, p.ativo, p.ncm, p.origem, p.clube, p.clube_ate FROM variantes v JOIN produtos p ON p.id = v.produto_id WHERE v.id = ?', vid);
      if (!v || !v.ativo) { faltas.push({ variante: vid, restam: 0 }); return null; }
      if (v.estoque !== null && v.estoque < quantidade) { faltas.push({ variante: vid, restam: v.estoque }); return null; }
      if (!socio && fechado(v)) throw new Aviso(`${v.nome} ainda é só para quem é do clube.`, 409, { mudou: true });
      const valores = JSON.parse(v.valores); const { antes, cheio, preco } = precoDe(v, { campanha, socio: socio?.clube }); poupou += (cheio - preco) * quantidade; deu += (antes - cheio) * quantidade; subtotal += preco * quantidade;
      const fotos = banco.todos('SELECT * FROM fotos WHERE produto_id = ? ORDER BY ordem', v.produto_id);
      const f = fotos.find((x) => x.valor && valores.includes(x.valor)) || fotos[0];
      return { v, quantidade, preco, opcao: valores.join(', '), foto: f?.arquivo ?? null, fundo: f?.fundo ?? null };
    });
    if (faltas.length) throw new Aviso('Alguém levou antes de você. Ajustei a sua sacola.', 409, { faltas });
    if (minimo && subtotal < minimo) throw new Aviso(`O pedido mínimo é de ${(minimo / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.`, 409);
    const { total: junto, quais: juntos } = contaJunto(itens.map((i) => ({ produto: i.v.produto_id, preco: i.preco, quantidade: i.quantidade })), juntosDe(banco)); const pagam = subtotal - junto;
    const comFrete = (regras) => comRegras(entregas, { regras, subtotal: pagam, cep: endereco?.cep, produtos: itens.map((i) => i.v.produto_id), primeira: nova }).find((e) => e.id === escolha.id); const entrega = comFrete(socio ? [...loja.gratis, ...regraClube(socio.clube)] : loja.gratis);
    const cupom = usarCupom(banco, d.cupom, pagam, { telefone, email, documento }); if (cupom && deu > 0 && !campanha.cupom && cupom.tipo !== 'frete') throw new Aviso(`Este cupom não soma com ${campanha.nome}.`, 409); if (cupom && poupou > 0 && !socio.clube.comCupom && cupom.tipo !== 'frete') throw new Aviso('Este cupom não soma com o preço do clube.', 409); const vale = d.vale ? abrirVale(banco, d.vale, dono) : null; const { frete, desconto, pix, credito, total } = contaDo({ subtotal, junto, entrega, cupom, pagamento: d.pagamento, descontoPix, credito: vale?.saldo });
    if (d.totalVisto !== total) throw new Aviso('O preço mudou enquanto você comprava. Confira o total e termine de novo.', 409, { mudou: true });
    const quitado = total === 0 && credito > 0; const pagamento = quitado ? 'credito' : d.pagamento; if (pagamento === 'credito' && !quitado) throw new Aviso('O crédito não cobre tudo. Escolha como pagar o resto.', 409);
    const codigo = crypto.randomBytes(12).toString('base64url');
    const id = Number(banco.faz('INSERT INTO pedidos (codigo, repeticao, nome, telefone, entrega, endereco, observacao, subtotal, frete, total, pagamento, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      codigo, repeticao, nome, telefone, JSON.stringify({ nome: entrega.nome, prazo: entrega.prazo, endereco: entrega.endereco, ...(entrega.servico ? { servico: entrega.servico } : {}) }), endereco && JSON.stringify(endereco), observacao, subtotal, frete, total, pagamento, Date.now()).lastInsertRowid);
    banco.faz('UPDATE pedidos SET desconto = ?, cupom = ?, email = ?, documento = ?, desconto_pix = ?, vence_em = ? WHERE id = ?', junto + desconto + pix, cupom?.codigo ?? '', email, documento, pix, pagamento === 'entrega' || quitado ? null : Date.now() + horasDe(loja, unidades) * 36e5, id);
    if (!endereco && d.enderecoNota) banco.faz('UPDATE pedidos SET endereco_nota = ? WHERE id = ?', JSON.stringify(enderecoLimpo(d.enderecoNota)), id); // Quem retira também precisa de endereço na nota.
    banco.faz('UPDATE pedidos SET frete_cheio = ?, frete_regra = ?, custos = ?, teste = ? WHERE id = ?', entrega.cheio, frete < entrega.preco ? `Cupom ${cupom.codigo}` : entrega.regra, fotoDosCustos(loja), (entrega.servico?.conexao === 'demonstracao' && !banco.teste) || vale?.teste ? 1 : 0, id);
    banco.faz('UPDATE pedidos SET junto = ?, juntos = ?, campanha_id = ?, campanha_deu = ?, prazo = ? WHERE id = ?', junto, juntos.length ? JSON.stringify(juntos) : null, campanha && (deu > 0 || entrega.regra === campanha.nome) ? campanha.id : null, deu, entrega.conta ? JSON.stringify(entrega.conta) : null, id); if (pagamento === 'entrega') prometer(banco, id, agora);
    // O que o clube deu nesta compra: preço menor nos produtos e o frete que só saiu de graça por causa dele.
    if (socio) banco.faz('UPDATE pedidos SET clube_id = ?, clube_poupou = ?, teste = MAX(teste, ?) WHERE id = ?', socio.id, poupou + Math.max(0, Math.min(entrega.cheio, comFrete(loja.gratis).preco) - entrega.preco), socio.teste ? 1 : 0, id);
    if (credito) { gastarVale(banco, vale.id, id, credito); banco.faz('UPDATE pedidos SET credito = ?, pago_em = ? WHERE id = ?', credito, quitado ? Date.now() : null, id); }
    for (const i of itens) {
      const tirou = i.v.estoque === null ? 0 : 1;
      if (tirou) banco.faz('UPDATE variantes SET estoque = estoque - ? WHERE id = ?', i.quantidade, i.v.id);
      banco.faz('INSERT INTO pedido_itens (pedido_id, produto_id, variante_id, nome, opcao, foto, fundo, preco, quantidade, tirou_estoque, custo, ncm, origem) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', id, i.v.produto_id, i.v.id, i.v.nome, i.opcao, i.foto, i.fundo, i.preco, i.quantidade, tirou, i.v.custo, i.v.ncm, i.v.origem);
    }
    passo(banco, id, 'novo'); if (quitado) passo(banco, id, 'pago');
    return ver(banco, banco.um('SELECT * FROM pedidos WHERE id = ?', id));
  });
}

export const verPedido = (banco, codigo) => ver(banco, banco.um('SELECT * FROM pedidos WHERE codigo = ?', codigo));
/** O que está em andamento, inteiro, e os últimos que terminaram. O resto a tela busca quando precisa. */
export const listarPedidos = (banco) => { const l = banco.loja(); return banco.todos("SELECT * FROM pedidos WHERE etapa IN ('novo', 'enviado') OR id IN (SELECT id FROM pedidos ORDER BY id DESC LIMIT 12) ORDER BY id DESC").map((p) => ver(banco, p, l)); };
/** Quanto a entrega custou de verdade, quando a loja leva por conta dela. */
export function custoDoFrete(banco, numero, v) { if (!banco.faz('UPDATE pedidos SET frete_custo = ? WHERE id = ?', centavos(v, 'Custo da entrega', { vazio: true }), numero).changes) throw new Aviso('Esse pedido não existe.', 404); }

/** Cancelou (+1): produto e crédito voltam. Voltou a valer (-1): saem de novo. Confere tudo antes de mexer em qualquer coisa. */
export function mexerEstoque(banco, id, sinal) {
  const usos = banco.todos('SELECT u.id, u.valor, v.valor AS inicial, v.id AS vid FROM vale_usos u JOIN vales v ON v.id = u.vale_id WHERE u.pedido_id = ?', id);
  if (sinal < 0) for (const u of usos) if (saldoDe(banco, { id: u.vid, valor: u.inicial }) < u.valor) throw new Aviso('O crédito usado neste pedido já foi gasto em outro.', 409);
  const muda = [];
  for (const i of banco.todos('SELECT * FROM pedido_itens WHERE pedido_id = ? AND tirou_estoque = 1', id)) {
    const v = banco.um('SELECT estoque FROM variantes WHERE id = ?', i.variante_id);
    if (!v || v.estoque === null) continue; // a opção foi apagada ou deixou de contar estoque
    const novo = v.estoque + sinal * (i.quantidade - i.faltou);
    if (novo < 0) throw new Aviso(`Não tem mais estoque de ${i.nome}${i.opcao ? ` (${i.opcao})` : ''} para reabrir este pedido.`, 409);
    muda.push([novo, i.variante_id]);
  }
  for (const m of muda) banco.faz('UPDATE variantes SET estoque = ? WHERE id = ?', ...m); for (const u of usos) banco.faz('UPDATE vale_usos SET vale = ? WHERE id = ?', sinal > 0 ? 0 : 1, u.id);
}

/** Pix da versão antiga que ninguém pagou no prazo: cancela e devolve o estoque. */
export function vencerPedidos(banco, horas) {
  if (!horas) return;
  for (const p of banco.todos("SELECT id FROM pedidos WHERE pix IS NOT NULL AND pago_em IS NULL AND etapa = 'novo' AND criado_em < ?", Date.now() - horas * 36e5)) andarPedido(banco, p.id, 'cancelado');
}
/** Combinou outro dia com o cliente: o que ele vê na página do pedido muda junto. */
export function mudarPrazo(banco, numero, dia, hoje) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia ?? '') || Number.isNaN(Date.parse(dia)) || new Date(dia).toISOString().slice(0, 10) !== dia) throw new Aviso('Escolha o dia.'); if (dia < hoje) throw new Aviso('Esse dia já passou.');
  banco.junto(() => {
    const p = banco.um('SELECT * FROM pedidos WHERE id = ?', numero); if (!p) throw new Aviso('Esse pedido não existe.', 404); if (!['novo', 'enviado'].includes(p.etapa)) throw new Aviso('Este pedido já terminou.', 409);
    // Antes de sair, a data nova de chegada leva junto o dia de sair, com a mesma folga de viagem.
    const viagem = p.sai && p.chega ? Math.max(0, Date.parse(p.chega) - Date.parse(p.sai)) : 0; const sai = new Date(Date.parse(dia) - viagem).toISOString().slice(0, 10);
    if (p.etapa === 'enviado') banco.faz('UPDATE pedidos SET chega = ? WHERE id = ?', dia, p.id); else banco.faz('UPDATE pedidos SET chega = ?, sai = ? WHERE id = ?', dia, sai < hoje ? hoje : sai, p.id);
    passo(banco, p.id, 'prazo');
  });
}
export function anotarPedido(banco, numero, nota) { if (!banco.faz('UPDATE pedidos SET nota = ? WHERE id = ?', texto(nota, 1000, 'Anotação'), numero).changes) throw new Aviso('Esse pedido não existe.', 404); }
/** A equipe chamou a pessoa: fica quem e quando, para ninguém chamar duas vezes. */
export function falouCom(banco, telefone, por, motivo) {
  const t = String(telefone).replace(/\D/g, ''); if (t.length < 8 || t.length > 15) throw new Aviso('Esse telefone não parece certo.'); banco.faz('INSERT INTO conversas (telefone, por, motivo, quando) VALUES (?, ?, ?, ?)', t, por, texto(motivo, 80, 'Motivo'), Date.now());
}
export function anotarCliente(banco, telefone, nota) { banco.faz('INSERT INTO notas (telefone, nota) VALUES (?, ?) ON CONFLICT (telefone) DO UPDATE SET nota = excluded.nota', telefone, texto(nota, 1000, 'Anotação')); }

/** Tudo que dá para fazer com um pedido. A regra mora aqui; a tela só mostra o próximo passo. */
export function andarPedido(banco, numero, acao, dados = {}, junto = null) {
  return banco.junto(() => {
    const p = banco.um('SELECT * FROM pedidos WHERE id = ?', numero); if (!p) throw new Aviso('Esse pedido não existe.', 404);
    const etapa = (e) => banco.faz('UPDATE pedidos SET etapa = ? WHERE id = ?', e, p.id);
    const naoDa = (t) => { throw new Aviso(t, 409); };
    const sozinho = ['pix', 'cartao', 'credito', 'troca'].includes(p.pagamento) && !p.pix; const pagoLaFora = banco.um("SELECT 1 FROM pagamentos WHERE pedido_id = ? AND estado IN ('pago', 'contestado')", p.id);
    if (['pago', 'nao-pago'].includes(acao) && (sozinho || pagoLaFora)) naoDa('Este pagamento se confirma sozinho, não dá para mudar na mão.');
    if (acao === 'pago') {
      if (p.pago_em) naoDa('Este pedido já está pago.'); if (p.etapa === 'cancelado') naoDa('Reabra o pedido antes de confirmar o pagamento.');
      banco.faz('UPDATE pedidos SET pago_em = ? WHERE id = ?', Date.now(), p.id);
    } else if (acao === 'nao-pago') {
      if (!p.pago_em) naoDa('Este pedido ainda não está pago.'); banco.faz('UPDATE pedidos SET pago_em = NULL WHERE id = ?', p.id);
    } else if (acao === 'separado' || acao === 'embalado') {
      if (p.etapa !== 'novo') naoDa('Este pedido já saiu dessa etapa.'); if (!p.pago_em && !['entrega', 'whatsapp'].includes(p.pagamento)) naoDa('Este pedido ainda não foi pago.');
      if (acao === 'separado' ? p.separado_em : p.embalado_em) naoDa(acao === 'separado' ? 'Alguém já separou este pedido.' : 'Alguém já embalou este pedido.');
      banco.faz(`UPDATE pedidos SET separado_em = COALESCE(separado_em, ?), espera = NULL${acao === 'embalado' ? `, embalado_em = ${Date.now()}` : ''} WHERE id = ?`, Date.now(), p.id);
    } else if (acao === 'desfazer') {
      if (p.etapa !== 'novo' || !p.separado_em) naoDa('Não tem o que desfazer.'); banco.faz(p.embalado_em && banco.loja().regras.preparo === 'completo' ? 'UPDATE pedidos SET embalado_em = NULL WHERE id = ?' : 'UPDATE pedidos SET separado_em = NULL, embalado_em = NULL WHERE id = ?', p.id);
    } else if (acao === 'enviado') {
      if (p.etapa !== 'novo') naoDa('Este pedido já saiu dessa etapa.');
      if (p.pagamento !== 'entrega' && p.pagamento !== 'whatsapp' && !p.pago_em) naoDa('Este pedido ainda não foi pago.');
      etapa('enviado'); banco.faz('UPDATE pedidos SET separado_em = COALESCE(separado_em, ?), embalado_em = COALESCE(embalado_em, ?), espera = NULL WHERE id = ?', Date.now(), Date.now(), p.id); if (dados.rastreio !== undefined) banco.faz('UPDATE pedidos SET rastreio = ? WHERE id = ?', texto(dados.rastreio, 200, 'Rastreio'), p.id);
    } else if (acao === 'entregue') {
      if (p.etapa !== 'enviado') naoDa('Marque como enviado primeiro.');
      if (!p.pago_em) { if (!dados.recebeu) naoDa('Falta confirmar o pagamento.'); banco.faz('UPDATE pedidos SET pago_em = ? WHERE id = ?', Date.now(), p.id); passo(banco, p.id, 'pago'); }
      etapa('entregue');
    } else if (acao === 'voltar') {
      const antes = { enviado: 'novo', entregue: 'enviado' }[p.etapa]; if (!antes) naoDa('Não tem etapa para voltar.'); if (temTroca(banco, p.id)) naoDa('Tem uma troca aberta neste pedido. Resolva por ela.'); etapa(antes);
    } else if (acao === 'cancelado') {
      if (p.etapa === 'cancelado') naoDa('Este pedido já está cancelado.'); if (temTroca(banco, p.id, true)) naoDa('Este pedido já teve troca. O que falta voltar se resolve por uma troca nova.'); etapa('cancelado'); mexerEstoque(banco, p.id, 1); junto?.();
      // Cancelou o pedido que saiu de uma troca: o que a pessoa já tinha pago vira crédito, não some.
      if (p.pagamento === 'troca') criarVale(banco, { email: p.email, valor: p.credito, motivo: `Troca cancelada, pedido ${p.id}`, teste: p.teste });
    } else if (acao === 'reaberto') {
      if (p.etapa !== 'cancelado') naoDa('Este pedido não está cancelado.'); if (p.pagamento === 'troca') naoDa('Esta troca virou crédito para o cliente. Ele já pode comprar de novo com ele.'); if (pagoLaFora) naoDa('O dinheiro deste pedido foi devolvido. O cliente precisa comprar de novo.'); mexerEstoque(banco, p.id, -1); etapa('novo'); banco.faz('UPDATE pedidos SET separado_em = NULL, embalado_em = NULL, espera = NULL WHERE id = ?', p.id); if (sozinho && !p.pago_em) banco.faz('UPDATE pedidos SET vence_em = ? WHERE id = ?', Date.now() + 864e5, p.id);
    } else if (acao !== 'avisado') throw new Aviso('Não conheço essa ação.'); // Avisado: a equipe já falou com o cliente. Fica quem e quando, para ninguém falar duas vezes.
    passo(banco, p.id, acao);
    return ver(banco, banco.um('SELECT * FROM pedidos WHERE id = ?', p.id), banco.loja());
  });
}

/** Pedido de quem pediu para sumir: sai a pessoa, fica a venda. */
export const apagarCliente = (banco, telefone) => banco.junto(() => {
  // Com o telefone de um, qualquer pessoa faz pedido com o e-mail de outra. Só some a conta de quem pagou, ou a que tem este telefone.
  const emails = banco.todos("SELECT DISTINCT p.email FROM pedidos p WHERE p.telefone = ? AND p.email <> '' AND (p.pago_em IS NOT NULL OR NOT EXISTS (SELECT 1 FROM compradores c WHERE c.email = p.email AND c.telefone <> '' AND c.telefone <> p.telefone))", telefone);
  const abertos = banco.um("SELECT COUNT(*) AS n FROM pedidos WHERE telefone = ? AND etapa IN ('novo', 'enviado')", telefone).n;
  if (abertos) throw new Aviso('Essa pessoa tem pedido em andamento. Termine ou cancele antes de apagar os dados.', 409);
  if (banco.um("SELECT 1 FROM trocas t JOIN pedidos p ON p.id = t.pedido_id WHERE p.telefone = ? AND t.estado IN ('pedida', 'aprovada', 'voltando', 'chegou')", telefone)) throw new Aviso('Essa pessoa tem uma troca em andamento. Termine antes de apagar os dados.', 409);
  for (const x of emails) banco.faz("UPDATE vales SET email = '' WHERE email = ?", x.email);
  banco.faz("UPDATE trocas SET texto = '', fotos = '[]', devolver_para = '' WHERE pedido_id IN (SELECT id FROM pedidos WHERE telefone = ?)", telefone);
  for (const x of emails) esquecer(banco, x.email);
  const dela = banco.todos('SELECT a.id, a.fotos FROM avaliacoes a JOIN pedidos p ON p.id = a.pedido_id WHERE p.telefone = ?', telefone); for (const a of dela) { banco.faz("UPDATE avaliacoes SET nome = 'Cliente', fotos = '[]' WHERE id = ?", a.id); for (const f of JSON.parse(a.fotos)) limparFoto(banco, f); }
  banco.faz('DELETE FROM notas WHERE telefone = ?', telefone); banco.faz('DELETE FROM conversas WHERE telefone = ?', telefone);
  return banco.faz("UPDATE pedidos SET nome = 'Cliente apagado', telefone = '', email = '', documento = '', endereco = NULL, observacao = '', nota = '', endereco_nota = NULL WHERE telefone = ?", telefone).changes;
});
