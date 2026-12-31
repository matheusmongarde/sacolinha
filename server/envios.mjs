import crypto from 'node:crypto';
import { noMapa } from '../compartilhado/frete.mjs';
import { ondeFica } from './cidades.mjs';
import { Aviso, texto } from './erro.mjs';
import { CSS, desenhar, folha } from './etiqueta.mjs';
import { chaveDaNota } from './notas.mjs';
import { andarPedido, passo } from './pedidos.mjs';

const CODIGO = /^[A-Z0-9-]{8,40}$/;
const VIVO = "e.estado <> 'cancelada'";
/** Falha de quem está lá fora vira um aviso que o dono lê. */
const fora = async (f) => { try { return await f(); } catch (e) { throw 'definitivo' in e ? new Aviso(e.message, 502) : e; } };

/** Etiqueta, postagem e o caminho do pacote. Cada passo da compra fica gravado antes do próximo: se a internet cair no meio, continua de onde parou. */
export function criarEnvios(banco, conexoes, fretes, tarefas, { buscar, agora = Date.now } = {}) {
  const ocupados = new Set();
  const travar = async (id, f) => { if (ocupados.has(id)) throw new Aviso('Já estou cuidando desta etiqueta. Espere um instante.', 409); ocupados.add(id); try { return await f(); } finally { ocupados.delete(id); } };
  const doPedido = (id) => banco.todos(`SELECT * FROM envios e WHERE pedido_id = ? AND ${VIVO} ORDER BY id`, id);
  const pedido = (n) => { const p = banco.um('SELECT * FROM pedidos WHERE id = ?', n); if (!p) throw new Aviso('Esse pedido não existe.', 404); return p; };
  const muda = (id, d) => { const k = Object.keys(d); banco.faz(`UPDATE envios SET ${k.map((x) => `${x} = ?`).join(', ')} WHERE id = ?`, ...Object.values(d), id); };
  const transporte = (id) => { const c = conexoes.pegar(id); if (!c) throw new Aviso('A transportadora desta etiqueta foi desconectada. Conecte de novo.', 409); return c; };
  const pronto = (p) => p.etapa === 'novo' && (p.pago_em || ['entrega', 'whatsapp'].includes(p.pagamento));
  const deTeste = (p) => JSON.parse(p.entrega).servico?.conexao === 'demonstracao';
  const umaFolha = (cru, { contato = true, valores = true } = {}) => { const p = { ...cru, ...(contato ? {} : { telefone: '' }) }; return desenhar(p, banco.loja(), doPedido(p.id).find((e) => e.estado === 'pronta'), banco.todos('SELECT nome, opcao, quantidade - faltou AS quantidade FROM pedido_itens WHERE pedido_id = ? AND quantidade > faltou ORDER BY id', p.id), valores); }; const transporteNome = (id) => conexoes.pegar(doPedido(id).find((e) => e.estado === 'pronta').conexao)?.nome ?? 'transportadora';
  const rastreio = (id) => { const c = [...new Set(doPedido(id).map((e) => e.rastreio).filter(Boolean))]; if (c.length) banco.faz('UPDATE pedidos SET rastreio = ? WHERE id = ?', c.join(', ').slice(0, 200), id); };
  const evento = (id, { quando, texto: t, cidade = '', uf = '', mao = 0 }) => banco.faz('INSERT INTO rastros (pedido_id, quando, texto, cidade, uf, mao) VALUES (?,?,?,?,?,?) ON CONFLICT DO NOTHING', id, quando, String(t).slice(0, 300), cidade, uf, mao);
  const itensDe = (id) => banco.todos('SELECT COALESCE(variante_id, -id) AS id, produto_id AS produto, nome, opcao, preco, quantidade FROM pedido_itens WHERE pedido_id = ? ORDER BY id', id);

  async function cotar(p) {
    if (!p.endereco) throw new Aviso('Este pedido não precisa de etiqueta.', 409); const l = banco.loja(); const c = deTeste(p) ? { ...fretes.quem(true) } : conexoes.ligadas('frete')[0]; if (!c) throw new Aviso('Conecte uma transportadora em Configurações, Conexões.', 409);
    if (c.id !== 'demonstracao' && !l.frete.origem.cep) throw new Aviso('Diga de onde você envia em Configurações, Entrega.', 409);
    const para = JSON.parse(p.endereco); if (!para.cep || !para.numero || !para.bairro || !para.uf) throw new Aviso('Complete o endereço do pedido (CEP, número, bairro e estado) para fazer a etiqueta.', 409);
    const r = await fretes.perguntar(c, para.cep, itensDe(p.id)); if (r.falhou) throw new Aviso(r.erro, 502); return { c, lista: r.lista };
  }

  const api = {
    /** As etiquetas que dá para comprar para este pedido, com a que o cliente escolheu na frente. */
    async opcoes(n) {
      const p = pedido(n); const { c, lista } = await cotar(p); const s = JSON.parse(p.entrega).servico; const l = lista.map((x) => ({ id: x.id, nome: fretes.nomeDe(x), preco: x.preco, dias: x.dias, escolhida: s?.conexao === c.id && s.id === x.id, pacotes: x.pacotes.length })).sort((a, b) => Number(b.escolhida) - Number(a.escolhida) || a.preco - b.preco);
      return { cobrado: p.frete, conexao: c.nome, opcoes: l };
    },
    comprar: (n, { servico, visto, nota }) => travar(n, async () => {
      const p = pedido(n); if (!pronto(p)) throw new Aviso('Este pedido ainda não pode ser enviado.', 409); const chave = String(nota || chaveDaNota(banco, p.id)).replace(/\D/g, ''); if (chave && chave.length !== 44) throw new Aviso('A chave da nota tem 44 números.');
      let feitos = doPedido(p.id).filter((e) => e.estado !== 'fora'); if (feitos.some((e) => e.estado === 'pronta')) throw new Aviso('Este pedido já tem etiqueta.', 409);
      if (feitos.length) {
        // Uma tentativa parou no meio. Antes de qualquer coisa: ela chegou a ser paga?
        const c = transporte(feitos[0].conexao); const s = await fora(() => c.situacao(c.segredos, feitos.map((e) => e.externo), { buscar }));
        const pagas = feitos.filter((e) => s[e.externo]?.pago && !s[e.externo].cancelado); for (const e of feitos) if (pagas.includes(e)) muda(e.id, { estado: 'paga' }); else muda(e.id, { estado: 'cancelada', erro: 'Refeita' });
        feitos = pagas;
      }
      if (!feitos.length) {
        const { c, lista } = await cotar(p); const x = lista.find((y) => y.id === String(servico)); if (!x) throw new Aviso('Essa entrega não está mais disponível para este CEP. Escolha outra.', 409, { mudou: true });
        if (!Number.isInteger(visto) || x.preco > visto) throw new Aviso('O preço da etiqueta mudou. Confira e compre de novo.', 409, { mudou: true });
        const l = banco.loja(); const itens = itensDe(p.id); const nome = fretes.nomeDe(x);
        if (c.id === 'demonstracao') { const codigo = `DEMO${String(p.id).padStart(8, '0')}`; banco.junto(() => { banco.faz("INSERT INTO envios (pedido_id, conexao, servico, nome, externo, preco, estado, rastreio, criado_em) VALUES (?,?,?,?,?,?,'pronta',?,?)", p.id, c.id, x.id, nome, codigo, x.preco, codigo, agora()); rastreio(p.id); }); return; }
        const o = l.frete.origem; const doc = l.contato.documento.toUpperCase().replace(/[^0-9A-Z]/g, ''); const falta = [[l.contato.responsavel || l.nome, 'nome'], [doc, 'CPF ou CNPJ'], [l.contato.whatsapp, 'WhatsApp']].filter(([v]) => !v).map(([, k]) => k); if (falta.length) throw new Aviso(`Falta para a etiqueta: ${falta.join(', ')}. Preencha em Dados da loja.`, 409); if (!o.rua || !o.numero || !o.cidade) throw new Aviso('Complete o endereço de onde você envia em Configurações, Entrega.', 409);
        if (!p.documento) throw new Aviso('A transportadora pede o CPF do cliente, e este pedido está sem. Peça para ele e escreva aqui.', 409, { documento: true });
        const de = { nome: l.contato.responsavel || l.nome, telefone: l.contato.whatsapp, email: l.contato.email || c.segredos.email, documento: doc, ie: l.frete.ie, ...o }; const para = { nome: p.nome, telefone: p.telefone, email: p.email, documento: p.documento, ...JSON.parse(p.endereco) };
        const total = itens.reduce((s, i) => s + i.preco * i.quantidade, 0);
        for (const k of x.pacotes) {
          const dentro = k.itens.length ? k.itens.flatMap((i) => { const y = itens.find((z) => String(z.id) === i.id); return y ? [{ nome: `${y.nome}${y.opcao ? ` ${y.opcao}` : ''}`, preco: y.preco, quantidade: i.quantidade }] : []; }) : itens; const valor = k.valor || (x.pacotes.length === 1 ? total : dentro.reduce((s, i) => s + i.preco * i.quantidade, 0));
          const r = await fora(() => c.reservar(c.segredos, { servico: x.id, de, para, pacote: { ...k, valor }, itens: dentro, nota: chave, numero: `${l.regras.prefixo}${p.id}` }, { buscar }));
          banco.faz("INSERT INTO envios (pedido_id, conexao, servico, nome, externo, preco, estado, criado_em) VALUES (?,?,?,?,?,?,'carrinho',?)", p.id, c.id, x.id, nome, r.externo, r.preco || x.preco, agora());
        }
        feitos = doPedido(p.id).filter((e) => e.estado === 'carrinho'); const soma = feitos.reduce((s, e) => s + e.preco, 0); if (soma > visto) { for (const e of feitos) muda(e.id, { estado: 'cancelada', erro: 'O preço mudou' }); throw new Aviso('O preço da etiqueta mudou. Confira e compre de novo.', 409, { mudou: true }); }
      }
      const c = transporte(feitos[0].conexao); const ids = feitos.map((e) => e.externo); const anota = async (f) => { try { await f(); } catch (e) { for (const x of feitos) muda(x.id, { erro: String(e.message).slice(0, 300) }); throw e; } };
      const desistiu = () => { if (pronto(pedido(p.id))) return; for (const e of doPedido(p.id).filter((x) => x.estado === 'carrinho')) muda(e.id, { estado: 'cancelada', erro: 'O pedido foi cancelado' }); api.soltar(p.id); throw new Aviso('O pedido foi cancelado enquanto a etiqueta era feita. Se ela chegou a ser paga, o valor volta para a carteira.', 409); };
      desistiu(); if (feitos.some((e) => e.estado === 'carrinho')) { await anota(() => fora(() => c.pagar(c.segredos, ids, { buscar }))); for (const e of feitos) muda(e.id, { estado: 'paga', erro: '' }); desistiu(); }
      await anota(() => fora(() => c.gerar(c.segredos, ids, { buscar }))); for (const e of feitos) muda(e.id, { estado: 'pronta', erro: '' });
    }),
    async imprimir(ns) {
      const l = ns.map((n) => ({ p: pedido(n), e: doPedido(n).filter((e) => e.estado === 'pronta') })); if (!l.length) throw new Aviso('Escolha pelo menos um pedido.'); if (l.some(({ p, e }) => !e.length && JSON.parse(p.entrega).servico)) throw new Aviso('Compre a etiqueta antes de imprimir.', 409);
      const reais = l.flatMap((x) => x.e).filter((e) => e.conexao !== 'demonstracao'); if (!reais.length) return `/api/painel/etiquetas/papel?pedidos=${ns.join(',')}`; if (l.some((x) => !x.e.some((e) => reais.includes(e)))) throw new Aviso('Imprima as da transportadora separadas das suas.', 409);
      const c = transporte(reais[0].conexao); return fora(() => c.imprimir(c.segredos, reais.filter((e) => e.conexao === c.id).map((e) => e.externo), { buscar }));
    },
    cancelar: (n) => travar(n, async () => { for (const e of doPedido(n).filter((x) => ['paga', 'pronta', 'carrinho'].includes(x.estado))) { if (e.conexao !== 'demonstracao' && e.estado !== 'carrinho') { const c = transporte(e.conexao); await fora(() => c.cancelar(c.segredos, e.externo, { buscar })); } muda(e.id, { estado: 'cancelada', erro: '' }); } banco.faz("UPDATE pedidos SET rastreio = '' WHERE id = ? AND etapa = 'novo'", n); }),
    /** O pedido foi cancelado: a etiqueta que não saiu volta para a carteira. */
    soltar(n) { if (doPedido(n).some((e) => ['paga', 'pronta'].includes(e.estado) && e.conexao !== 'demonstracao')) tarefas.por('cancelar-etiqueta', { id: n }, { unica: `etiqueta-${n}-${agora()}` }); },
    /** Código que o dono escreveu, de um pacote que ele postou sozinho. */
    porFora(n, codigo) { const p = pedido(n); const c = String(codigo ?? '').trim().toUpperCase().replace(/\s/g, ''); if (!p.endereco || !CODIGO.test(c) || doPedido(p.id).some((e) => e.rastreio === c)) return; banco.junto(() => { banco.faz("UPDATE envios SET estado = 'cancelada' WHERE pedido_id = ? AND estado = 'fora'", p.id); banco.faz("INSERT INTO envios (pedido_id, conexao, nome, estado, rastreio, criado_em) VALUES (?, 'fora', ?, 'fora', ?, ?)", p.id, JSON.parse(p.entrega).nome, c, agora()); }); },
    postar(ns) { let foi = 0; for (const n of ns) { const p = pedido(n); if (!pronto(p)) continue; andarPedido(banco, n, 'enviado'); foi += 1; } if (!foi) throw new Aviso('Nenhum destes pedidos está pronto para sair.', 409); return foi; },
    /** Um passo escrito pelo dono: serve para motoboy e para quem não tem rastreio. */
    anotar(n, d) { const p = pedido(n); if (!p.endereco) throw new Aviso('Este pedido é de retirada.', 409); const cidade = texto(d.cidade, 80, 'Cidade', true); const uf = texto(d.uf, 2, 'Estado', true).toUpperCase(); if (!ondeFica(cidade, uf)) throw new Aviso('Não achei essa cidade. Confira o nome e o estado.'); evento(p.id, { quando: agora(), texto: texto(d.texto, 200, 'O que aconteceu') || 'Passou por aqui', cidade, uf, mao: 1 }); },
    /** O pacote travou: guarda o motivo e o pedido sobe para o topo da fila. Sem motivo, resolveu. */
    problema(n, motivo) {
      const p = pedido(n); if (p.etapa !== 'enviado' || !p.endereco) throw new Aviso('Só dá para marcar problema em pacote que está a caminho.', 409); const t = motivo === null ? '' : texto(motivo, 200, 'O que aconteceu', true);
      banco.junto(() => { if (!doPedido(p.id).length) banco.faz("INSERT INTO envios (pedido_id, conexao, nome, estado, criado_em) VALUES (?, 'fora', ?, 'fora', ?)", p.id, JSON.parse(p.entrega).nome, agora()); banco.faz(`UPDATE envios AS e SET fase = ?, erro = ? WHERE pedido_id = ? AND ${VIVO}`, t ? 'problema' : 'andando', t, p.id); passo(banco, p.id, t ? 'problema' : 'resolvido'); });
    },
    tirar(n, id) { banco.faz('DELETE FROM rastros WHERE id = ? AND pedido_id = ? AND mao = 1', id, n); },
    /** Faz o pacote de mentira andar uma cidade por vez, para o dono ver o mapa se mexer. */
    simular(n) {
      const p = pedido(n); if (!deTeste(p)) throw new Aviso('Só dá para simular num pedido de demonstração.', 409); if (p.etapa !== 'enviado') throw new Aviso('Marque como postado primeiro.', 409); const o = api.origem(); const e = JSON.parse(p.endereco); const a = o && ondeFica(o.cidade, o.uf); const z = ondeFica(e.cidade, e.uf); if (!a || !z) throw new Aviso('Não achei a cidade do pedido no mapa.', 409);
      const POLOS = [['Cajamar', 'SP'], ['Campinas', 'SP'], ['Ribeirão Preto', 'SP'], ['Curitiba', 'PR'], ['Joinville', 'SC'], ['Porto Alegre', 'RS'], ['Rio de Janeiro', 'RJ'], ['Belo Horizonte', 'MG'], ['Montes Claros', 'MG'], ['Vitória da Conquista', 'BA'], ['Salvador', 'BA'], ['Aracaju', 'SE'], ['Recife', 'PE'], ['Fortaleza', 'CE'], ['Teresina', 'PI'], ['Goiânia', 'GO'], ['Brasília', 'DF'], ['Cuiabá', 'MT'], ['Campo Grande', 'MS'], ['Palmas', 'TO'], ['Belém', 'PA'], ['Manaus', 'AM'], ['Porto Velho', 'RO']];
      const d = (x, y) => Math.hypot(x[0] - y[0], x[1] - y[1]); const inteiro = d(a, z); const rota = POLOS.map(([c, u]) => ({ c, u, l: ondeFica(c, u) })).filter((x) => d(a, x.l) > 0.4 && d(x.l, z) > 0.4 && d(a, x.l) + d(x.l, z) < inteiro * 1.12 + 0.3).sort((x, y) => d(a, x.l) - d(a, y.l)).filter((x, i, l) => i === 0 || d(l[i - 1].l, x.l) > inteiro * 0.16).slice(0, 4);
      const passos = [{ texto: 'Objeto postado', cidade: o.cidade, uf: o.uf }, ...rota.map((x) => ({ texto: 'Em transferência, chegou à unidade', cidade: x.c, uf: x.u })), { texto: 'Chegou à cidade de entrega', cidade: e.cidade, uf: e.uf }, { texto: 'Saiu para entrega', cidade: e.cidade, uf: e.uf, fase: 'chegando' }, { texto: 'Entregue', cidade: e.cidade, uf: e.uf, fase: 'entregue' }];
      const ja = banco.um('SELECT COUNT(*) AS n FROM rastros WHERE pedido_id = ? AND mao = 0', p.id).n; const x = passos[ja]; if (!x) return; evento(p.id, { ...x, quando: agora() }); if (x.fase) api.fase(p.id, x.fase);
    },
    fase(id, f) {
      const antes = banco.um("SELECT 1 FROM envios WHERE pedido_id = ? AND fase = 'chegando'", id); banco.junto(() => { const p = banco.um('SELECT etapa FROM pedidos WHERE id = ?', id); banco.faz(`UPDATE envios AS e SET fase = ? WHERE pedido_id = ? AND ${VIVO}`, f, id); if (f === 'chegando' && !antes && p.etapa === 'enviado') passo(banco, id, 'chegando'); });
      if (f !== 'entregue') return; const p = pedido(id); if (p.etapa === 'enviado' && p.pago_em) andarPedido(banco, id, 'entregue');
    },
    origem() { const o = banco.loja().frete.origem; return o.cidade && o.uf ? { cidade: o.cidade, uf: o.uf } : conexoes.ligadas('frete').length ? null : { cidade: 'São Paulo', uf: 'SP' }; },

    /** Pergunta lá fora como estão os pacotes. Um pedido por vez pode falhar sem parar os outros. */
    async acompanhar({ ja = false } = {}) {
      // No ambiente de teste o pacote sai e chega em meia hora: lá a loja pergunta mais vezes.
      const testes = conexoes.ligadas('frete').filter((c) => c.teste).map((c) => c.id); const vez = testes.length ? `CASE WHEN e.conexao IN (${testes.map(() => '?').join(', ')}) THEN ${agora() - 24e4} ELSE ${agora() - 18e5} END` : agora() - 18e5;
      const l = banco.todos(`SELECT e.*, p.etapa, p.pago_em, p.pagamento FROM envios e JOIN pedidos p ON p.id = e.pedido_id WHERE e.estado IN ('pronta', 'fora') AND e.conexao <> 'demonstracao' AND p.etapa IN ('novo', 'enviado') AND e.conferido_em < ${ja ? agora() : vez} AND e.criado_em > ? ORDER BY e.conferido_em LIMIT 120`, ...(ja ? [] : testes), agora() - 120 * 864e5); if (!l.length) return;
      for (const e of l) muda(e.id, { conferido_em: agora() }); const avisa = (e) => { if (!('definitivo' in e) && !(e instanceof Aviso)) throw e; console.error(`Rastreio: ${e.message}`); };
      for (const id of new Set(l.map((e) => e.conexao).filter((x) => x !== 'fora'))) {
        const c = conexoes.pegar(id); if (!c) continue; const meus = l.filter((e) => e.conexao === id);
        try {
          const s = await c.situacao(c.segredos, meus.map((e) => e.externo), { buscar });
          for (const e of meus) {
            const x = s[e.externo]; if (!x) continue; if (x.rastreio && x.rastreio !== e.rastreio) { muda(e.id, { rastreio: x.rastreio, acompanha: 0 }); e.rastreio = x.rastreio; e.acompanha = 0; rastreio(e.pedido_id); }
            if (x.cancelado && !x.postado) { muda(e.id, { estado: 'cancelada', erro: 'Cancelada ou vencida na transportadora' }); continue; }
            const p = pedido(e.pedido_id); const o = api.origem(); if ((x.postado || x.entregue) && !e.fase) { muda(e.id, { fase: 'postado' }); evento(p.id, { quando: agora(), texto: 'Postado', cidade: o?.cidade ?? '', uf: o?.uf ?? '' }); } if ((x.postado || x.entregue) && pronto(p)) andarPedido(banco, p.id, 'enviado');
            if (x.entregue) { const fim = JSON.parse(p.endereco); muda(e.id, { fase: 'entregue' }); evento(p.id, { quando: agora(), texto: 'Entregue', cidade: fim.cidade, uf: fim.uf }); if (doPedido(p.id).every((y) => y.fase === 'entregue')) api.fase(p.id, 'entregue'); }
          }
        } catch (e) { avisa(e); }
      }
    },

    /** O caminho para desenhar no mapa. Só cidades: nenhum endereço. */
    rastro(p) {
      if (!p.endereco || !['enviado', 'entregue'].includes(p.etapa)) return null; const o = api.origem(); const e = JSON.parse(p.endereco); const ponto = (c, u) => { const l = ondeFica(c, u); return l ? noMapa(l) : null; }; const saiu = banco.um("SELECT quando FROM pedido_passos WHERE pedido_id = ? AND passo = 'enviado' ORDER BY id DESC LIMIT 1", p.id)?.quando ?? p.criado_em;
      const passos = banco.todos('SELECT id, quando, texto, cidade, uf, mao FROM rastros WHERE pedido_id = ? ORDER BY quando, id', p.id).map((x) => ({ ...x, mao: Boolean(x.mao), ponto: ponto(x.cidade, x.uf) }));
      if (!passos.length || passos[0].quando > saiu) passos.unshift({ id: 0, quando: saiu, texto: 'Saiu da loja', cidade: o?.cidade ?? '', uf: o?.uf ?? '', mao: false, ponto: o ? ponto(o.cidade, o.uf) : null });
      const fases = doPedido(p.id).map((x) => x.fase); const fase = p.etapa === 'entregue' ? 'entregue' : ['problema', 'retirar', 'chegando'].find((f) => fases.includes(f)) ?? 'andando';
      return { fase, destino: { cidade: e.cidade, uf: e.uf, ponto: ponto(e.cidade, e.uf) }, passos };
    },
    doPedido: (id) => doPedido(id).map((e) => ({ id: e.id, conexao: e.conexao, nome: e.nome, preco: e.preco, estado: e.estado, rastreio: e.rastreio, fase: e.fase, erro: e.erro })),
    /** As folhas que a própria loja imprime: motoboy, balcão, quem posta por conta própria e a demonstração. */
    async papel(ns, ve) { return folha(await Promise.all(ns.map((n) => umaFolha(pedido(n), ve)))); },
    async previa(n, ve) { const p = pedido(n); return { html: `<style>${CSS}</style>${await umaFolha(p, ve)}`, oficial: doPedido(p.id).find((e) => e.estado === 'pronta' && e.conexao !== 'demonstracao') ? transporteNome(p.id) : null }; },
  };
  tarefas.ensinar('cancelar-etiqueta', async ({ id }) => { try { await api.cancelar(id); } catch (e) { if (e instanceof Aviso && e.status === 502) throw Object.assign(new Error(e.message), { definitivo: /não cancelou/.test(e.message) }); throw e; } });
  return api;
}
