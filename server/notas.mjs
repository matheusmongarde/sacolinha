import fs from 'node:fs';
import path from 'node:path';
import { faltouEm } from './corrigir.mjs';
import { Aviso, texto } from './erro.mjs';
import { cnpjValido } from './documento.mjs';
import { codigoIbge } from './cidades.mjs';
import { Fora } from './conexoes/chamar.mjs';
import { etiquetas, leitura, numeroVolta, quemAssina, recadoDe } from './sefaz.mjs';
import { nomeDoNcm } from './ncm.mjs';
import { compactar } from './zip.mjs';
import { documentoLimpo, enderecoLimpo, passo } from './pedidos.mjs';

const DIA = 864e5; const doBrasil = (t) => new Date(t - 3 * 36e5).toISOString(); const VIVA = ['enviando', 'processando', 'autorizada'];
/** Divide um valor pelos itens sem perder nem inventar centavo. */
export function repartir(valor, pesos) { const soma = pesos.reduce((a, b) => a + b, 0); let ate = 0; let dado = 0; return pesos.map((p) => { ate += p; const x = soma ? Math.round((valor * ate) / soma) - dado : 0; dado += x; return x; }); }
export const chaveDaNota = (banco, pedido) => banco.um("SELECT chave FROM notas_fiscais WHERE pedido_id = ? AND tipo = 'venda' AND estado = 'autorizada' AND teste = 0 ORDER BY id DESC LIMIT 1", pedido)?.chave ?? '';
export const valorDaNota = (xml) => Math.round(Number(xml?.match(/<vNF>([\d.]+)</)?.[1] ?? 0) * 100);
/** O cliente vê a nota pronta; o dono vê tudo, com o motivo da recusa. */
export const notasDe = (banco, pedido, painel) => banco.todos(`SELECT id, troca_id AS troca, tipo, estado, numero, chave, xml != '' AS xml, cartas, carta_texto AS carta, recado, teste, criada_em AS quando, autorizada_em AS autorizada FROM notas_fiscais WHERE pedido_id = ? ${painel ? '' : "AND estado = 'autorizada'"} ORDER BY id DESC`, pedido).map(({ xml, recado, cartas, carta, ...n }) => ({ ...n, teste: Boolean(n.teste), temXml: Boolean(xml), ...(painel ? { recado, cartas, carta } : {}) }));

/** O que falta só do certificado: já está tudo preenchido, e a nota sai quando ele chegar. */
export const ESPERA_CERTIFICADO = 'Está tudo preenchido. Falta só o certificado A1 da empresa.';
/** Nota parada que ainda pede alguém: a recusada que já ganhou outra no lugar, ou de pedido cancelado, não conta mais. */
export const PARADA = "(n.estado IN ('falta', 'erro') AND NOT (n.tipo = 'venda' AND p.etapa = 'cancelado') AND NOT EXISTS (SELECT 1 FROM notas_fiscais m WHERE m.pedido_id = n.pedido_id AND m.tipo = n.tipo AND COALESCE(m.troca_id, 0) = COALESCE(n.troca_id, 0) AND m.id > n.id))";
/** Venda paga que já devia ter nota e não tem nenhuma, desde o mês passado (o que o contador ainda está fechando). */
export function semNotaSql(loja, agora) {
  const [a, m] = new Date(agora - 3 * 36e5).toISOString().split('-').map(Number); const desde = Date.UTC(a, m - 2, 1, 3); const saiu = "p.etapa IN ('enviado', 'entregue')";
  return `(p.pago_em >= ${desde} AND p.etapa <> 'cancelado' AND p.teste = 0 AND p.pagamento <> 'troca' AND p.total + p.credito > p.devolvido AND ${loja.fiscal.quando === 'enviado' ? saiu : `(p.pagamento NOT IN ('entrega', 'whatsapp') OR ${saiu})`} AND NOT EXISTS (SELECT 1 FROM notas_fiscais n WHERE n.pedido_id = p.id AND n.tipo = 'venda' AND n.estado <> 'cancelada'))`;
}
/** De qual campo a recusa da Receita fala. */
const doRecado = (t) => [[/NCM/, 'ncm'], [/(CPF|CNPJ) do cliente/, 'documento'], [/inscrição estadual da loja/, 'ie'], [/certificado/i, 'certificado'], [/CEP|\ba rua\b|número do endereço|o bairro|a cidade|o estado:/, 'endereco']].filter(([r]) => r.test(t)).map(([, k]) => k);

