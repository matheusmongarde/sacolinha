import crypto from 'node:crypto';
import { corValida } from '../compartilhado/cores.mjs';
import { CANTOS, FONTES, TIPOS, tipoDe } from '../compartilhado/tipos.mjs';
import { atende, cepLimpo, UFS } from '../compartilhado/frete.mjs';
import { Aviso, centavos, texto } from './erro.mjs';
import { fotoVale, fotosDaPagina, limparFoto } from './fotos.mjs';
import { NA_ABERTURA, naOrdem } from '../compartilhado/partes.mjs';
import { telefoneLimpo } from './pedidos.mjs';
import { COMO_PREPARA } from '../compartilhado/preparo.mjs';
import { PISO } from '../compartilhado/troca.mjs';
import { PELO_ZAP, vaiPeloZap } from '../compartilhado/avisos.mjs';
import { privacidadeDe } from '../compartilhado/privacidade.mjs';
import { AVISOS, DA_LOJA, DO_CLUBE } from './avisos.mjs';
import { CONEXOES } from './conexoes/index.mjs';

const dentro = (lista, id, nome) => { if (!lista.some((x) => x.id === id)) throw new Aviso(`${nome}: escolha uma das opções.`); return id; };

const ceps = (v) => { const t = texto(v, 1000, 'CEPs'); for (const p of t.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean)) if (!/^\d[\d-]*(\s*(a|até|-)\s*\d[\d-]*)?$/i.test(p)) throw new Aviso(`Não entendi "${p}". Escreva o começo do CEP, como 040, ou uma faixa, como 04500 a 04999.`); atende(t, '01001000'); return t; };
export function regraLimpa(r) {
  const id = /^[\w-]{4,40}$/.test(r?.id) ? r.id : crypto.randomUUID(); const produtos = [...new Set((Array.isArray(r?.produtos) ? r.produtos : []).filter(Number.isInteger))].slice(0, 500);
  return { id, liga: r?.liga !== false, nome: texto(r?.nome, 60, 'Nome da regra', true), minimo: centavos(r?.minimo ?? 0, 'Compra a partir de'), ufs: UFS.filter((u) => r?.ufs?.includes?.(u)), produtos, primeira: Boolean(r?.primeira), teto: centavos(r?.teto, 'Pagar até', { vazio: true }), vale: r?.vale === 'todas' ? 'todas' : 'barata' };
}

export function clubeLimpo(c) {
  const f = c?.frete || {}; const desconto = c?.desconto ?? 0; if (!Number.isInteger(desconto) || desconto < 0 || desconto > 90) throw new Aviso('Desconto do clube: use um número inteiro de 0 a 90.');
  return { liga: Boolean(c?.liga), nome: texto(c?.nome, 30, 'Nome do clube', true), frase: texto(c?.frase, 160, 'Frase do clube'), preco: centavos(c?.preco, 'Preço por mês', { min: 100 }), quem: c?.quem ? dentro(CONEXOES.filter((x) => x.clube), c.quem, 'Quem cobra') : null, desconto, comCupom: c?.comCupom !== false,
    frete: { liga: Boolean(f.liga), minimo: centavos(f.minimo ?? 0, 'Compra a partir de'), teto: centavos(f.teto, 'Pagar até', { vazio: true }), vale: f.vale === 'todas' ? 'todas' : 'barata' } };
}

