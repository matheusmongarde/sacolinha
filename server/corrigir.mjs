import crypto from 'node:crypto';
import { diaEscrito } from '../compartilhado/prazo.mjs';
import { Aviso, centavos, texto } from './erro.mjs';
import { documentoLimpo, emailLimpo, enderecoLimpo, passo, telefoneLimpo, ver } from './pedidos.mjs';
import { criarVale, valeBonito } from './vales.mjs';

/** Quanto vale um pedaço do pedido, já com o desconto que a pessoa teve. */
const parte = (p, cheio) => (p.subtotal ? Math.round((cheio * (p.subtotal - p.desconto)) / p.subtotal) : 0);
/** O que faltou: o preço cheio, o desconto que ia nele e quanto disso ainda está somado no total do pedido. */
export function faltouEm(banco, p) {
  const cheio = banco.um('SELECT COALESCE(SUM(faltou * preco), 0) AS v FROM pedido_itens WHERE pedido_id = ?', p.id).v; const valor = parte(p, cheio);
  return { cheio, valor, desconto: cheio - valor, noTotal: cheio && p.total + p.credito === p.subtotal - p.desconto + p.frete ? valor : 0 };
}
const fotoDe = (banco, produto, valores) => { const l = banco.todos('SELECT arquivo, fundo, valor FROM fotos WHERE produto_id = ? ORDER BY ordem', produto); return l.find((f) => f.valor && valores.includes(f.valor)) ?? l[0]; };
const variante = (banco, id) => { const v = Number.isInteger(id) ? banco.um('SELECT v.*, p.nome, p.preco AS preco_produto, p.custo, p.ncm, p.origem FROM variantes v JOIN produtos p ON p.id = v.produto_id WHERE v.id = ?', id) : null; if (!v) throw new Aviso('Esse produto não existe mais.', 404); return v; };
const tirar = (banco, v, n) => { if (v.estoque === null) return 0; if (v.estoque < n) throw new Aviso(`${v.nome}: só ${v.estoque === 1 ? 'tem 1' : `tem ${v.estoque}`} no estoque.`, 409); banco.faz('UPDATE variantes SET estoque = estoque - ? WHERE id = ?', n, v.id); return 1; };

