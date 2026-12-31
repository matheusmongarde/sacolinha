import { regraClube } from '../compartilhado/clube.mjs';
import { atende, cepLimpo, comRegras, quaseGratis, ufDoCep } from '../compartilhado/frete.mjs';
import { contaJunto } from '../compartilhado/junto.mjs';
import { promessa } from '../compartilhado/prazo.mjs';
import { campanhaDe, precoDe, vestir } from './campanhas.mjs';
import { juntosDe } from './juntos.mjs';
import { ondeFica } from './cidades.mjs';
import { Aviso } from './erro.mjs';

const km = (a, b) => { const r = Math.PI / 180; const x = Math.sin(((b[0] - a[0]) * r) / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(((b[1] - a[1]) * r) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const CAPITAL = { AC: 'Rio Branco', AL: 'Maceió', AP: 'Macapá', AM: 'Manaus', BA: 'Salvador', CE: 'Fortaleza', DF: 'Brasília', ES: 'Vitória', GO: 'Goiânia', MA: 'São Luís', MT: 'Cuiabá', MS: 'Campo Grande', MG: 'Belo Horizonte', PA: 'Belém', PB: 'João Pessoa', PR: 'Curitiba', PE: 'Recife', PI: 'Teresina', RJ: 'Rio de Janeiro', RN: 'Natal', RS: 'Porto Alegre', RO: 'Porto Velho', RR: 'Boa Vista', SC: 'Florianópolis', SP: 'São Paulo', SE: 'Aracaju', TO: 'Palmas' };
export function cotaDeMentira({ de, para, itens }) {
  const onde = (cep) => { const u = ufDoCep(cep); return ondeFica(CAPITAL[u], u) ?? [-23.6, -46.6]; }; const d = km(onde(de), onde(para)); const peso = itens.reduce((t, i) => t + i.peso * i.quantidade, 0) / 1000; const pacotes = [{ altura: 10, largura: 20, comprimento: 25, peso: Math.round(peso * 1000), valor: 0, itens: itens.map((i) => ({ id: String(i.id), quantidade: i.quantidade })) }];
  return [{ id: 'eco', nome: 'Econômico', preco: Math.round(1590 + d * 0.9 + peso * 250), dias: 3 + Math.round(d / 450) }, { id: 'rapido', nome: 'Rápido', preco: Math.round(2390 + d * 1.9 + peso * 420), dias: 1 + Math.round(d / 1100) }].map((x) => ({ ...x, empresa: 'Demonstração', pacotes }));
}
/** Uma transportadora de mentira, só para o dono conhecer a loja antes de conectar uma de verdade. Cliente nunca vê. */
export const demonstracao = {
  id: 'demonstracao', nome: 'Demonstração',
  cotar: async (s, d) => cotaDeMentira(d),
};

/** Quanto custa entregar: os jeitos da própria loja mais as transportadoras conectadas, já com as regras de frete grátis. */
export function criarFretes(banco, conexoes, { buscar, agora = Date.now } = {}) {
  const memoria = new Map(); const indo = new Map();
  const quem = (dono) => { dono ||= Boolean(banco.teste); const c = conexoes.ligadas('frete').find((x) => dono || !x.teste); return c ?? (dono ? { ...demonstracao, segredos: null } : null); };
  const pesar = (itens) => { const { caixa } = banco.loja().frete; return itens.map((i) => { const p = banco.um('SELECT peso, caixa FROM produtos WHERE id = ?', i.produto); const c = p?.caixa ? JSON.parse(p.caixa) : caixa; return { id: i.id, quantidade: i.quantidade, valor: i.preco, peso: p?.peso ?? caixa.peso, altura: c.altura, largura: c.largura, comprimento: c.comprimento }; }); };

  /** Pergunta à transportadora e guarda por dez minutos: o preço que a pessoa viu é o que ela paga. */
  async function perguntar(c, cep, itens) {
    const l = banco.loja(); const de = l.frete.origem.cep || (c.id === 'demonstracao' ? '01001000' : ''); if (!de) return { lista: [], falhou: false };
    const pedido = { de, para: cep, itens: pesar(itens) }; const chave = JSON.stringify([c.id, c.segredos?.base ?? '', pedido]); const g = memoria.get(chave); if (g && g.ate > agora()) return g;
    if (!indo.has(chave)) indo.set(chave, (async () => {
      let r; try { r = { lista: await c.cotar(c.segredos, pedido, { buscar }), falhou: false, ate: agora() + 6e5 }; } catch (e) { if (!('definitivo' in e)) throw e; console.error(`Frete: ${e.message}`); /* a transportadora está no ar e disse não para este CEP ou pacote: o preço reserva não vale, senão ele vira o jeito de pagar menos */ r = { lista: [], falhou: true, recusou: [400, 404, 422].includes(e.status), erro: e.message, ate: agora() + 2e4 }; }
      if (memoria.size > 2000) for (const [k, x] of memoria) if (x.ate < agora()) memoria.delete(k); if (memoria.size > 4000) memoria.clear(); memoria.set(chave, r); return r;
    })().finally(() => indo.delete(chave)));
    return indo.get(chave);
  }
  /** Junta em cada jeito de entregar o dia em que chega. Produto que demora mais para ficar pronto segura o pedido inteiro. */
  const comDia = (l, o, itens) => { const conta = o.conta ?? (o.dias !== null && o.dias !== undefined ? { dias: o.dias, preparo: Math.max(0, ...itens.map((i) => i.preparo ?? 0)), propria: true } : null); return conta ? { ...o, conta, ...promessa({ horarios: l.horarios, corte: l.frete.corte, recesso: l.frete.recesso }, conta, agora()) } : o; };
  const nomeDe = (x) => (x.empresa && !x.nome.toLowerCase().includes(x.empresa.toLowerCase()) ? `${x.empresa} ${x.nome}` : x.nome);
  const vira = (c, x, dias) => ({ id: `frete-${c.id}-${x.id}`, nome: nomeDe(x), prazo: x.dias ? `até ${x.dias + dias} ${x.dias + dias === 1 ? 'dia útil' : 'dias úteis'}` : '', conta: x.dias ? { dias: x.dias, preparo: dias, propria: false } : null, preco: x.preco, endereco: true, gratisAcima: null, servico: { conexao: c.id, id: x.id, nome: nomeDe(x), preco: x.preco } });

  /** Os itens como estão no banco: preço, produto e quantidade. O navegador só diz qual e quantos. */
  function conferir(itens, socio = null) {
    if (!Array.isArray(itens) || !itens.length || itens.length > 60) throw new Aviso('Sua sacola está vazia.'); const m = new Map(); const campanha = campanhaDe(banco, agora());
    for (const i of itens) { if (!Number.isInteger(i?.variante) || !Number.isInteger(i?.quantidade) || i.quantidade < 1 || i.quantidade > 999) throw new Aviso('Tem um item estranho na sacola. Tire e coloque de novo.'); m.set(i.variante, (m.get(i.variante) || 0) + i.quantidade); }
    return [...m].sort((a, b) => a[0] - b[0]).flatMap(([id, quantidade]) => { const v = banco.um('SELECT v.id, v.produto_id AS produto, v.produto_id, v.preco, p.preco AS preco_produto, p.clube, p.preparo FROM variantes v JOIN produtos p ON p.id = v.produto_id WHERE v.id = ? AND p.ativo = 1', id); return v ? [{ id: v.id, produto: v.produto, preparo: v.preparo, preco: precoDe(v, { campanha, socio }).preco, quantidade }] : []; });
  }
  const primeira = (email, documento, telefone = '') => { const e = String(email ?? '').trim().toLowerCase(); const d = String(documento ?? '').toUpperCase().replace(/[^0-9A-Z]/g, ''); if (!e || !d) return null; const t = String(telefone ?? '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
    return !banco.um("SELECT 1 FROM pedidos WHERE (pago_em IS NOT NULL OR pagamento = 'entrega') AND etapa <> 'cancelado' AND (email = ? OR documento = ? OR (telefone = ? AND telefone <> ''))", e, d, t); };

  /** De que cidade é um CEP. O ViaCEP responde e a resposta fica guardada: cidade de CEP não muda. */
  const cidades = new Map();
  async function cidadeDe(cep) {
    if (cidades.has(cep)) return cidades.get(cep);
    try { const r = await (buscar ?? fetch)(`https://viacep.com.br/ws/${cep}/json/`, { signal: AbortSignal.timeout(4000) }); const d = await r.json(); if (!r.ok || (!d.localidade && !d.erro)) return null; const x = d.erro ? '' : `${semAcento(d.localidade)} ${d.uf}`; if (cidades.size > 5000) cidades.clear(); cidades.set(cep, x); return x; } catch { return null; }
  }
  /** O CEP é da cidade de onde a loja envia? Sem resposta do ViaCEP, vale a região do CEP. */
  async function naCidade(l, cep) {
    const o = l.frete.origem; if (!o.cep) return true; const [casa, dela] = await Promise.all([o.cidade && o.uf ? `${semAcento(o.cidade)} ${o.uf}` : cidadeDe(cepLimpo(o.cep)), cidadeDe(cep)]);
    if (casa && dela !== null) return casa === dela; const a = cepLimpo(o.cep); return ufDoCep(a) === ufDoCep(cep) && cep.startsWith(a.slice(0, a[0] === '0' ? 1 : 2));
  }

  const api = {
    quem, conferir, primeira,
    async brutas({ cep, itens, dono = false }) {
      const l = banco.loja(); const c = cepLimpo(cep); const perto = !c || !l.entregas.some((e) => e.endereco && e.area === 'cidade') || (await naCidade(l, c)); const daLoja = l.entregas.filter((e) => !e.endereco || (e.area === 'cidade' ? perto : !e.ceps || (c && atende(e.ceps, c)))); const t = quem(dono); if (!c || !t || !itens.length) return { opcoes: daLoja.map((o) => comDia(l, o, itens)), falhou: false };
      const preparo = Math.max(...itens.map((i) => i.preparo ?? l.frete.dias));
      const r = await perguntar(t, c, itens); const lista = r.lista.filter((x) => !l.frete.fora.includes(nomeDe(x))).map((x) => vira(t, x, preparo)).sort((a, b) => a.preco - b.preco);
      if (!lista.length && r.falhou && !r.recusou && l.frete.reserva !== null) lista.push({ id: 'frete-reserva', nome: 'Entrega em casa', prazo: '', preco: l.frete.reserva, endereco: true, gratisAcima: null });
      return { opcoes: [...daLoja, ...lista].map((o) => comDia(l, o, itens)), falhou: r.falhou, demonstracao: t.id === 'demonstracao' };
    },
    /** O que aparece para quem compra. */
    async opcoes({ cep, itens: crus, email, documento, dono, socio = null }) {
      const itens = conferir(crus, socio); const l = vestir(banco.loja(), campanhaDe(banco, agora())); const doClube = socio ? regraClube(socio) : []; const subtotal = itens.reduce((s, i) => s + i.preco * i.quantidade, 0) - contaJunto(itens, juntosDe(banco)).total; const b = await api.brutas({ cep, itens, dono }); const nova = primeira(email, documento);
      const opcoes = comRegras(b.opcoes, { regras: [...l.gratis, ...doClube], subtotal, cep, produtos: itens.map((i) => i.produto), primeira: nova }).map(({ servico, gratisAcima, ceps, conta, sai, dias, ...o }) => ({ ...o, gratisAcima }));
      return { uf: ufDoCep(cep), opcoes, falhou: b.falhou && !opcoes.some((o) => o.endereco), demonstracao: Boolean(b.demonstracao), quase: doClube.some((r) => r.teto === null && subtotal >= r.minimo) ? null : quaseGratis([...l.gratis, ...doClube].filter((r) => r.liga && !r.produtos.length && !r.primeira && r.teto === null), { subtotal, cep }), primeira: nova === null && l.gratis.some((r) => r.liga && r.primeira && subtotal >= r.minimo && (!r.ufs.length || r.ufs.includes(ufDoCep(cep)))) };
    },
    /** Para o dono: todas as transportadoras de um CEP, com o preço cheio e o motivo quando não deu. */
    async provar(cep) { const l = banco.loja(); const c = cepLimpo(cep); if (!c) throw new Aviso('Confira o CEP.'); const t = quem(true); if (t.id !== 'demonstracao' && !l.frete.origem.cep) throw new Aviso('Diga antes de onde você envia, e salve.', 409); const r = await perguntar(t, c, [{ id: 0, produto: 0, quantidade: 1, preco: 10000 }]); if (r.falhou) throw new Aviso(r.erro, 502); return { demonstracao: t.id === 'demonstracao', lista: r.lista.map((x) => ({ nome: nomeDe(x), preco: x.preco, dias: x.dias ? x.dias + l.frete.dias : null })).sort((a, b) => a.preco - b.preco) }; },
    /** Se esta regra já valesse nos últimos 90 dias, quanto ela teria custado? */
    simular(regra) {
      const l = banco.todos("SELECT id, subtotal, frete, frete_cheio, endereco, email, documento, criado_em FROM pedidos WHERE pago_em IS NOT NULL AND etapa <> 'cancelado' AND teste = 0 AND endereco IS NOT NULL AND criado_em > ?", agora() - 90 * 864e5); let pedidos = 0; let custo = 0;
      for (const p of l) {
        const cheio = p.frete_cheio ?? p.frete; if (!cheio) continue; const antes = p.email ? banco.um("SELECT 1 FROM pedidos WHERE id < ? AND pago_em IS NOT NULL AND etapa <> 'cancelado' AND (email = ? OR (documento <> '' AND documento = ?))", p.id, p.email, p.documento) : true;
        const [o] = comRegras([{ id: 'x', nome: '', preco: cheio, endereco: true, gratisAcima: null }], { regras: [{ ...regra, liga: true }], subtotal: p.subtotal, cep: JSON.parse(p.endereco).cep, produtos: banco.todos('SELECT produto_id FROM pedido_itens WHERE pedido_id = ?', p.id).map((i) => i.produto_id), primeira: !antes });
        if (o.preco < cheio) { pedidos += 1; custo += cheio - o.preco; }
      }
      return { de: l.length, pedidos, custo };
    },
    /** Quanto cada regra custou de verdade nos últimos 30 dias. */
    custo: () => banco.todos("SELECT frete_regra AS nome, COUNT(*) AS pedidos, SUM(frete_cheio - frete) AS custo FROM pedidos WHERE frete_regra <> '' AND pago_em IS NOT NULL AND etapa <> 'cancelado' AND teste = 0 AND criado_em > ? GROUP BY frete_regra ORDER BY custo DESC", agora() - 30 * 864e5),
    pesar, perguntar, nomeDe,
  };
  return api;
}