const emDias = (v, nome) => { if (v === null || v === undefined || v === '') return null; if (!Number.isInteger(v) || v < 0 || v > 90) throw new Aviso(`${nome}: use um número inteiro de 0 a 90.`); return v; };
const DATA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
/** Cada parte dos ajustes salva sozinha, para uma tela não apagar o que a outra gravou. */
const PARTES = {
  geral: (d) => ({ nome: texto(d.nome, 40, 'Nome da loja', true), aberta: Boolean(d.aberta), adulto: Boolean(d.adulto) }),
  aparencia(d) {
    const v = d.visual || {};
    for (const c of ['fundo', 'tinta', 'botao', 'ponto']) if (!corValida(v[c])) throw new Aviso('Uma das cores está errada.');
    return {
      tipo: dentro(TIPOS, d.tipo, 'Tipo de loja'), recado: texto(d.recado, 90, 'Recado'),
      visual: { fundo: v.fundo, tinta: v.tinta, botao: v.botao, ponto: v.ponto, chao: v.chao === 'escuro' ? 'escuro' : 'claro', fonte: dentro(FONTES, v.fonte, 'Letra'), cantos: dentro(CANTOS, v.cantos, 'Botões') },
    };
  },
  contato(d) {
    const c = d.contato || {};
    return { contato: {
      whatsapp: c.whatsapp ? telefoneLimpo(c.whatsapp) : '', email: texto(c.email, 120, 'E-mail'),
      instagram: texto(c.instagram, 60, 'Instagram').replace(/^.*instagram\.com\//i, '').replace(/^@/, '').replace(/[^\w.]/g, ''),
      endereco: texto(c.endereco, 200, 'Endereço'), responsavel: texto(c.responsavel, 120, 'Nome ou razão social'), documento: texto(c.documento, 20, 'CPF ou CNPJ'),
    } };
  },
  pagamento(d) {
    const p = d.pagamento || {}; const ate = p.entregaAte ?? 10; if (!Number.isInteger(ate) || ate < 0 || ate > 999) throw new Aviso('Itens ao pagar na entrega: use um número inteiro até 999.'); const quem = (m) => (p.quem?.[m] ? dentro(CONEXOES.filter((c) => c.meios?.[m]), p.quem[m], 'Quem cobra') : null);
    return { pagamento: { quem: { pix: quem('pix'), cartao: quem('cartao') }, entrega: Boolean(p.entrega), entregaAte: ate } };
  },
  entregas(d) {
    if (!Array.isArray(d.entregas) || !d.entregas.length) throw new Aviso('Deixe pelo menos um jeito de entregar.');
    if (d.entregas.length > 12) throw new Aviso('Use até 12 jeitos de entregar.');
    const vistos = new Set();
    return { entregas: d.entregas.map((e) => {
      const id = /^[\w-]{4,40}$/.test(e?.id) && !vistos.has(e.id) ? e.id : crypto.randomUUID(); vistos.add(id);
      return { id, nome: texto(e?.nome, 60, 'Nome da entrega', true), preco: centavos(e.preco, 'Preço da entrega'), prazo: texto(e.prazo, 60, 'Prazo'), dias: emDias(e.dias, 'Chega em quantos dias'), endereco: Boolean(e.endereco), gratisAcima: centavos(e.gratisAcima, 'Grátis acima de', { vazio: true }), ceps: e.area === 'cidade' || e.area === 'tudo' ? '' : ceps(e.ceps), ...(e.endereco && e.area === 'cidade' ? { area: 'cidade' } : {}) };
    }) };
  },
  /** De onde sai, em que caixa e o que fazer quando a transportadora não responde. */
  frete(d) {
    const f = d.frete || {}; const o = f.origem || {}; const cep = cepLimpo(o.cep); if (o.cep && !cep) throw new Aviso('Confira o CEP de onde você envia.'); const n = (v, nome, min, max) => { if (!Number.isInteger(v) || v < min || v > max) throw new Aviso(`${nome}: use um número inteiro de ${min} a ${max}.`); return v; };
    const corte = f.corte || ''; if (corte && !/^([01]\d|2[0-3]):[0-5]\d$/.test(corte)) throw new Aviso('Confira a hora em que o pedido ainda conta no mesmo dia.'); const { de = '', ate = '' } = f.recesso || {}; if (Boolean(de) !== Boolean(ate)) throw new Aviso('Recesso: diga o primeiro e o último dia.'); if (de && (!DATA.test(de) || !DATA.test(ate) || ate < de || Date.parse(ate) - Date.parse(de) > 120 * 864e5)) throw new Aviso('Confira os dias do recesso. Ele dura no máximo 120 dias.');
    return { frete: { corte, recesso: { de, ate },
      origem: { cep, rua: texto(o.rua, 120, 'Rua'), numero: texto(o.numero, 20, 'Número'), complemento: texto(o.complemento, 80, 'Complemento'), bairro: texto(o.bairro, 80, 'Bairro'), cidade: texto(o.cidade, 80, 'Cidade'), uf: texto(o.uf, 2, 'Estado').toUpperCase() },
      ie: texto(f.ie, 20, 'Inscrição estadual'), dias: n(f.dias ?? 0, 'Dias para preparar', 0, 90), caixa: { peso: n(f.caixa?.peso, 'Peso', 1, 300_000), altura: n(f.caixa?.altura, 'Altura', 1, 300), largura: n(f.caixa?.largura, 'Largura', 1, 300), comprimento: n(f.caixa?.comprimento, 'Comprimento', 1, 300) },
      reserva: centavos(f.reserva, 'Preço de reserva', { vazio: true }), fora: (Array.isArray(f.fora) ? f.fora : []).slice(0, 60).map((x) => texto(x, 60, 'Transportadora')).filter(Boolean),
    } };
  },
  gratis(d) { if (!Array.isArray(d.gratis) || d.gratis.length > 20) throw new Aviso('Use até 20 regras.'); return { gratis: d.gratis.map(regraLimpa) }; },
  regras(d) {
    const r = d.regras || {}; const n = (v, nome, max) => { const x = v || 0; if (!Number.isInteger(x) || x < 0 || x > max) throw new Aviso(`${nome}: use um número inteiro de 0 a ${max}.`); return x; };
    return { regras: { prefixo: texto(r.prefixo, 8, 'Começo do número do pedido'), minimo: centavos(r.minimo || 0, 'Pedido mínimo'), itens: n(r.itens, 'Itens por pedido', 999), porDia: n(r.porDia, 'Pedidos por dia', 100000), descontoPix: n(r.descontoPix, 'Desconto no Pix', 90), parcelas: n(r.parcelas, 'Parcelas sem juros', 12), parcelaMin: centavos(r.parcelaMin || 0, 'Parcela mínima'), expira: n(r.expira, 'Horas para pagar', 720), estoqueBaixo: n(r.estoqueBaixo, 'Aviso de estoque', 10000), foraDoHorario: Boolean(r.foraDoHorario), preparo: COMO_PREPARA.some(([k]) => k === r.preparo) ? r.preparo : 'completo' } };
  },
  trocas(d) {
    const t = d.trocas || {}; const n = (v, nome, min, max) => { if (!Number.isInteger(v) || v < min || v > max) throw new Aviso(`${nome}: use um número inteiro de ${min} a ${max}.`); return v; };
    return { trocas: { dias: n(t.dias, 'Dias para trocar ou devolver', PISO.dias, 365), defeito: n(t.defeito, 'Dias para defeito', PISO.defeito, 730), bonus: n(t.bonus ?? 0, 'A mais no crédito', 0, 100), sozinha: Boolean(t.sozinha), cancelar: Boolean(t.cancelar) } };
  },
  clube(d) { const c = clubeLimpo(d.clube); if (c.liga && !c.desconto && !c.frete.liga) throw new Aviso('Dê pelo menos um benefício antes de abrir o clube: desconto ou frete grátis.'); return { clube: c }; },
  /** O que o contador responde uma vez e vale para todas as notas. */
  fiscal(d) {
    const f = d.fiscal || {}; const r = f.reforma || {}; const num = (v, k, nome, vazio = false) => { const x = String(v ?? '').replace(/\D/g, ''); if (x.length !== k && !(vazio && !x)) throw new Aviso(`${nome}: são ${k} números.`); return x; }; const pc = (v, nome) => { const x = String(v ?? '').trim().replace(',', '.'); if (x && !(/^\d{1,2}(\.\d{1,4})?$/.test(x))) throw new Aviso(`${nome}: use uma porcentagem, como 0,1.`); return x; };
    if (!['pago', 'enviado', 'mao'].includes(f.quando)) throw new Aviso('Escolha quando a nota sai.'); if (![1, 4].includes(f.regime)) throw new Aviso('Escolha o regime da empresa.'); const situacao = num(r.situacao, 3, 'Situação do IBS e da CBS', true); const classe = num(r.classe, 6, 'Classificação do IBS e da CBS', true); if (Boolean(situacao) !== Boolean(classe)) throw new Aviso('IBS e CBS: preencha a situação e a classificação, ou nenhuma das duas.');
    return { fiscal: { quando: f.quando, regime: f.regime, dentro: num(f.dentro, 4, 'CFOP no seu estado'), fora: num(f.fora, 4, 'CFOP para outro estado'), csosn: num(f.csosn, 3, 'CSOSN'), pis: num(f.pis, 2, 'PIS'), cofins: num(f.cofins, 2, 'COFINS'), natureza: texto(f.natureza, 60, 'Natureza da operação', true), recado: texto(f.recado, 500, 'Texto na nota'), reforma: { situacao, classe, uf: pc(r.uf, 'IBS do estado'), municipio: pc(r.municipio, 'IBS do município'), cbs: pc(r.cbs, 'CBS') } } };
  },
  horarios(d) {
    const l = Array.isArray(d.horarios) ? d.horarios : []; if (l.length !== 7 || new Set(l.map((h) => h?.dia)).size !== 7) throw new Aviso('Confira os sete dias.');
    return { horarios: l.map((h) => { if (!Number.isInteger(h.dia) || h.dia < 0 || h.dia > 6) throw new Aviso('Confira os sete dias.'); if (![h.abre, h.fecha].every((x) => /^([01]\d|2[0-3]):[0-5]\d$/.test(x))) throw new Aviso('Confira os horários.'); if (h.aberto && h.abre >= h.fecha) throw new Aviso('A hora de fechar precisa ser depois da de abrir.'); return { dia: h.dia, aberto: Boolean(h.aberto), abre: h.abre, fecha: h.fecha }; }) };
  },
  pagina(d, loja, banco) {
    const p = d.pagina || {}; const foto = (x) => { if (!x) return null; if (!fotoVale(x, true)) throw new Aviso('Uma das fotos não foi enviada direito. Mande de novo.'); return x; }; const vitrine = [...new Set((Array.isArray(p.vitrine) ? p.vitrine : []).filter(Number.isInteger))].slice(0, NA_ABERTURA);
    // Quem o dono escolheu aqui é quem fica marcado nos produtos: um lugar só diz quem aparece.
    if (vitrine.length && JSON.stringify(vitrine) !== JSON.stringify(loja.pagina.vitrine)) banco.junto(() => { banco.faz('UPDATE produtos SET vitrine = 0'); for (const id of vitrine) banco.faz('UPDATE produtos SET vitrine = 1 WHERE id = ?', id); }); const t = (k, n) => texto(p[k], n, 'Texto da página');
    const lista = (k, max, f) => (Array.isArray(p[k]) ? p[k] : []).slice(0, max).map(f);
    return { pagina: { categorias: lista('categorias', 60, (x) => ({ nome: texto(x?.nome, 40, 'Categoria'), foto: foto(x?.foto) })).filter((x) => x.nome),
      ofertasTitulo: t('ofertasTitulo', 40),
      frase: t('frase', 180), novidadesTitulo: t('novidadesTitulo', 40), colecoesTitulo: t('colecoesTitulo', 50), colecoesTexto: t('colecoesTexto', 160),
      chamadaTitulo: t('chamadaTitulo', 60), chamadaTexto: t('chamadaTexto', 200), chamadaProduto: Number.isInteger(p.chamadaProduto) ? p.chamadaProduto : null,
      detalheTitulo: t('detalheTitulo', 50), detalheTexto: t('detalheTexto', 200), detalheProduto: Number.isInteger(p.detalheProduto) ? p.detalheProduto : null,
      vendidosTitulo: t('vendidosTitulo', 40), sobre: t('sobre', 200),
      promessas: lista('promessas', 4, (x) => ({ titulo: texto(x?.titulo, 50, 'Promessa'), texto: texto(x?.texto, 120, 'Promessa') })).filter((x) => x.titulo),
      mosaico: lista('mosaico', 4, foto).filter(Boolean),
      fora: lista('fora', 12, (x) => texto(x, 20, 'Parte')), logo: foto(p.logo), ordem: Array.isArray(p.ordem) && p.ordem.length ? naOrdem(p.ordem) : [], vitrine, divulga: { titulo: texto(p.divulga?.titulo, 70, 'Título'), texto: texto(p.divulga?.texto, 160, 'Texto'), foto: foto(p.divulga?.foto) },
    } };
  },
  avisos(d) {
    const a = d.avisos || {}; const site = texto(a.site, 200, 'Endereço da loja').replace(/\/+$/, ''); if (site && !/^https?:\/\/[\w.-]+(:\d+)?$/.test(site)) throw new Aviso('O endereço da loja é algo como https://minhaloja.com.br, sem mais nada depois.');
    return { avisos: { site, dono: Boolean(a.dono), cliente: Object.fromEntries(Object.keys({ ...AVISOS, ...DO_CLUBE, ...DA_LOJA }).map((k) => [k, { liga: a.cliente?.[k]?.liga !== false, recado: texto(a.cliente?.[k]?.recado, 300, 'Recado'), ...(Object.hasOwn(PELO_ZAP, k) ? { zap: Boolean(vaiPeloZap(a.cliente?.[k], k)) } : {}) }])) } };
  },
  lembrar(d, loja, banco) {
    const x = d.lembrar || {}; if (!Number.isInteger(x.horas) || x.horas < 1 || x.horas > 48) throw new Aviso('Espere de 1 a 48 horas antes de lembrar.'); const cupom = texto(x.cupom, 24, 'Cupom').toUpperCase(); if (cupom && !banco.um('SELECT 1 FROM cupons WHERE codigo = ?', cupom)) throw new Aviso('Esse cupom não existe. Crie em Descontos primeiro.');
    return { lembrar: { liga: Boolean(x.liga), horas: x.horas, segundo: Boolean(x.segundo), cupom } };
  },
  avaliar(d) { const x = d.avaliar || {}; if (!Number.isInteger(x.dias) || x.dias < 0 || x.dias > 60) throw new Aviso('Peça a avaliação de 0 a 60 dias depois da entrega.'); return { avaliar: { liga: Boolean(x.liga), dias: x.dias, sozinha: Boolean(x.sozinha), premio: centavos(x.premio ?? 0, 'Crédito por foto'), minimo: centavos(x.minimo ?? null, 'Compra mínima para o crédito', { vazio: true }) } }; },
  meta: (d) => ({ meta: centavos(d.meta, 'Meta do mês', { vazio: true }) }),
  custos(d) {
    const c = d.custos || {}; const p = (v, nome, vazio) => { if (vazio && (v === null || v === undefined)) return null; if (!Number.isInteger(v) || v < 0 || v > 9900) throw new Aviso(`${nome}: use uma porcentagem de 0 a 99.`); return v; };
    return { custos: { embalagem: centavos(c.embalagem ?? 0, 'Embalagem'), imposto: p(c.imposto ?? 0, 'Imposto'), taxas: { pix: p(c.taxas?.pix, 'Taxa do Pix', true), cartao: p(c.taxas?.cartao, 'Taxa do cartão', true), entrega: p(c.taxas?.entrega, 'Taxa da maquininha', true) } } };
  },
  politicas: (d) => ({ politicas: { trocas: texto(d.politicas?.trocas, 4000, 'Trocas'), privacidade: texto(d.politicas?.privacidade, 6000, 'Privacidade') } }),
};

export function salvarAjustes(banco, parte, d) {
  if (!Object.hasOwn(PARTES, parte)) throw new Aviso('Não conheço esse ajuste.', 404);
  const loja = banco.loja(); const novo = { ...loja, ...PARTES[parte](d || {}, loja, banco) };
  banco.guardar('loja', novo);
  if (parte === 'pagina') for (const f of fotosDaPagina(loja.pagina)) if (!fotosDaPagina(novo.pagina).includes(f)) limparFoto(banco, f);
  return novo;
}

/** A loja está no horário de atendimento? O relógio é o do Brasil, mesmo num servidor lá fora. */
export function noHorario(loja, quando = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(quando).map((x) => [x.type, x.value]));
  const h = loja.horarios.find((x) => x.dia === ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday)); const agora = `${p.hour}:${p.minute}`;
  return Boolean(h?.aberto && agora >= h.abre && agora < h.fecha);
}
export const recebendo = (loja) => loja.aberta && (loja.regras.foraDoHorario || noHorario(loja));