export function criarCorrecoes(banco, pagamentos) {
  const um = (n) => { const p = banco.um('SELECT * FROM pedidos WHERE id = ?', n); if (!p) throw new Aviso('Esse pedido não existe.', 404); return p; };
  const naLoja = (n) => { const p = um(n); if (p.etapa !== 'novo') throw new Aviso('Este pedido já saiu da loja.', 409); return p; };
  return {
    endereco(n, d) {
      const p = naLoja(n); if (!p.endereco) throw new Aviso('Este pedido é de retirada.', 409); if (banco.um("SELECT 1 FROM envios WHERE pedido_id = ? AND estado IN ('paga', 'pronta')", p.id)) throw new Aviso('A etiqueta já saiu com o endereço antigo. Cancele a etiqueta antes.', 409);
      const e = JSON.stringify(enderecoLimpo(d)); if (e === p.endereco) return; banco.junto(() => { banco.faz('UPDATE pedidos SET endereco = ? WHERE id = ?', e, p.id); passo(banco, p.id, 'endereco'); });
    },
    /** Na hora de separar o produto não estava lá. A pessoa espera, leva outro, ou recebe de volta. */
    async faltou(n, { item, quantidade, como, ate, variante: outro, zerar = false, porFora = false } = {}) {
      const p = naLoja(n); const i = banco.um('SELECT * FROM pedido_itens WHERE id = ? AND pedido_id = ?', Number(item), p.id); if (!i) throw new Aviso('Esse produto não está no pedido.', 404); const resta = i.quantidade - i.faltou;
      if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > resta) throw new Aviso('Confira quantos faltaram.'); const acabou = () => { if (zerar && i.variante_id) banco.faz('UPDATE variantes SET estoque = 0 WHERE id = ? AND estoque IS NOT NULL', i.variante_id); };
      if (como === 'esperar') { if (!/^\d{4}-\d{2}-\d{2}$/.test(ate ?? '') || !(Date.parse(ate) > Date.now() - 864e5)) throw new Aviso('Diga até que dia o produto chega.'); banco.junto(() => { acabou(); banco.faz('UPDATE pedidos SET espera = ?, separado_em = NULL, embalado_em = NULL WHERE id = ?', ate, p.id); passo(banco, p.id, 'esperando'); }); return { recado: `Um dos produtos do seu pedido chega aqui até ${diaEscrito(ate)}. Assim que chegar, ele sai. Se preferir trocar ou receber o dinheiro de volta, é só me dizer.` }; }
      if (como === 'outro') return banco.junto(() => {
        const v = variante(banco, outro); if (v.id === i.variante_id) throw new Aviso('Escolha um produto diferente do que faltou.'); const valores = JSON.parse(v.valores); acabou(); const tirou = tirar(banco, v, quantidade); const f = fotoDe(banco, v.produto_id, valores);
        // O preço continua o que a pessoa pagou: quem errou foi a loja.
        if (quantidade === i.quantidade) banco.faz('DELETE FROM pedido_itens WHERE id = ?', i.id); else banco.faz('UPDATE pedido_itens SET quantidade = quantidade - ? WHERE id = ?', quantidade, i.id);
        banco.faz('INSERT INTO pedido_itens (pedido_id, produto_id, variante_id, nome, opcao, foto, fundo, preco, quantidade, tirou_estoque, custo, ncm, origem) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', p.id, v.produto_id, v.id, v.nome, valores.join(', '), f?.arquivo ?? null, f?.fundo ?? null, i.preco, quantidade, tirou, v.custo, v.ncm, v.origem);
        passo(banco, p.id, 'outro'); return { recado: `Troquei ${i.nome} por ${v.nome} no seu pedido, pelo mesmo preço.` };
      });
      if (!['devolver', 'credito'].includes(como)) throw new Aviso('Escolha o que fazer com o que faltou.');
      if (banco.um('SELECT SUM(quantidade - faltou) AS n FROM pedido_itens WHERE pedido_id = ?', p.id).n <= quantidade) throw new Aviso('Não sobra nada neste pedido. Cancele o pedido: o dinheiro volta inteiro.', 409);
      const valor = parte(p, i.preco * quantidade); const real = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor / 100); const marca = () => { banco.faz('UPDATE pedido_itens SET faltou = faltou + ? WHERE id = ?', quantidade, i.id); acabou(); passo(banco, p.id, 'faltou'); };
      // Ainda não pagou: o total desce e a pessoa paga só o que vai receber.
      if (!p.pago_em) { banco.junto(() => { marca(); banco.faz('UPDATE pedidos SET total = MAX(0, total - ?) WHERE id = ?', valor, p.id); }); return { recado: `${i.nome} acabou por aqui. Tirei do seu pedido, e você paga ${real} a menos.` }; }
      if (como === 'credito') return banco.junto(() => { marca(); const v = criarVale(banco, { email: p.email, valor, motivo: `Faltou produto no pedido ${p.id}`, teste: p.teste, pedido: p.id, porque: 'falta' }); return { recado: `${i.nome} acabou por aqui. Deixei ${real} de crédito para você usar na loja. O código é ${valeBonito(v.codigo)}.` }; });
      const r = pagamentos.resta(p.id); if (r.valor < valor) throw new Aviso('Parte desta compra foi paga com crédito. Dê o valor em crédito.', 409);
      if (!r.fora) await pagamentos.devolver(p.id, valor, { motivo: `Faltou produto no pedido ${p.id}`, junto: marca });
      else { if (!porFora) throw new Aviso(`Este pedido foi pago direto para você. Devolva ${real} e confirme.`, 409, { porFora: true }); banco.junto(() => { marca(); banco.faz('UPDATE pedidos SET devolvido_fora = devolvido_fora + ?, devolvido = devolvido + ? WHERE id = ?', valor, valor, p.id); passo(banco, p.id, 'devolvido'); }); }
      return { recado: `${i.nome} acabou por aqui. Estou devolvendo ${real} para você, e o resto do pedido segue.` };
    },
    credito(telefone, d) {
      const p = banco.um("SELECT nome, CASE WHEN pago_em IS NOT NULL AND etapa <> 'cancelado' THEN email ELSE '' END AS email FROM pedidos WHERE telefone = ? ORDER BY (pago_em IS NOT NULL AND etapa <> 'cancelado') DESC, id DESC LIMIT 1", telefone); /* o crédito aparece na conta do dono do e-mail: só vale o de uma compra paga, porque pedido sem pagar qualquer um faz com o telefone de outro */ if (!p) throw new Aviso('Essa pessoa não está mais aqui.', 404); const valor = centavos(d.valor, 'Valor do crédito', { min: 1 }); const v = criarVale(banco, { email: p.email, valor, motivo: texto(d.motivo, 120, 'Motivo') || 'Agrado da loja' }); return { codigo: valeBonito(v.codigo), valor };
    },
    /** Venda que chegou por fora: balcão, WhatsApp, telefone. Entra no mesmo caminho das outras. */
    vender(d, meios, { fora = false } = {}) {
      // `fora`: a venda foi feita no ZapFlow. Lá dá para vender no balcão sem telefone, e a entrega já vem combinada.
      const l = banco.loja(); const nome = texto(d.nome, 90, 'Nome do cliente', true); const telefone = fora && !d.telefone ? '' : telefoneLimpo(d.telefone); const email = d.email ? emailLimpo(d.email) : ''; const documento = documentoLimpo(d.documento); const e = fora ? l.entregas.find((x) => Boolean(x.endereco) === d.leva) ?? { nome: d.leva ? 'Entrega' : 'Retirada', prazo: '', endereco: d.leva, dias: null } : l.entregas.find((x) => x.id === d.entrega); if (!e) throw new Aviso('Escolha como a pessoa recebe.'); const endereco = e.endereco ? JSON.stringify(enderecoLimpo(d.endereco, fora && d.solto)) : null;
      if (!['recebido', 'link', 'entrega'].includes(d.pagamento)) throw new Aviso('Diga como a pessoa paga.'); const meio = d.pagamento === 'link' ? (meios.pix ? 'pix' : meios.cartao ? 'cartao' : null) : d.pagamento === 'entrega' ? 'entrega' : 'whatsapp'; if (!meio) throw new Aviso('Conecte o Pix ou o cartão para mandar o link de pagamento.', 409);
      if (!Array.isArray(d.itens) || !d.itens.length || d.itens.length > 60) throw new Aviso('Coloque pelo menos um produto.'); const frete = centavos(d.frete ?? 0, 'Entrega'); const desconto = centavos(d.desconto ?? 0, 'Desconto'); const t = Date.now();
      return banco.junto(() => {
        const vistos = new Set(); const itens = d.itens.map((x) => { if (fora && x?.nome) { if (!Number.isInteger(x.quantidade) || x.quantidade < 1) throw new Aviso('Confira as quantidades.'); return { v: { estoque: null, nome: texto(x.nome, 160, 'Item', true), custo: centavos(x.custo ?? null, 'Custo', { vazio: true }), produto_id: null, id: null, ncm: '', origem: 0 }, n: x.quantidade, preco: centavos(x.preco, x.nome), valores: [], servico: x.servico ? 1 : 0 }; } const v = variante(banco, x?.variante); if (vistos.has(v.id) || !Number.isInteger(x.quantidade) || x.quantidade < 1 || x.quantidade > 999) throw new Aviso('Confira as quantidades.'); vistos.add(v.id); return { v, n: x.quantidade, preco: x.preco === undefined || x.preco === null ? v.preco ?? v.preco_produto : centavos(x.preco, v.nome), valores: JSON.parse(v.valores) }; });
        const subtotal = itens.reduce((s, i) => s + i.preco * i.n, 0); if (desconto > subtotal) throw new Aviso('O desconto é maior que a compra.'); const total = subtotal - desconto + frete; const pago = d.pagamento === 'recebido'; if (!total && !pago) throw new Aviso('Não tem o que cobrar nesta venda.');
        const id = Number(banco.faz('INSERT INTO pedidos (codigo, repeticao, nome, telefone, entrega, endereco, observacao, subtotal, frete, total, pagamento, pago_em, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', crypto.randomBytes(12).toString('base64url'), `mao-${crypto.randomUUID()}`, nome, telefone, JSON.stringify({ nome: e.nome, prazo: e.prazo, endereco: e.endereco }), endereco, texto(d.observacao, 500, 'Recado'), subtotal, frete, total, meio, pago ? t : null, t).lastInsertRowid);
        banco.faz('UPDATE pedidos SET desconto = ?, email = ?, documento = ?, frete_cheio = ?, custos = ?, prazo = ?, vence_em = ? WHERE id = ?', desconto, email, documento, frete, JSON.stringify(l.custos), e.dias == null ? null : JSON.stringify({ dias: e.dias, preparo: 0, propria: true }), d.pagamento === 'link' ? t + (l.regras.expira || 72) * 36e5 : null, id);
        for (const i of itens) { const f = fotoDe(banco, i.v.produto_id, i.valores); banco.faz('INSERT INTO pedido_itens (pedido_id, produto_id, variante_id, nome, opcao, foto, fundo, preco, quantidade, tirou_estoque, custo, ncm, origem) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', id, i.v.produto_id, i.v.id, i.v.nome, i.valores.join(', '), f?.arquivo ?? null, f?.fundo ?? null, i.preco, i.n, tirar(banco, i.v, i.n), i.v.custo, i.v.ncm, i.v.origem); if (i.servico) banco.faz('UPDATE pedido_itens SET servico = 1 WHERE id = last_insert_rowid()'); }
        passo(banco, id, 'novo'); if (pago) passo(banco, id, 'pago'); return ver(banco, um(id), l);
      });
    },
  };
}