/** Nota fiscal: monta com o que a loja já sabe, manda direto para a Sefaz e guarda o arquivo aqui. */
export function criarNotas(banco, conexoes, tarefas, { sefaz, agora = Date.now } = {}) {
  const pasta = path.join(banco.pasta, 'notas'); const uma = (id) => { const n = banco.um('SELECT * FROM notas_fiscais WHERE id = ?', id); if (!n) throw new Aviso('Essa nota não existe.', 404); return n; };
  const muda = (id, d) => { const k = Object.keys(d); banco.faz(`UPDATE notas_fiscais SET ${k.map((x) => `${x} = ?`).join(', ')} WHERE id = ?`, ...Object.values(d), id); };
  const pedido = (id) => { const p = banco.um('SELECT * FROM pedidos WHERE id = ?', id); if (!p) throw new Aviso('Esse pedido não existe.', 404); return p; };
  const quem = (p) => { const l = conexoes.ligadas('nota'); const c = p.teste ? l.find((x) => x.teste) : l[0]; return c ?? (p.teste || banco.teste ? { id: 'demonstracao', teste: true } : null); };
  const viva = (pid, tipo, troca = null) => banco.um(`SELECT * FROM notas_fiscais WHERE pedido_id = ? AND tipo = ? AND COALESCE(troca_id, 0) = ? AND estado IN (${VIVA.map((x) => `'${x}'`).join(',')}) ORDER BY id DESC LIMIT 1`, pid, tipo, troca ?? 0);
  const enderecoDe = (p) => JSON.parse(p.endereco_nota ?? p.endereco ?? 'null');

  /** Pedido combinado por conversa pode ter só rua e cidade: para a nota falta o resto. */
  const inteiro = (e) => Boolean(e?.cep && e.numero && e.bairro && codigoIbge(e.cidade, e.uf));

  /** Junta tudo que vai na nota. `falta` diz, em português, o que ainda não dá para preencher. */
  function preparar(p, tipo, troca, conexao = 'sefaz') {
    const l = banco.loja(); const falta = []; const cnpj = l.contato.documento.toUpperCase().replace(/[^0-9A-Z]/g, ''); const e = enderecoDe(p); const o = l.frete.origem;
    if (!cnpjValido(cnpj)) falta.push({ o: 'loja', texto: 'o CNPJ da loja' }); if (!o.uf) falta.push({ o: 'origem', texto: 'o endereço de onde você envia' }); if (o.uf && !codigoIbge(o.cidade, o.uf)) falta.push({ o: 'origem', texto: 'a cidade certa no endereço de onde você envia' }); const ie = l.frete.ie.replace(/\D/g, ''); if (!ie && conexao !== 'demonstracao') falta.push({ o: 'ie', texto: 'a inscrição estadual da loja' }); if (!p.documento) falta.push({ o: 'documento', texto: 'o CPF do cliente' }); if (!e) falta.push({ o: 'endereco', texto: 'o endereço do cliente' }); else if (!e.cep || !e.numero || !e.bairro || !e.uf) falta.push({ o: 'endereco', texto: 'o endereço inteiro do cliente, com CEP, número, bairro e estado' }); else if (!codigoIbge(e.cidade, e.uf)) falta.push({ o: 'endereco', texto: `uma cidade que exista em ${e.uf} (está ${e.cidade})` });
    let itens = banco.todos("SELECT i.id, i.nome, i.opcao, i.preco, i.quantidade - i.faltou AS quantidade, i.produto_id, i.variante_id, COALESCE(NULLIF(p.ncm, ''), i.ncm) AS ncm, COALESCE(p.origem, i.origem) AS origem, COALESCE(v.sku, '') AS sku, i.servico FROM pedido_itens i LEFT JOIN produtos p ON p.id = i.produto_id LEFT JOIN variantes v ON v.id = i.variante_id WHERE i.pedido_id = ? AND i.quantidade > i.faltou ORDER BY i.id", p.id);
    // O que faltou na separação não foi vendido: sai da nota o produto e o valor dele.
    const faltou = faltouEm(banco, p); const descontos = repartir(p.desconto - faltou.desconto, itens.map((i) => i.preco * i.quantidade)); let fretes = repartir(p.frete, itens.map((i) => i.preco * i.quantidade)); itens = itens.map((i, k) => ({ ...i, desconto: descontos[k], frete: fretes[k] }));
    // Serviço feito junto (montagem, instalação) não entra na nota de produto: sai a linha e o valor dela.
    const servicos = itens.filter((i) => i.servico).reduce((s, i) => s + i.preco * i.quantidade - i.desconto + i.frete, 0); itens = itens.filter((i) => !i.servico);
    if (troca) {
      const volta = new Map(banco.todos('SELECT item_id, quantidade FROM troca_itens WHERE troca_id = ?', troca.id).map((x) => [x.item_id, x.quantidade]));
      itens = itens.filter((i) => volta.has(i.id)).map((i) => { const q = volta.get(i.id); return { ...i, quantidade: q, desconto: Math.round((i.desconto * q) / i.quantidade), frete: 0 }; }); if (troca.frete) { fretes = repartir(troca.frete, itens.map((i) => i.preco * i.quantidade)); itens = itens.map((i, k) => ({ ...i, frete: fretes[k] })); }
    }
    const sem = [...new Set(itens.filter((i) => !/^\d{8}$/.test(i.ncm)).map((i) => i.nome))]; if (sem.length) falta.push({ o: 'ncm', produto: itens.find((i) => i.nome === sem[0]).produto_id, texto: `o NCM de ${sem.join(', ')}` });
    const referencia = tipo === 'devolucao' ? banco.um("SELECT chave, teste FROM notas_fiscais WHERE pedido_id = ? AND tipo = 'venda' AND estado = 'autorizada' ORDER BY id DESC LIMIT 1", p.id)?.chave ?? '' : ''; if (tipo === 'devolucao' && !referencia) falta.push({ o: 'venda', texto: 'a nota da venda' });
    return { falta, nota: { tipo, cnpj, de: { nome: l.contato.responsavel || l.nome, fantasia: l.nome, ie, telefone: l.contato.whatsapp.replace(/\D/g, ''), email: l.contato.email, ...o }, fiscal: l.fiscal, referencia, pedido: `${l.regras.prefixo}${p.id}`, entrega: Boolean(p.endereco) && JSON.parse(p.entrega).endereco, quando: doBrasil(agora()).replace(/\.\d+Z$/, '-03:00'), para: { nome: p.nome, email: p.email, documento: p.documento, ...e },
      itens: itens.map((i) => ({ codigo: (i.sku || `${i.produto_id ?? 'P'}-${i.variante_id ?? i.id}`).slice(0, 60), nome: `${i.nome}${i.opcao ? ` ${i.opcao}` : ''}`, ncm: i.ncm, origem: i.origem, preco: i.preco, quantidade: i.quantidade, desconto: i.desconto, frete: i.frete })), pagos: [p.total - faltou.noTotal - servicos > 0 && { meio: p.pagamento, valor: p.total - faltou.noTotal - servicos }, p.credito > 0 && { meio: 'credito', valor: p.credito }].filter(Boolean) } };
  }
  const dizer = (falta) => `Falta ${falta.map((f) => f.texto).join(falta.length > 2 ? ', ' : ' e ')}.`;
  const daTroca = (n) => n.troca_id && banco.um('SELECT * FROM trocas WHERE id = ?', n.troca_id);
  const chaves = (n, para) => { const c = conexoes.pegar(n.conexao); if (!c) throw Object.assign(new Error(`Envie de novo o certificado em Conexões para ${para}.`), { definitivo: true }); return { ...quemAssina(c.segredos, banco.loja(), n.teste), serie: c.segredos.serie ?? '1', proximo: c.segredos.proximo }; };

  /** Põe a nota na fila. Já tem uma viva? Não faz outra. */
  function pedir(pid, { tipo = 'venda', troca = null, sozinha = false } = {}) {
    const p = pedido(pid); const c = quem(p); if (!c) { if (sozinha) return null; throw new Aviso('Envie o certificado A1 da empresa em Configurações, Conexões.', 409); }
    if (tipo === 'venda' && (p.etapa === 'cancelado' || (!p.pago_em && p.pagamento !== 'entrega'))) throw new Aviso('A nota sai depois do pagamento.', 409); const ja = viva(p.id, tipo, troca?.id); if (ja) { if (sozinha) return null; throw new Aviso(ja.estado === 'autorizada' ? 'Este pedido já tem nota.' : 'A nota já está sendo emitida.', 409); }
    const { falta } = preparar(p, tipo, troca, c.id); if (falta.length && !sozinha) throw new Aviso(dizer(falta), 409, { falta });
    banco.faz("DELETE FROM notas_fiscais WHERE pedido_id = ? AND tipo = ? AND COALESCE(troca_id, 0) = ? AND estado = 'falta' AND numero = ''", p.id, tipo, troca?.id ?? 0); const vez = banco.um('SELECT COUNT(*) AS n FROM notas_fiscais WHERE pedido_id = ?', p.id).n + 1;
    const id = Number(banco.faz('INSERT INTO notas_fiscais (pedido_id, troca_id, tipo, conexao, ref, estado, recado, teste, criada_em) VALUES (?,?,?,?,?,?,?,?,?)', p.id, troca?.id ?? null, tipo, c.id, `loja-${p.codigo}-${vez}-${agora().toString(36)}`, falta.length ? 'falta' : 'enviando', falta.length ? dizer(falta) : '', c.teste ? 1 : 0, agora()).lastInsertRowid);
    if (!falta.length) tarefas.por('nota', { id }, { unica: `nota-${id}` }); return id;
  }
  function guardar(id, d) {
    banco.junto(() => {
      const n = uma(id); if (['autorizada', 'cancelada'].includes(n.estado)) return; muda(id, { ...d, estado: 'autorizada', recado: '', assinada: '', autorizada_em: agora() }); const p = pedido(n.pedido_id);
      if (n.tipo === 'venda' && p.etapa === 'cancelado') tarefas.por('cancelar-nota', { id }, { unica: `cancelar-nota-${id}` }); else passo(banco, p.id, n.tipo === 'venda' ? 'nota' : 'nota-volta');
    });
  }
  /** O próximo número da série. Número de nota recusada volta a ser usado: a Receita não aceita buraco na contagem. */
  const reservar = (id, serie, proximo) => banco.junto(() => {
    const n = uma(id); if (n.numero) return n; const livre = banco.um('SELECT id, numero FROM notas_fiscais WHERE livre = 1 AND conexao = ? AND serie = ? AND teste = ? ORDER BY CAST(numero AS INTEGER) LIMIT 1', n.conexao, serie, n.teste); if (livre) muda(livre.id, { livre: 0 });
    const maior = banco.um('SELECT MAX(CAST(numero AS INTEGER)) AS n FROM notas_fiscais WHERE conexao = ? AND serie = ? AND teste = ?', n.conexao, serie, n.teste).n ?? 0; muda(id, { serie, numero: livre?.numero ?? String(Math.max(maior + 1, Number(proximo) || 1)) }); return uma(id);
  });
  const recusar = (id, r) => muda(id, { estado: 'erro', recado: recadoDe(r), assinada: '', chave: '', livre: numeroVolta(r) ? 1 : 0 });

  tarefas.ensinar('nota', async ({ id }) => {
    let n = uma(id); if (!['enviando', 'processando'].includes(n.estado)) return; if (n.conexao === 'demonstracao') { guardar(id, { chave: String(id).padStart(44, '0'), numero: String(id), serie: '1' }); return; }
    let q; let r;
    try {
      q = chaves(n, 'emitir a nota');
      if (!n.assinada) {
        const { falta, nota } = preparar(pedido(n.pedido_id), n.tipo, daTroca(n)); if (falta.length) { muda(id, { estado: 'falta', recado: dizer(falta), livre: n.numero ? 1 : 0 }); return; }
        n = reservar(id, q.serie, q.proximo); r = await sefaz('montar', { ...q, etiquetas: etiquetas(nota, { numero: Number(n.numero), serie: Number(n.serie), teste: Boolean(n.teste) }) }); if (r.recusada) { recusar(id, r); return; }
        // Assinada e guardada antes de sair daqui: se a resposta se perder, a loja pergunta por esta mesma nota e não faz outra.
        muda(id, { assinada: r.xml, chave: r.chave }); n = uma(id); r = null;
      }
    } catch (e) { if (!e?.definitivo || uma(id).assinada) throw e; const x = uma(id); muda(id, { estado: 'erro', recado: e.message, livre: x.numero ? 1 : 0 }); return; }
    const pergunta = () => sefaz('consultar', { ...q, chave: n.chave, xml: n.assinada }); const envia = () => { muda(id, { saiu: 1 }); return sefaz('enviar', { ...q, lote: id, xml: n.assinada }); };
    r = n.saiu ? await pergunta() : await envia(); if (n.saiu && leitura(r) === 'sumiu') r = await envia(); if (String(r.cstat) === '204') r = await pergunta(); const x = leitura(r);
    if (x === 'autorizada') guardar(id, { xml: r.xml, protocolo: r.protocolo }); else if (x === 'erro') recusar(id, r); else if (x === 'processando') { muda(id, { estado: 'processando' }); tarefas.por('nota', { id }, { em: agora() - n.criada_em < 12e4 ? 4000 : 12e4 }); } else throw new Fora('A Sefaz do seu estado está fora do ar. Vou tentar de novo.');
  });
  tarefas.ensinar('cancelar-nota', async ({ id }) => {
    const n = uma(id); if (n.estado !== 'autorizada') return; if (n.conexao === 'demonstracao') { muda(id, { estado: 'cancelada' }); return; }
    const r = await sefaz('cancelar', { ...chaves(n, 'cancelar a nota'), chave: n.chave, protocolo: n.protocolo, xml: n.xml, motivo: 'Pedido cancelado antes da entrega do produto' }); const ja = ['218', '573'].includes(String(r.cstat)); if (!r.evento && !ja) throw leitura(r) === 'fora' ? new Fora('A Sefaz está fora do ar. Vou tentar cancelar de novo.') : new Fora(`A nota não foi cancelada. ${recadoDe(r)}`, { definitivo: true });
    muda(id, { estado: 'cancelada', ...(r.evento ? { xml: r.xml, cancelamento: r.evento } : {}) }); fs.rmSync(path.join(pasta, `${id}.pdf`), { force: true });
  });
  tarefas.ensinar('pular-numero', async ({ id }) => {
    const n = uma(id); if (n.livre !== 1) return; const r = await sefaz('inutilizar', { ...chaves(n, 'avisar o número que ficou sem nota'), serie: n.serie, numero: n.numero, ano: doBrasil(n.criada_em).slice(2, 4), motivo: 'Numero reservado e nao usado por falha na emissao' });
    if (r.xml) banco.junto(() => { muda(id, { livre: 0 }); banco.faz('INSERT INTO notas_puladas (serie, numero, teste, xml, quando) VALUES (?,?,?,?,?)', n.serie, n.numero, n.teste, r.xml, agora()); }); else if (['256', '563', '241'].includes(String(r.cstat))) muda(id, { livre: 0 }); else throw new Fora(recadoDe(r), { definitivo: leitura(r) !== 'fora' });
  });
  const pdf = async (n, qual) => {
    const f = path.join(pasta, qual === 'carta' ? `${n.id}-carta-${n.cartas}.pdf` : `${n.id}.pdf`); if (fs.existsSync(f)) return fs.readFileSync(f); const l = banco.loja(); const o = l.frete.origem;
    const r = await sefaz(qual === 'carta' ? 'carta-pdf' : 'danfe', qual === 'carta' ? { evento: n.carta, emitente: { razao: l.contato.responsavel || l.nome, logradouro: o.rua, numero: o.numero, complemento: o.complemento, bairro: o.bairro, CEP: o.cep.replace(/\D/g, ''), municipio: o.cidade, UF: o.uf, telefone: l.contato.whatsapp, email: l.contato.email } } : { xml: n.xml }); if (!r.pdf) throw new Fora('Não consegui montar o PDF desta nota.');
    fs.mkdirSync(pasta, { recursive: true, mode: 0o700 }); const b = Buffer.from(r.pdf, 'base64'); fs.writeFileSync(f, b, { mode: 0o600 }); return b;
  };
  const claro = async (f) => { try { return await f(); } catch (e) { throw e && 'definitivo' in e ? new Aviso(e.message, 502) : e; } };

  const antes = banco.aoPassar;
  banco.aoPassar = (id, x) => {
    antes?.(id, x); const l = banco.loja(); if (!l) return; const p = pedido(id);
    // Paga na hora: a nota sai com o pagamento. Paga ao receber: sai junto com o pacote, que não pode viajar sem ela.
    const hora = l.fiscal.quando === 'enviado' || ['entrega', 'whatsapp'].includes(p.pagamento) ? 'enviado' : 'pago'; if (l.fiscal.quando !== 'mao' && x === hora && !(p.teste && !conexoes.ligadas('nota').some((c) => c.teste))) { const c = quem(p); if (c && (p.teste || banco.teste || !c.teste)) try { pedir(id, { sozinha: true }); } catch (e) { if (!(e instanceof Aviso)) throw e; console.error(`Nota do pedido ${id}: ${e.message}`); } }
    if (x === 'cancelado') { const n = viva(id, 'venda'); if (n?.estado === 'autorizada' && agora() - n.autorizada_em < DIA) tarefas.por('cancelar-nota', { id: n.id }, { unica: `cancelar-nota-${n.id}` }); }
  };
  const paradas = () => banco.todos(`SELECT n.* FROM notas_fiscais n JOIN pedidos p ON p.id = n.pedido_id WHERE ${PARADA} ORDER BY n.id`); const atual = (pid, tr) => banco.um("SELECT * FROM notas_fiscais WHERE pedido_id = ? AND COALESCE(troca_id, 0) = ? AND tipo = ? ORDER BY id DESC LIMIT 1", pid, tr ?? 0, tr ? 'devolucao' : 'venda'); const trocaDe = (tr) => { if (!tr) return null; const t = banco.um('SELECT * FROM trocas WHERE id = ?', tr); if (!t) throw new Aviso('Essa troca não existe.', 404); return t; };
  const itensDe = (pid, t) => banco.todos(`SELECT i.id, i.produto_id AS produto, i.nome, i.foto, i.fundo, COALESCE(NULLIF(p.ncm, ''), i.ncm) AS ncm, COALESCE(p.categoria, '') AS categoria FROM pedido_itens i LEFT JOIN produtos p ON p.id = i.produto_id WHERE i.pedido_id = ? AND i.servico = 0 AND i.quantidade > i.faltou ${t ? 'AND i.id IN (SELECT item_id FROM troca_itens WHERE troca_id = ?)' : ''} ORDER BY i.id`, pid, ...(t ? [t.id] : []));
  /** Tudo certo, só que sem certificado: fica guardada, pronta para sair. */
  const esperar = (p, tr) => { const n = atual(p.id, tr); if (n && ['falta', 'erro'].includes(n.estado)) muda(n.id, { estado: 'falta', recado: ESPERA_CERTIFICADO }); else banco.faz("INSERT INTO notas_fiscais (pedido_id, troca_id, tipo, conexao, ref, estado, recado, teste, criada_em) VALUES (?,?,?,'sefaz',?,'falta',?,?,?)", p.id, tr ?? null, tr ? 'devolucao' : 'venda', `loja-${p.codigo}-espera-${agora().toString(36)}-${tr ?? 0}`, ESPERA_CERTIFICADO, p.teste, agora()); };
  return {
    /** O que esta nota precisa para sair, com o que já está escrito em cada campo: quem resolve não sai da tela. */
    resolver(pid, tr = null) {
      const p = pedido(pid); const t = trocaDe(tr); const n = atual(p.id, tr); const c = quem(p); const { falta } = preparar(p, tr ? 'devolucao' : 'venda', t, c?.id); const recado = n && ['falta', 'erro'].includes(n.estado) ? n.recado : ''; const l = banco.loja(); const vistos = new Set();
      const itens = itensDe(p.id, t).filter((i) => { const k = i.produto ?? `i${i.id}`; if (vistos.has(k)) return false; vistos.add(k); return true; }).map((i) => ({ ...i, diz: nomeDoNcm(i.ncm), usados: banco.todos("SELECT ncm, COUNT(*) AS n FROM produtos WHERE ncm <> '' AND categoria = ? AND categoria <> '' AND id <> ? GROUP BY ncm ORDER BY n DESC LIMIT 2", i.categoria, i.produto ?? 0).filter((x) => x.ncm !== i.ncm && nomeDoNcm(x.ncm)).map((x) => ({ ...x, nome: nomeDoNcm(x.ncm) })) }));
      return { pedido: p.id, troca: tr, nome: p.nome, telefone: p.telefone, tipo: tr ? 'devolucao' : 'venda', estado: n?.estado ?? 'sem', recado, ligada: Boolean(c), falta, mostra: [...new Set([...falta.map((f) => f.o), ...(n?.estado === 'erro' ? doRecado(recado) : [])])], documento: p.documento, endereco: enderecoDe(p), itens, loja: { cnpj: l.contato.documento, ie: l.frete.ie, origem: l.frete.origem } };
    },
    /** Guarda o que faltava e manda sair. O NCM fica no produto, então destrava junto as outras notas paradas por ele. */
    arrumar(pid, tr, d) {
      const p = pedido(pid); const t = trocaDe(tr); if (t && t.pedido_id !== p.id) throw new Aviso('Essa troca não é deste pedido.', 404); if (t && t.estado !== 'feita') throw new Aviso('A nota da devolução sai quando a troca termina.', 409); const antes = new Map(paradas().map((n) => [n.id, preparar(pedido(n.pedido_id), n.tipo, daTroca(n), n.conexao).falta.length])); const mexidos = new Set();
      const novos = Object.entries(d.ncm && typeof d.ncm === 'object' ? d.ncm : {}).map(([id, v]) => { const x = String(v ?? '').replace(/\D/g, ''); if (x.length !== 8) throw new Aviso('O NCM tem 8 números.'); const i = itensDe(p.id, null).find((y) => y.id === Number(id)); if (!i) throw new Aviso('Esse produto não é deste pedido.'); return { i, x }; });
      this.completar(p.id, d, true); banco.junto(() => { for (const { i, x } of novos) { if (i.produto) { mexidos.add(i.produto); banco.faz('UPDATE produtos SET ncm = ? WHERE id = ?', x, i.produto); } banco.faz('UPDATE pedido_itens SET ncm = ? WHERE pedido_id = ? AND (id = ? OR (produto_id IS NOT NULL AND produto_id = ?))', x, p.id, i.id, i.produto ?? -1); } });
      const q = pedido(pid); const c = quem(q); const { falta } = preparar(q, tr ? 'devolucao' : 'venda', t, c?.id); if (falta.length) throw new Aviso(dizer(falta), 409, { falta });
      const solta = (y, z) => { if (quem(y)) pedir(y.id, { tipo: z ? 'devolucao' : 'venda', troca: z }); else esperar(y, z?.id ?? null); }; if (!tr && (q.etapa === 'cancelado' || (!q.pago_em && q.pagamento !== 'entrega'))) throw new Aviso('A nota sai depois do pagamento.', 409); if (['enviando', 'processando', 'autorizada'].includes(atual(p.id, tr)?.estado)) throw new Aviso('Esse pedido já tem nota.', 409); solta(q, t); let tambem = 0;
      for (const n of paradas()) {
        if (!antes.has(n.id) || n.recado === ESPERA_CERTIFICADO || (n.pedido_id === p.id && (n.troca_id ?? null) === (tr ?? null))) continue; const y = pedido(n.pedido_id); const z = daTroca(n) || null; if (preparar(y, n.tipo, z, n.conexao).falta.length) continue;
        const era = n.estado === 'falta' ? antes.get(n.id) > 0 : doRecado(n.recado).join() === 'ncm' && itensDe(y.id, z).some((i) => mexidos.has(i.produto)); if (!era) continue; try { solta(y, z); tambem += 1; } catch (e) { if (!(e instanceof Aviso)) throw e; }
      }
      return { saiu: Boolean(c), tambem };
    },
    /** Várias de uma vez: as vendas sem nota, ou as que só esperavam o certificado. O que ainda falta vai para "Para resolver". */
    emitir(quais) {
      if (!conexoes.ligadas('nota').length) throw new Aviso('Envie o certificado A1 da empresa em Configurações, Conexões.', 409); let foram = 0; let faltam = 0;
      const l = quais === 'certificado' ? paradas().filter((n) => n.recado === ESPERA_CERTIFICADO).map((n) => [n.pedido_id, n.tipo, daTroca(n) || null]) : banco.todos(`SELECT p.id FROM pedidos p WHERE ${semNotaSql(banco.loja(), agora())} ORDER BY p.pago_em, p.id LIMIT 2000`).map((p) => [p.id, 'venda', null]);
      for (const [id, tipo, troca] of l) try { const n = pedir(id, { tipo, troca, sozinha: true }); if (n && uma(n).estado === 'enviando') foram += 1; else if (n) faltam += 1; } catch (e) { if (!(e instanceof Aviso)) throw e; faltam += 1; } return { foram, faltam };
    },
    pedir, preparar(id) { const p = pedido(id); return preparar(p, 'venda', null, quem(p)?.id).falta; },
    /** A troca terminou: a nota do que voltou. */
    devolver(troca, sozinha = false) { const t = banco.um('SELECT * FROM trocas WHERE id = ?', troca); if (!t) throw new Aviso('Essa troca não existe.', 404); if (sozinha && (banco.loja().fiscal.quando === 'mao' || !viva(t.pedido_id, 'venda'))) return null; if (t.estado !== 'feita') throw new Aviso('A nota da devolução sai quando a troca termina.', 409); return pedir(t.pedido_id, { tipo: 'devolucao', troca: t, sozinha }); },
    completar(pid, d, porCima = false) { const p = pedido(pid); banco.junto(() => { if (d.documento && (porCima || !p.documento)) banco.faz('UPDATE pedidos SET documento = ? WHERE id = ?', documentoLimpo(d.documento), p.id); const e = enderecoDe(p); if (d.endereco && (porCima || !inteiro(e))) banco.faz('UPDATE pedidos SET endereco_nota = ? WHERE id = ?', JSON.stringify(enderecoLimpo(d.endereco)), p.id); }); },
    cancelar(id) { const n = uma(id); if (n.estado !== 'autorizada') throw new Aviso('Só dá para cancelar nota autorizada.', 409); if (n.tipo === 'venda' && ['enviado', 'entregue'].includes(pedido(n.pedido_id).etapa)) throw new Aviso('O produto já saiu. Para desfazer, use a nota de devolução.', 409); if (agora() - n.autorizada_em >= DIA) throw new Aviso('Passou de 24 horas, e a Receita não cancela mais.', 409); if (!tarefas.por('cancelar-nota', { id }, { unica: `cancelar-nota-${id}` })) throw new Aviso('O cancelamento já foi pedido.', 409); },
    /** O arquivo para baixar. `codigo`: quem pede é o cliente, pelo link do pedido dele. */
    async arquivo(id, tipo, codigo = null) {
      const n = uma(id); const p = pedido(n.pedido_id); if (codigo !== null && (p.codigo !== codigo || n.estado !== 'autorizada')) throw new Aviso('Essa nota não existe.', 404); if (!['autorizada', 'cancelada'].includes(n.estado)) throw new Aviso('Esta nota ainda não saiu.', 409);
      if (n.conexao === 'demonstracao') return { tipo: 'html', corpo: demonstracao(n, p) };
      if (!n.xml || (tipo === 'carta' && !n.carta)) throw new Aviso('Esse arquivo não existe.', 404); if (tipo === 'xml') return { tipo, corpo: n.xml, nome: `${n.chave}-nfe.xml` }; return { tipo: 'pdf', corpo: await claro(() => pdf(n, tipo)), nome: tipo === 'carta' ? `carta-da-nota-${n.numero}.pdf` : `nota-${n.numero}.pdf` };
    },
    /** Carta de correção: a mais nova vale no lugar das outras. A resposta se perdeu? A Sefaz diz que aquela vez já existe, e esta vai na próxima. */
    async corrigir(id, dito) {
      const n = uma(id); if (n.estado !== 'autorizada' || n.conexao === 'demonstracao') throw new Aviso('Só dá para corrigir nota autorizada.', 409); if (agora() - n.autorizada_em >= 30 * DIA) throw new Aviso('Passou de 30 dias, e a Receita não aceita mais correção.', 409); const t = texto(dito, 1000, 'O que corrigir'); if (t.length < 15) throw new Aviso('Explique em pelo menos 15 letras.'); if (Buffer.byteLength(t) > 1000) throw new Aviso('O texto ficou grande demais. Encurte um pouco.');
      for (let vez = n.cartas + 1; vez <= 20; vez += 1) {
        const r = await claro(() => sefaz('carta', { ...chaves(n, 'corrigir a nota'), chave: n.chave, texto: t, vez })); if (r.evento) { muda(id, { carta: r.evento, carta_texto: t, cartas: vez }); return; } if (String(r.cstat) === '573') { muda(id, { cartas: vez }); continue; }
        throw new Aviso(leitura(r) === 'fora' ? 'A Sefaz está fora do ar agora. Tente daqui a pouco.' : recadoDe(r), 502);
      }
      throw new Aviso('Esta nota já tem 20 correções, que é o máximo.', 409);
    },
    /** De hora em hora: número que ficou sem nota no mês passado é avisado à Receita. O maior de todos não é buraco: a próxima nota usa ele. */
    acertar() {
      const mes = doBrasil(agora()).slice(0, 7); if (!conexoes.ligadas('nota').length) return;
      for (const n of banco.todos("SELECT * FROM notas_fiscais n WHERE livre = 1 AND teste = 0 AND EXISTS (SELECT 1 FROM notas_fiscais m WHERE m.conexao = n.conexao AND m.serie = n.serie AND m.teste = 0 AND m.livre = 0 AND CAST(m.numero AS INTEGER) > CAST(n.numero AS INTEGER))")) if (doBrasil(n.criada_em).slice(0, 7) < mes) tarefas.por('pular-numero', { id: n.id }, { unica: `pular-numero-${n.id}` });
    },
    /** Os meses que têm nota de verdade, para baixar tudo de uma vez e mandar ao contador. */
    meses: () => { const m = new Map(); for (const n of banco.todos("SELECT estado, tipo, autorizada_em AS t, xml FROM notas_fiscais WHERE xml != '' AND teste = 0 ORDER BY autorizada_em DESC")) { const k = doBrasil(n.t).slice(0, 7); const x = m.get(k) ?? { mes: k, notas: 0, canceladas: 0, vendido: 0 }; if (n.estado !== 'cancelada' && n.tipo === 'venda') x.vendido += valorDaNota(n.xml); x[n.estado === 'cancelada' ? 'canceladas' : 'notas'] += 1; m.set(k, x); } return [...m.values()]; },
    pacote(mes) {
      const deste = (t) => doBrasil(t).startsWith(mes); const l = [];
      for (const n of banco.todos("SELECT * FROM notas_fiscais WHERE xml != '' AND teste = 0 ORDER BY id").filter((x) => deste(x.autorizada_em))) { l.push([`${n.estado === 'cancelada' ? 'canceladas/' : 'notas/'}${n.chave}-nfe.xml`, n.xml]); if (n.cancelamento) l.push([`canceladas/${n.chave}-cancelamento.xml`, n.cancelamento]); if (n.carta) l.push([`correcoes/${n.chave}-correcao-${n.cartas}.xml`, n.carta]); }
      for (const x of banco.todos('SELECT * FROM notas_puladas WHERE teste = 0').filter((y) => deste(y.quando))) l.push([`numeros-sem-nota/serie-${x.serie}-numero-${x.numero}.xml`, x.xml]); if (!l.length) throw new Aviso('Esse mês não tem nota.', 404); return { tipo: 'zip', corpo: compactar(l), nome: `notas-${mes}.zip` };
    },
  };
  function demonstracao(n, p) {
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`); const d = (c) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); const l = banco.loja(); const { nota } = preparar(p, n.tipo, n.troca_id && banco.um('SELECT * FROM trocas WHERE id = ?', n.troca_id));
    return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Nota de demonstração</title><style>body{margin:0;background:#eee;font:15px/1.5 system-ui;color:#111}main{box-sizing:border-box;max-width:190mm;margin:20px auto;background:#fff;padding:12mm}h1{margin:0;font-size:26px}table{width:100%;border-collapse:collapse;margin:8mm 0}td,th{text-align:left;padding:8px 4px;border-bottom:1px solid #ccc}td:last-child,th:last-child{text-align:right}</style><main><h1>${n.tipo === 'venda' ? 'Nota de venda' : 'Nota de devolução'} ${esc(n.numero)}</h1><p><b>Demonstração, sem valor fiscal</b></p><p>${esc(l.contato.responsavel || l.nome)}<br>${esc(p.nome)}, pedido ${esc(l.regras.prefixo)}${p.id}</p><table><tr><th>Produto</th><th>NCM</th><th>Quantidade</th><th>Valor</th></tr>${nota.itens.map((i) => `<tr><td>${esc(i.nome)}</td><td>${esc(i.ncm || '—')}</td><td>${i.quantidade}</td><td>${d(i.preco * i.quantidade - i.desconto + i.frete)}</td></tr>`).join('')}</table></main></html>`;
  }
}