/** O que o mundo pode ver: só o que interessa a quem compra. `meios`: quem cobra Pix e cartão agora. */
export function lojaPublica(loja, meios = {}, conta = false, clube = null, { campanha = null, muda = null, juntos = [] } = {}) {
  const { pagamento, regras, avisos, frete, gratis, fiscal, trocas, clube: _, lembrar, avaliar, custos, meta, ...resto } = loja;
  const pub = { ...resto, nota: Boolean(meios.nota), medir: meios.medir ?? null, campanha, muda, juntos, corte: frete.corte, recesso: frete.recesso, clube, lembra: lembrar.liga && conta, avisa: loja.avisos.cliente.voltou.liga && conta, trocas: { dias: trocas.dias, defeito: trocas.defeito, bonus: trocas.bonus }, conta, cotar: Boolean(meios.frete), gratis: gratis.filter((r) => r.liga && r.minimo > 0 && !r.produtos.length && !r.primeira && r.teto === null).map(({ id, minimo, ufs }) => ({ minimo, ufs, ...(id === 'campanha' ? { campanha: true } : {}) })), aberta: recebendo(loja), regras: { minimo: regras.minimo, itens: regras.itens, descontoPix: regras.descontoPix, prefixo: regras.prefixo, parcelas: ['mercadopago', 'demonstracao'].includes(meios.cartao?.id) ? regras.parcelas : 0, parcelaMin: regras.parcelaMin || 0 }, categorias: tipoDe(loja.tipo).categorias, pagamento: { pix: Boolean(meios.pix), cartao: Boolean(meios.cartao), entrega: pagamento.entrega, entregaAte: pagamento.entregaAte, noCartao: meios.cartao?.meios ? { conexao: meios.cartao.id, como: meios.cartao.meios.cartao, ...(meios.cartao.publico ? meios.cartao.publico(meios.cartao.segredos) : {}) } : null } };
  return { ...pub, privacidade: loja.politicas.privacidade ? null : privacidadeDe({ ...pub, avalia: avaliar.liga, nota: Boolean(meios.nota), atende: Boolean(meios.atende), medir: meios.medir ?? null }) };
}
