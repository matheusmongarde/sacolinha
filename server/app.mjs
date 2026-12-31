import crypto from 'node:crypto';
import fs from 'node:fs';
import { isIPv6 } from 'node:net';
import path from 'node:path';
import express from 'express';
import QRCode from 'qrcode';
import { criarCopias } from './copias.mjs';
import { criarVersao } from './versao.mjs';
import { contaDo } from '../compartilhado/conta.mjs';
import { TIPOS } from '../compartilhado/tipos.mjs';
import { clubeLimpo, lojaPublica, regraLimpa, salvarAjustes } from './ajustes.mjs';
import { lojaPadrao } from './banco.mjs';
import { criarClube } from './clube.mjs';
import { criarCofre } from './cofre.mjs';
import { criarEquipe } from './equipe.mjs';
import { criarComunidade } from './comunidade.mjs';
import { catalogo, doCatalogo } from './catalogo.mjs';
import { categoriasDe } from '../compartilhado/catalogo.mjs';
import { soCodigo } from './conexoes/medir.mjs';
import { criarParceiros } from './parceiros.mjs';
import { criarConexoes } from './conexoes/index.mjs';
import { contas, emailDeConta } from './contas.mjs';
import { Aviso, texto } from './erro.mjs';
import { ENVIADA, guardarFoto } from './fotos.mjs';
import { criarRecorte } from './recorte.mjs';
import { diaDaqui } from '../compartilhado/prazo.mjs';
import { falouCom, andarPedido, apagarCliente, criarPedido, custoDoFrete, documentoLimpo, emailLimpo, listarPedidos, verPedido, anotarCliente, anotarPedido, mudarPrazo, vencerPedidos } from './pedidos.mjs';
import { criarBusca } from './busca.mjs';
import { criarCargos, naFolha, podarLoja, podarPedido, podarProduto, podarPromo, podarTroca, podarTudo, podeIr } from './cargos.mjs';
import { criarCorrecoes } from './corrigir.mjs';
import { comoQuem } from './quem.mjs';
import { pode, tem } from '../compartilhado/cargos.mjs';
import { criarPagamentos } from './pagamentos.mjs';
import { criarAvisos } from './avisos.mjs';
import { criarCompradores } from './compradores.mjs';
import { criarAvaliacoes, premioDe } from './avaliacoes.mjs';
import { criarRecados } from './recados.mjs';
import { criarLembretes } from './lembretes.mjs';
import { lucroDoPeriodo } from './lucro.mjs';
import { criarFretes } from './fretes.mjs';
import { criarEnvios } from './envios.mjs';
import { criarTrocas } from './trocas.mjs';
import { criarSefaz } from './sefaz.mjs';
import { criarNotas } from './notas.mjs';
import { procurarNcm } from './ncm.mjs';
import { cnpjValido } from './documento.mjs';
import { abrirVale, valeBonito } from './vales.mjs';
import { criarTarefas } from './tarefas.mjs';
import { aReceber, analises, contarVisita, doMes, periodoDe } from './analises.mjs';
import { apagarColecao, listarColecoes, salvarColecao } from './colecoes.mjs';
import { campanhaDe, campanhaPublica, comCampanha, apagarCampanha, listarCampanhas, proximaMudanca, salvarCampanha, umaCampanha, vestir } from './campanhas.mjs';
import { apagarJunto, juntosDe, listarJuntos, saemJuntos, salvarJunto } from './juntos.mjs';
import { apagarCupom, listarCupons, salvarCupom, usarCupom } from './cupons.mjs';
import { apagarProduto, daLoja, doPainel, maisVendidos, mexerNoEstoque, porExemplos, salvarProduto, tirarExemplos } from './produtos.mjs';

const COOKIE = 'loja_sessao'; const COMPRA = 'loja_compra';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Em IPv6 cada casa recebe uma faixa inteira de endereços: conta a faixa (/64), senão bastava trocar de endereço a cada tentativa. */
const faixa = (k) => { if (!isIPv6(k) || k.includes('.')) return k; const [a, b] = k.split('%')[0].split('::'); const x = a ? a.split(':') : []; const y = b ? b.split(':') : []; const l = b === undefined ? x : [...x, ...Array(8 - x.length - y.length).fill('0'), ...y]; return `${l.slice(0, 4).map((n) => parseInt(n, 16).toString(16)).join(':')}::/64`; };
/** Segura quem tenta muitas vezes. Fica na memória: reiniciar zera. */
function limite(max, minutos) {
  const vezes = new Map();
  return (crua, soVer = false) => {
    const chave = faixa(crua); const agora = Date.now();
    if (vezes.size > 5000) for (const [k, l] of vezes) if (l.at(-1) < agora - minutos * 6e4) vezes.delete(k);
    const l = (vezes.get(chave) || []).filter((t) => t > agora - minutos * 6e4);
    if (l.length >= max) throw new Aviso('Muitas tentativas seguidas. Espere alguns minutos.', 429);
    if (soVer) return; l.push(agora); vezes.set(chave, l);
  };
}

/** `testar`: abre a loja de teste, enquanto esta ainda não tem dono. `teste`: esta é a loja de teste, com `confere` (o código do terminal) e `sair`. */
export function criarApp(banco, { dist, raiz, trocar, testar = null, teste = null, recorte = criarRecorte(banco.pasta), buscar, postar, sefaz = criarSefaz(), agora = Date.now } = {}) {
  const app = express(); const gente = contas(banco); app.locals.recorte = recorte; const copias = criarCopias(banco, { agora }); app.locals.copias = copias; const versao = raiz ? criarVersao(banco, { raiz, buscar, agora, trocar }) : null; app.locals.versao = versao; const comunidade = criarComunidade(banco, { buscar, agora, repo: versao?.repo ?? null });
  const cofre = criarCofre(banco.pasta); const equipe = criarEquipe(banco, cofre, { agora }); const conexoes = criarConexoes(banco, cofre, { buscar, postar, sefaz, agora }); const tarefas = criarTarefas(banco, { agora }); const pagamentos = criarPagamentos(banco, conexoes, tarefas, { buscar, agora }); const avisos = criarAvisos(banco, conexoes, tarefas, { postar, buscar }); const compradores = criarCompradores(banco); const fretes = criarFretes(banco, conexoes, { buscar, agora }); const envios = criarEnvios(banco, conexoes, fretes, tarefas, { buscar }); const trocas = criarTrocas(banco, conexoes, fretes, pagamentos, tarefas, { buscar }); const busca = criarBusca(banco, { agora }); const correcoes = criarCorrecoes(banco, pagamentos); const cargos = criarCargos(banco); const notas = criarNotas(banco, conexoes, tarefas, { sefaz, agora }); app.locals.notas = notas; const clube = criarClube(banco, conexoes, tarefas, { buscar, avisar: avisos.clube, agora }); const lembretes = criarLembretes(banco, avisos, { agora }); const recados = criarRecados(banco, avisos, tarefas, busca, clube, { agora }); const parceiros = criarParceiros(banco, conexoes, tarefas, avisos, { lembretes, pagamentos, correcoes, envios, trocas, notas, buscar, agora }); const avaliacoes = criarAvaliacoes(banco, avisos, tarefas, { agora }); Object.assign(app.locals, { conexoes, tarefas, pagamentos, avisos, envios, trocas, notas, clube, lembretes, avaliacoes, parceiros });
  // Uma vez por dia confere se as chaves ainda valem: o dono descobre antes do cliente.
  tarefas.ensinar('conferir-conexao', async ({ id }) => { if (conexoes.guardadas().includes(id)) await conexoes.testar(id); });
  app.locals.conferirConexoes = () => { const dia = new Date().toISOString().slice(0, 10); for (const id of conexoes.guardadas()) tarefas.por('conferir-conexao', { id }, { unica: `conferir-${id}-${dia}` }); };
  app.disable('x-powered-by');
  // Atrás de Nginx ou Caddy o IP de quem compra vem no cabeçalho. Só vale quando chega deste computador, ou de quem estiver em PROXY: de outro, qualquer um inventa.
  app.set('trust proxy', ['loopback', ...(process.env.PROXY ?? '').split(',').map((x) => x.trim()).filter(Boolean)]);
  // O cartão do Mercado Pago é digitado dentro da loja, mas em campos que são dele: só ele entra na lista, e só quando está ligado.
  // Na página do pedido e na do clube ele também confere o aparelho contra fraude, com um script embutido que muda toda hora. Fora dela, script embutido nenhum roda.
  /** Quem a loja ligou para medir visita e venda. Nada disso roda sem a pessoa aceitar, e só dentro da moldura /medir. */
  const medem = () => { const l = conexoes.ligadas('medir'); return l.length ? Object.fromEntries(l.map((c) => [c.id, c.segredos.codigo])) : null; };
  const MEDEM = { analytics: ['https://www.googletagmanager.com', 'https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://www.google.com'], meta: ['https://connect.facebook.net', 'https://www.facebook.com https://connect.facebook.net'], tiktok: ['https://analytics.tiktok.com', 'https://analytics.tiktok.com https://*.tiktokw.us'] };
  const politicaDeMedir = () => { const l = Object.keys(medem() ?? {}).map((k) => MEDEM[k]); const s = l.map((x) => x[0]).join(' '); const c = l.map((x) => x[1]).join(' '); return `default-src 'none'; script-src 'self' ${s}; img-src 'self' data: ${c}; connect-src 'self' ${s} ${c}; base-uri 'none'; form-action 'none'; frame-ancestors 'self'`; };
  const politica = (caminho) => { if (caminho === '/medir') return politicaDeMedir(); const mp = conexoes.ligadas('pagamento').some((c) => c.id === 'mercadopago'); const s = (x) => (mp ? ` ${x}` : ''); return `default-src 'self'; script-src 'self'${s('https://sdk.mercadopago.com')}${/^\/(pedido\/|clube$|fechar$)/.test(caminho) ? s("'unsafe-inline'") : ''}; frame-src 'self'${s('https://secure-fields.mercadopago.com')}; img-src 'self' data: blob:${s('https://www.mercadolibre.com https://www.mercadolivre.com https://http2.mlstatic.com')}; style-src 'self' 'unsafe-inline'; connect-src 'self' https://viacep.com.br${s('https://api.mercadopago.com https://secure-fields.mercadopago.com https://www.mercadolibre.com')}; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'`; };
  app.use((q, r, n) => {
    r.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'SAMEORIGIN',
      'Content-Security-Policy': politica(q.path) });
    n();
  });

  const biscoito = (q, nome) => (q.headers.cookie || '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${nome}=`))?.slice(nome.length + 1);
  const segredo = (q) => biscoito(q, COOKIE); const cliente = (q) => compradores.quem(biscoito(q, COMPRA));
  const sentar = (q, r, s) => r.cookie(COOKIE, s, { httpOnly: true, sameSite: 'lax', secure: q.secure, maxAge: gente.dias * 864e5, path: '/' });
  const loja = () => banco.loja();

  // Na loja de teste qualquer visita vê a demonstração inteira: dá para comprar numa janela anônima ou no celular.
  const eDono = (q) => { if (banco.teste) return true; const c = gente.quem(segredo(q)); return Boolean(c && !c.cargo); }; const endereco = (q) => `${q.protocol}://${q.get('host')}`;

  // ---- campainha dos serviços de pagamento. Não acredita em nada do que chega: só vai conferir na fonte.
  const muitosAvisos = limite(300, 1);
  app.post('/api/aviso/:conexao', express.json({ limit: '1mb' }), (q, r) => { muitosAvisos(q.ip); const o = q.body?.data; r.sendStatus(200); pagamentos.campainha(q.params.conexao, [o?.id, q.query['data.id'], q.query.id, o?.object?.id, o?.object?.payment_intent]); clube.campainha(q.params.conexao, [o?.id, q.query['data.id'], o?.object?.id, o?.object?.subscription, o?.object?.parent?.subscription_details?.subscription]); });

  const api = express.Router();
  api.use((q, r, n) => {
    r.set('Cache-Control', 'no-store');
    // Outro site não consegue mandar nada em nome de quem está logado.
    if (q.method !== 'GET' && q.get('sec-fetch-site') && !['same-origin', 'none'].includes(q.get('sec-fetch-site'))) throw new Aviso('Pedido recusado.', 403);
    if (q.method !== 'GET' && q.get('x-loja') !== '1') throw new Aviso('Pedido recusado.', 403);
    n();
  });
  api.use(express.json({ limit: '300kb' }));

  // ---- quem compra
  /** Quem está comprando é do clube? Sai da conta em que a pessoa entrou, nunca do que o navegador diz. */
  const socioDe = (q, l = loja()) => { const a = clube.socio(cliente(q), eDono(q)); return a && { id: a.id, teste: a.teste, clube: l.clube }; };
  const fechadoDe = (q, l) => { const aberto = clube.aberto(l, eDono(q)) && (avisos.pronto() || eDono(q)); return (p) => aberto && p.clube_ate > Date.now(); };
  const clubePublico = (q, l) => { const dono = eDono(q); const conta = avisos.pronto() || dono; const aberto = conta && clube.aberto(l, dono); if (!aberto && !(conta && clube.dela(cliente(q), dono))) return null; const c = clube.quem(l, dono); const { liga, quem, ...x } = l.clube; return { ...x, aberto, como: c?.clube.como ?? null, conexao: c?.id ?? null, ...(c?.publico ? c.publico(c.segredos) : {}) }; };
  const comNotas = (l) => { const n = avaliacoes.resumo(); return l.map((p) => ({ ...p, estrelas: n.get(p.id) ?? null })); };
  api.get('/loja', (q, r) => { const crua = loja(); const prova = q.query.campanha && eDono(q) ? umaCampanha(banco, Number(q.query.campanha)) : null; const c = prova ?? campanhaDe(banco, agora()); const l = vestir(crua, c); const fechado = l && fechadoDe(q, l); r.json(l ? { loja: lojaPublica(l, { ...pagamentos.opcoes(l, eDono(q)), frete: fretes.quem(eDono(q)), nota: Boolean(banco.teste) || conexoes.ligadas('nota').length > 0, medir: medem(), atende: parceiros.comZap() || conexoes.ligadas('aviso').some((c) => c.id === 'pomboflow') }, avisos.pronto() || eDono(q), clubePublico(q, l), { campanha: campanhaPublica(c), muda: proximaMudanca(banco, agora()), juntos: juntosDe(banco) }), prova: Boolean(prova), produtos: comNotas(comCampanha(daLoja(banco), c)).map((p) => (p.clubeAte && !fechado({ clube_ate: p.clubeAte }) ? { ...p, clubeAte: null } : p)), colecoes: listarColecoes(banco), maisVendidos: maisVendidos(banco) } : { loja: null, produtos: [], colecoes: [], maisVendidos: [] }); });
  const muitasVisitas = limite(30, 60); const muitosCupons = limite(15, 10); const muitosEmails = limite(5, 60);
  api.post('/visita', (q, r) => { muitasVisitas(q.ip); if (!gente.quem(segredo(q)) && !/bot|crawl|spider|preview|whatsapp/i.test(q.get('user-agent') || '')) contarVisita(banco); r.json({ ok: true }); });
  api.post('/cupom', (q, r) => { muitosCupons(q.ip); const c = usarCupom(banco, q.body?.codigo, Number(q.body?.subtotal) || 0); if (!c) throw new Aviso('Escreva o cupom.'); const camp = campanhaDe(banco, agora()); if (camp && !camp.cupom && q.body?.campanha && c.tipo !== 'frete') throw new Aviso(`Este cupom não soma com ${camp.nome}.`, 409); const s = socioDe(q); if (s && s.clube.desconto > 0 && !s.clube.comCupom && c.tipo !== 'frete') throw new Aviso('Este cupom não soma com o preço do clube.', 409); r.json(c); });
  api.post('/novidades', (q, r) => { muitosEmails(q.ip); const e = emailLimpo(q.body?.email); banco.faz('INSERT INTO inscritos (email, quando) VALUES (?, ?) ON CONFLICT DO NOTHING', e, Date.now()); parceiros.contato(e); r.json({ ok: true }); });
  // ---- quem quase comprou, e quem já comprou e conta como foi
  const muitasSacolas = limite(60, 10); const muitasEsperas = limite(15, 10);
  // Quem não entrou na conta pode dizer qualquer e-mail, e a loja escreve para ele. Poucos endereços diferentes por hora, para ninguém usar a loja de carteiro.
  const ditos = new Map(); const outroEmail = (q, email) => { const t = Date.now(); const k = faixa(q.ip); if (ditos.size > 5000) for (const [i, m] of ditos) if (Math.max(...m.values()) < t - 36e5) ditos.delete(i); const m = new Map([...(ditos.get(k) ?? [])].filter(([, x]) => x > t - 36e5)); const e = String(email).trim().toLowerCase(); if (!m.has(e) && m.size >= 8) return false; m.set(e, t); ditos.set(k, m); return true; };
  api.put('/sacola', (q, r) => { muitasSacolas(q.ip); const e = cliente(q); const m = e ?? q.body?.email; if (m && !(eDono(q) && !e) && (e || outroEmail(q, m))) lembretes.guardar(m, q.body?.itens, Boolean(e)); r.json({ ok: true }); });
  api.get('/sacola/:codigo', (q, r) => { muitasSacolas(q.ip); r.json(lembretes.abrir(q.params.codigo)); });
  api.post('/parar/:codigo', (q, r) => { muitasSacolas(q.ip); lembretes.parar(q.params.codigo); r.json({ ok: true }); });
  api.post('/espera', (q, r) => { muitasEsperas(q.ip); if (!avisos.pronto() && !eDono(q)) throw new Aviso('A loja ainda não manda avisos.', 409); const e = cliente(q); if (!e && !eDono(q) && !outroEmail(q, q.body?.email)) throw new Aviso('Muitos e-mails diferentes seguidos. Espere um pouco.', 429); lembretes.esperar(e ?? q.body?.email, q.body?.variante, Boolean(e)); r.json({ ok: true }); });
  api.get('/avaliacoes/:produto', (q, r) => r.json({ avaliacoes: avaliacoes.doProduto(Number(q.params.produto)) }));
  api.post('/credito', (q, r) => { muitosCupons(q.ip); const v = abrirVale(banco, q.body?.codigo, eDono(q)); r.json({ codigo: valeBonito(v.codigo), saldo: v.saldo }); });
  const muitosCeps = limite(80, 10);
  api.post('/frete', async (q, r) => { muitosCeps(q.ip); if (!loja()) throw new Aviso('A loja ainda não abriu.', 409); r.json(await fretes.opcoes({ ...q.body, dono: eDono(q), socio: socioDe(q)?.clube ?? null })); });
  const muitosPedidos = limite(20, 10);
  // Pedido sem pagar segura o estoque. Uma pessoa, ou um computador, não segura a loja inteira.
  const daqui = new Map(); const semPagar = (w, ...v) => banco.um(`SELECT COUNT(*) AS n FROM pedidos WHERE pago_em IS NULL AND etapa = 'novo' AND ${w}`, ...v).n;
  const cabeMais = (q, d) => {
    const e = String(d.email ?? '').trim().toLowerCase(); const doc = String(d.documento ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '');
    if (semPagar("pagamento <> 'entrega' AND ((email = ? AND email <> '') OR (documento = ? AND documento <> ''))", e, doc) >= 5) throw new Aviso('Você já tem 5 pedidos esperando o pagamento. Pague ou cancele um deles para fazer outro.', 409);
    const k = faixa(q.ip); const l = (daqui.get(k) ?? []).filter((c) => semPagar('codigo = ?', c)); if (l.length) daqui.set(k, l); else daqui.delete(k); if (l.length >= 15) throw new Aviso('Tem muitos pedidos daqui esperando o pagamento. Pague ou cancele algum para fazer outro.', 429);
  };
  api.post('/pedidos', async (q, r) => { muitosPedidos(q.ip); const l = loja(); if (!l) throw new Aviso('A loja ainda não abriu.', 409); const d = q.body || {}; const socio = socioDe(q, l); const ja = banco.um('SELECT 1 FROM pedidos WHERE repeticao = ?', String(d.repeticao || '')); if (!ja && !eDono(q)) cabeMais(q, d);
    const entregas = ja ? undefined : (await fretes.brutas({ cep: d.endereco?.cep, itens: fretes.conferir(d.itens, socio?.clube), dono: eDono(q) })).opcoes; const p = criarPedido(banco, l, d, pagamentos.opcoes(l, eDono(q)), { agora: agora(), entregas, nova: fretes.primeira(d.email, d.documento, d.telefone), dono: eDono(q), socio, fechado: fechadoDe(q, l) }); const e = cliente(q);
    if (!ja && !eDono(q)) { if (daqui.size > 5000) daqui.clear(); daqui.set(faixa(q.ip), [...(daqui.get(faixa(q.ip)) ?? []), p.codigo]); }
    if (!ja) lembretes.comprou(e ?? String(d.email ?? '').trim().toLowerCase(), p.numero, Boolean(e));
    if (e) try { compradores.comprou(e, banco.um('SELECT nome, telefone, documento FROM pedidos WHERE codigo = ?', p.codigo), p.endereco); } catch (x) { if (!(x instanceof Aviso)) console.error(x); }
    r.status(201).json(p); });
  // A página do pedido: além do pedido, os jeitos de pagar que ainda valem e quanto fica em cada um.
  const paraCliente = async (codigo, dono) => {
    const cru = banco.um('SELECT * FROM pedidos WHERE codigo = ?', codigo); if (!cru) throw new Aviso('Não achei esse pedido. Confira o link.', 404);
    await pagamentos.fresco(cru); const p = verPedido(banco, codigo); const l = loja(); const copia = p.pix ?? p.cobranca?.copia; const semPix = cru.subtotal - (cru.desconto - cru.desconto_pix); const valor = (meio) => contaDo({ subtotal: semPix, entrega: { preco: cru.frete, gratisAcima: null }, pagamento: meio, descontoPix: l.regras.descontoPix, credito: cru.credito }).total;
    // Cobrança já aberta vale pelo valor dela: se o desconto mudou depois, a tela não pode dizer um preço e o QR cobrar outro.
    const aberta = banco.um("SELECT meio, valor FROM pagamentos WHERE pedido_id = ? AND estado = 'aberto' ORDER BY id DESC LIMIT 1", cru.id);
    const falta = !p.pago && p.etapa === 'novo' && ['pix', 'cartao'].includes(p.pagamento) && !p.pix;
    const jeitos = falta ? Object.entries(pagamentos.opcoes(l, dono)).flatMap(([meio, c]) => (c ? [{ meio, conexao: c.id, como: c.meios[meio], total: aberta?.meio === meio ? aberta.valor : valor(meio), ...(c.publico ? c.publico(c.segredos) : {}) }] : [])) : [];
    const em = (x) => banco.um('SELECT MAX(quando) AS t FROM pedido_passos WHERE pedido_id = ? AND passo = ?', cru.id, x).t; return { ...p, datas: { pago: cru.pago_em, enviado: em('enviado'), entregue: em('entregue'), cancelado: em('cancelado') }, jeitos, dono, avaliar: l.avaliar.liga ? { itens: avaliacoes.doPedido(cru), premio: premioDe(l, cru) } : null, podeCancelar: p.etapa === 'novo' && l.trocas.cancelar && p.pagamento !== 'troca' && !p.trocas.length && !(p.pago && p.total > 0 && !p.cobranca) && !['contestado', 'abrindo'].includes(p.cobranca?.estado), podeTrocar: p.pago && ['enviado', 'entregue'].includes(p.etapa), rastro: envios.rastro(cru), demo: dono && JSON.parse(cru.entrega).servico?.conexao === 'demonstracao', qr: copia ? await QRCode.toDataURL(copia, { margin: 1, width: 520, errorCorrectionLevel: 'M' }) : null };
  };
  const tentativas = limite(20, 10); const recusas = limite(10, 60); // cartão recusado conta à parte: quem testa cartão roubado para logo, e quem só errou ainda paga no Pix
  api.post('/pedidos/:codigo/pagar', async (q, r) => {
    tentativas(q.ip); const p = banco.um('SELECT * FROM pedidos WHERE codigo = ?', q.params.codigo); if (!p) throw new Aviso('Não achei esse pedido. Confira o link.', 404); const c = q.body?.cartao;
    if (!p.documento && q.body?.documento) { const d = documentoLimpo(q.body.documento); banco.faz("UPDATE pedidos SET documento = ? WHERE id = ? AND documento = ''", d, p.id); }
    if (c) recusas(q.ip, true); const feito = await pagamentos.abrir(p, q.body?.meio, { dono: eDono(q), base: endereco(q), cartao: c ? { token: String(c.token || ''), parcelas: c.parcelas, bandeira: String(c.bandeira || ''), emissor: String(c.emissor || ''), semJuros: c.semJuros === true } : null }).catch((e) => { if (c) recusas(q.ip); throw e; }); if (c && feito.estado === 'recusado') recusas(q.ip);
    r.json(await paraCliente(p.codigo, eDono(q)));
  });
  // ---- cancelar, trocar e devolver: quem compra faz sozinho, pela mesma página da compra
  const muitasTrocas = limite(20, 10); const muitasFotos = limite(30, 30); const fotosDoPedido = limite(30, 24 * 60); const meu = (q) => { const p = banco.um('SELECT * FROM pedidos WHERE codigo = ?', q.params.codigo); if (!p) throw new Aviso('Não achei esse pedido. Confira o link.', 404); return p; };
  api.post('/pedidos/:codigo/cancelar', async (q, r) => { muitasTrocas(q.ip); const p = meu(q); const v = await paraCliente(p.codigo, eDono(q)); if (!v.podeCancelar) throw new Aviso('Este pedido não dá mais para cancelar por aqui. Fale com a loja.', 409); await pagamentos.cancelar(p.id, { cliente: true }); envios.soltar(p.id); r.json(await paraCliente(p.codigo, eDono(q))); });
  api.get('/pedidos/:codigo/troca', (q, r) => r.json(trocas.abrir(meu(q))));
  api.post('/pedidos/:codigo/fotos', express.raw({ type: ['image/*', 'application/octet-stream'], limit: '8mb' }), (q, r) => { muitasFotos(q.ip); trocas.abrir(meu(q)); fotosDoPedido(q.params.codigo); r.status(201).json({ arquivo: guardarFoto(banco, q.body) }); });
  api.post('/pedidos/:codigo/avaliar/fotos', express.raw({ type: ['image/*', 'application/octet-stream'], limit: '8mb' }), (q, r) => { muitasFotos(q.ip); if (!avaliacoes.doPedido(meu(q)).length) throw new Aviso('Dá para avaliar depois que o pedido chegar.', 409); fotosDoPedido(q.params.codigo); r.status(201).json({ arquivo: guardarFoto(banco, q.body) }); });
  api.post('/pedidos/:codigo/avaliar', async (q, r) => { muitasTrocas(q.ip); const p = meu(q); const antes = banco.um('SELECT estado FROM avaliacoes WHERE pedido_id = ? AND produto_id = ?', p.id, Number(q.body?.produto) || 0); const novo = !antes || antes.estado === 'escondida'; const v = avaliacoes.dar(p, q.body || {}); if (novo && !p.teste) avisos.avaliou(banco.um('SELECT id FROM avaliacoes WHERE pedido_id = ? AND produto_id = ?', p.id, q.body.produto).id); r.json({ ...v, pedido: await paraCliente(p.codigo, eDono(q)) }); });
  api.post('/pedidos/:codigo/trocas', async (q, r) => { muitasTrocas(q.ip); const p = meu(q); const id = trocas.pedir(p, q.body || {}, { dono: false }); await tarefas.rodar(); r.status(201).json(trocas.ver(id)); });
  api.post('/pedidos/:codigo/trocas/:id/desistir', async (q, r) => { muitasTrocas(q.ip); await trocas.desistir(trocas.doCliente(q.params.codigo, Number(q.params.id)).id); r.json({ ok: true }); });
  api.post('/pedidos/:codigo/trocas/:id/mudar', async (q, r) => { muitasTrocas(q.ip); await trocas.mudar(trocas.doCliente(q.params.codigo, Number(q.params.id)).id, q.body?.quer); r.json({ ok: true }); });
  const arquivo = (r, a) => { if (a.tipo === 'html') return r.type('html').send(a.corpo); return r.set('Content-Disposition', `${a.tipo === 'pdf' ? 'inline' : 'attachment'}; filename="${a.nome}"`).type(a.tipo).send(a.corpo); };
  api.get('/pedidos/:codigo/notas/:arquivo', async (q, r) => { const m = q.params.arquivo.match(/^(\d+)\.(pdf|xml)$/); if (!m) throw new Aviso('Essa nota não existe.', 404); muitasFotos(q.ip); arquivo(r, await notas.arquivo(Number(m[1]), m[2], q.params.codigo)); });
  api.get('/pedidos/:codigo', async (q, r) => r.json(await paraCliente(q.params.codigo, eDono(q))));

  // ---- a área de quem compra
  const pediuDaqui = limite(12, 30); const pediuPara = limite(5, 60); const pediuParaTodos = limite(15, 60); const erraAqui = limite(30, 15);
  /** O código só vale no navegador que pediu. Assim ninguém gasta as tentativas do código de outra pessoa, nem troca o dela por um novo. */
  const BILHETE = 'loja_codigo'; const novoBilhete = (q, r) => { const b = crypto.randomBytes(18).toString('base64url'); r.cookie(BILHETE, b, { httpOnly: true, sameSite: 'lax', secure: q.secure, maxAge: 15 * 6e4, path: '/api' }); return b; }; const bilhete = (q) => biscoito(q, BILHETE) || '-';
  const contaDela = (e, q) => { const c = compradores.conta(e); return c && { ...c, clube: clube.dela(e, eDono(q)) }; };
  api.get('/conta', (q, r) => { const e = cliente(q); r.json({ conta: e ? contaDela(e, q) : null }); });
  api.post('/conta/codigo', async (q, r) => {
    const dono = eDono(q); if (!avisos.pronto() && !dono) throw new Aviso('A loja ainda não abriu a área do cliente.', 409);
    const { email, codigo } = (() => { pediuDaqui(q.ip); const e = String(q.body?.email || '').trim().toLowerCase(); pediuPara(`${faixa(q.ip)} ${e}`); pediuParaTodos(e); return compradores.pedir(e, novoBilhete(q, r)); })();
    // Sem e-mail conectado, só o dono chega aqui: ele vê o código na tela para conhecer a área.
    if (!avisos.pronto()) return r.json({ mostrar: codigo });
    try { await avisos.codigo(email, codigo); } catch (e) { if (!('definitivo' in e)) throw e; console.error(`Código de entrada: ${e.message}`); throw new Aviso('Não consegui mandar o código agora. Confira o e-mail ou tente daqui a pouco.', 502); }
    return r.json({ ok: true });
  });
  api.post('/conta/entrar', (q, r) => { erraAqui(q.ip); const s = compradores.entrar(q.body?.email, q.body?.codigo, bilhete(q)); r.cookie(COMPRA, s, { httpOnly: true, sameSite: 'lax', secure: q.secure, maxAge: compradores.dias * 864e5, path: '/' }); r.json({ conta: contaDela(compradores.quem(s), q) }); });
  api.post('/conta/sair', (q, r) => { const s = biscoito(q, COMPRA); if (s) compradores.sair(s); r.clearCookie(COMPRA, { path: '/' }); r.json({ conta: null }); });
  const minha = (f) => (q, r) => { const e = cliente(q); if (!e) throw new Aviso('Entre de novo para continuar.', 401); f(e, q, r); if (!r.headersSent) r.json({ conta: contaDela(e, q) }); };
  api.put('/conta', minha((e, q) => { const queria = Boolean(banco.um('SELECT 1 FROM inscritos WHERE email = ?', e)); compradores.salvar(e, q.body || {}); parceiros.contato(e, q.body?.novidades && !queria ? { quis: true } : {}); }));
  api.post('/conta/viu', minha((e, q) => compradores.viu(e, String(q.body?.codigo ?? ''))));
  api.post('/conta/enderecos', minha((e, q) => compradores.guardarEndereco(e, q.body)));
  api.put('/conta/enderecos/:id', minha((e, q) => compradores.guardarEndereco(e, q.body, Number(q.params.id))));
  api.delete('/conta/enderecos/:id', minha((e, q) => compradores.tirarEndereco(e, Number(q.params.id))));
  api.delete('/conta', minha((e, q, r) => { compradores.apagar(e); r.clearCookie(COMPRA, { path: '/' }); r.json({ conta: null }); }));

  // ---- o clube, para quem compra
  const muitoClube = limite(20, 10); const noClube = (f) => async (q, r) => { muitoClube(q.ip); const e = cliente(q); if (!e) throw new Aviso('Entre na sua conta para continuar.', 401); r.json(await f(e, q.body || {}, eDono(q), q)); };
  const noCartao = async (q, d, f) => { if (!d.cartao) return f(); recusas(q.ip, true); try { return await f(); } catch (e) { recusas(q.ip); throw e; } };
  api.get('/clube', async (q, r) => { const e = cliente(q); r.json({ clube: e ? await clube.fresca(e, eDono(q)) : null }); });
  api.post('/clube', noClube(async (e, d, dono, q) => ({ clube: await noCartao(q, d, () => clube.assinar(e, { nome: compradores.conta(e)?.nome, cartao: d.cartao ? String(d.cartao) : null, pagador: d.pagador, base: endereco(q), dono })) })));
  api.post('/clube/pular', noClube(async (e, d, dono) => ({ clube: await clube.pular(e, d.meses, dono) }))); api.post('/clube/voltar', noClube(async (e, d, dono) => ({ clube: await clube.voltar(e, dono) })));
  api.post('/clube/cancelar', noClube(async (e, d, dono) => ({ clube: await clube.cancelar(e, d.devolver === true, dono) }))); api.post('/clube/desfazer', noClube(async (e, d, dono) => ({ clube: await clube.desfazer(e, dono) })));
  api.post('/clube/cartao', noClube((e, d, dono, q) => noCartao(q, d, () => clube.cartao(e, d.cartao ? String(d.cartao) : null, endereco(q), dono))));

  // ---- entrar
  const muitasSenhas = limite(10, 15); const errosDaConta = limite(100, 60);
  api.get('/eu', (q, r) => { const c = gente.quem(segredo(q)); r.json({ conta: c ? { nome: c.nome, email: c.email, cargo: c.cargo } : null, nova: !gente.temConta() || Boolean(teste && !c), teste: Boolean(teste), testar: Boolean(teste || testar), porEmail: avisos.pronto() }); });
  const doTerminal = (c) => { if (!(teste ? teste.confere(c) : gente.codigoConfere(c))) throw new Aviso('Esse código não é o que apareceu no terminal.', 403); };
  api.post('/testar', async (q, r) => {
    muitasSenhas(q.ip); if (!teste && (gente.temConta() || !testar)) throw new Aviso('Esta loja já tem dono. Entre com a sua conta.', 409);
    doTerminal(q.body?.codigo); sentar(q, r, teste ? gente.entrarComoDono() : await testar()); r.json({ ok: true });
  });
  /** Chega de testar: apaga a loja de teste e volta para o primeiro acesso. */
  api.post('/teste/sair', async (q, r) => {
    if (!teste) throw new Aviso('A loja de teste já foi embora.', 409); const c = gente.quem(segredo(q)); if (!c || c.cargo) { muitasSenhas(q.ip); doTerminal(q.body?.codigo); }
    r.clearCookie(COOKIE, { path: '/' }); r.clearCookie(COMPRA, { path: '/' }); r.json({ codigo: await teste.sair() });
  });
  if (banco.teste) api.post('/painel/demonstracao/:codigo', async (q, r) => { muitasSenhas(q.ip, true); await pagamentos.simular(q.params.codigo, q.body?.resultado); r.json({ ok: true }); });
  api.post('/comecar', async (q, r) => {
    muitasSenhas(q.ip); const d = q.body || {};
    if (gente.temConta()) throw new Aviso('Esta loja já tem dono. Entre com a sua conta.', 409);
    if (!gente.codigoConfere(d.codigo)) throw new Aviso('Esse código não é o que apareceu no terminal.', 403);
    if (!TIPOS.some((t) => t.id === d.tipo)) throw new Aviso('Escolha o tipo da loja.');
    const nova = lojaPadrao(d.tipo, texto(d.loja, 40, 'Nome da loja', true)); const s = await gente.criar(d);
    banco.guardar('loja', nova); if (d.exemplos) porExemplos(banco, nova.tipo);
    sentar(q, r, s); r.status(201).json({ ok: true });
  });
  api.post('/entrar', async (q, r) => { muitasSenhas(q.ip); const de = `conta ${String(q.body?.email ?? '').trim().toLowerCase().slice(0, 160)}`; errosDaConta(de, true); sentar(q, r, await gente.entrar(q.body?.email, q.body?.senha).catch((x) => { errosDaConta(de); throw x; })); r.json({ ok: true }); });
  // Esqueceu a senha. A resposta é igual com e sem conta: a tela não conta quais e-mails existem.
  const pedeSenha = limite(5, 60); const pedeSenhaDe = limite(5, 60);
  api.post('/senha/codigo', (q, r) => {
    if (!avisos.pronto()) throw new Aviso('A loja ainda não conectou o e-mail dela.', 409); pedeSenha(q.ip); const e = emailDeConta(q.body?.email); pedeSenhaDe(`${faixa(q.ip)} ${e}`); pediuParaTodos(`painel ${e}`); const b = novoBilhete(q, r);
    if (gente.tem(e)) avisos.codigo(e, compradores.gerar(`painel:${b}|${e}`), true).catch((x) => console.error('Código da senha:', x.message)); r.json({ ok: true });
  });
  api.post('/senha/nova', async (q, r) => { muitasSenhas(q.ip); const e = emailDeConta(q.body?.email); sentar(q, r, await gente.senhaPeloEmail(e, q.body?.senha, () => compradores.conferir(`painel:${bilhete(q)}|${e}`, q.body?.codigo))); r.json({ ok: true }); });
  api.post('/sair', (q, r) => { const s = segredo(q); if (s) gente.sair(s); r.clearCookie(COOKIE, { path: '/' }); r.json({ ok: true }); });

  // ---- painel: daqui para baixo só com login
  const painel = express.Router();
  painel.use((q, r, n) => { q.conta = gente.quem(segredo(q)); if (!q.conta) throw new Aviso('Entre de novo para continuar.', 401);
    // "Ver como": o dono enxerga o painel com os olhos de um cargo. O servidor corta igual, e nada que ele clicar é gravado.
    const olha = q.get('x-ver-como'); if (olha && !q.conta.cargo) { if (q.method !== 'GET') throw new Aviso('Você está só olhando. Volte para a sua conta para mexer.', 409); q.conta = { ...q.conta, cargo: cargos.um(Number(olha)), olhando: true }; }
    if (!podeIr(q.conta.cargo, q.method, q.path)) throw new Aviso('O seu cargo não faz isso. Fale com quem cuida da loja.', 403); comoQuem(q.conta.nome, n); });
  painel.get('/tudo', (q, r) => { if (!q.conta.cargo) avisos.lembrarSite(endereco(q)); const l = loja(); vencerPedidos(banco, l.regras.expira); const recebe = pagamentos.opcoes(l); const { cargo } = q.conta; r.json(podarTudo(cargo, { teste: Boolean(teste), novaVersao: cargo ? null : versao?.painel().nova?.versao ?? null, loja: l, clube: { ...clube.numeros(), pessoas: clube.listar(), cobra: clube.quem(l)?.nome ?? null }, sacolas: lembretes.painel(), avaliacoes: avaliacoes.listar(), trocas: trocas.listar({ vivas: true }), dinheiro: busca.dinheiroParado(), notaLigada: Boolean(banco.teste) || conexoes.ligadas('nota').length > 0, falados: busca.falados(), carteiro: avisos.pronto(), comZap: parceiros.comZap(), recebe: { pix: recebe.pix?.nome ?? null, cartao: recebe.cartao?.nome ?? null }, conta: { nome: q.conta.nome, email: q.conta.email, cargo }, equipe: equipe.resumo(q.conta), produtos: doPainel(banco), pedidos: listarPedidos(banco), clientes: banco.um("SELECT COUNT(DISTINCT telefone) AS n FROM pedidos WHERE telefone <> ''").n, colecoes: listarColecoes(banco), cupons: listarCupons(banco), juntos: listarJuntos(banco), campanhas: listarCampanhas(banco, agora()), inscritos: banco.todos('SELECT email, quando FROM inscritos ORDER BY quando DESC') })); });
  // ---- achar e abrir: a tela pede uma página por vez
  const corta = (q, d) => ({ ...d, pedidos: d.pedidos.map((p) => podarPedido(q.conta.cargo, p)) });
  const acha = (q) => ({ contato: tem(q.conta.cargo, 'contato') }); // quem não vê telefone, CPF e e-mail também não acha por eles: achar é um jeito de descobrir
  painel.get('/pedidos', (q, r) => r.json(corta(q, busca.pedidos(q.query, acha(q))))); painel.get('/planilha/pedidos', (q, r) => r.json(corta(q, busca.pedidos({ ...q.query, pagina: 0 }, { por: 20000, ...acha(q) }))));
  painel.get('/pedidos/ritmo', (q, r) => r.json(busca.ritmo())); painel.put('/pedidos/:numero/prazo', (q, r) => { mudarPrazo(banco, Number(q.params.numero), q.body?.dia, diaDaqui(agora())); r.json({ ok: true }); });
  painel.get('/pedidos/:numero', (q, r) => r.json(podarPedido(q.conta.cargo, busca.pedido(Number(q.params.numero)))));
  // É um link que a pessoa clica, então só vale clicado de dentro do painel: outro site não cria conversa em nome dela.
  painel.get('/conversar', async (q, r) => { if (!['same-origin', undefined].includes(q.get('sec-fetch-site'))) throw new Aviso('Abra pelo painel da loja.', 403); const t = String(q.query.telefone ?? ''); if (!/^\d{10,11}$/.test(t)) throw new Aviso('Esse telefone está incompleto.'); r.set('Referrer-Policy', 'no-referrer').set('Cache-Control', 'no-store').redirect(await parceiros.conversar(t, texto(q.query.texto, 2000, 'Mensagem'))); });
  painel.get('/pedidos/:numero/zap', (q, r) => r.json(podarPedido(q.conta.cargo, busca.pedido(Number(q.params.numero)))?.telefone ? parceiros.doPedido(Number(q.params.numero)) : null));
  // Quem não vê telefone recebe um apelido no lugar: abre a ficha da pessoa e não conta o número.
  const apelido = (t) => { let sal = banco.ler('sal-dos-apelidos'); if (!sal) { sal = crypto.randomBytes(24).toString('hex'); banco.guardar('sal-dos-apelidos', sal); } return t && `c-${crypto.createHmac('sha256', sal).update(t).digest('hex').slice(0, 20)}`; };
  painel.param('telefone', (q, r, n, v) => { if (/^c-[0-9a-f]{20}$/.test(v)) q.params.telefone = banco.todos('SELECT DISTINCT telefone FROM pedidos').find((x) => apelido(x.telefone) === v)?.telefone ?? v; n(); });
  const semContato = (q, c) => (tem(q.conta.cargo, 'contato') ? c : { ...c, email: '', telefone: apelido(c.telefone) }); const semValor = (q, c) => (tem(q.conta.cargo, 'valores') ? c : { ...c, gastou: 0 });
  const pessoas = (q, x) => { const d = x.resumo ? { ...x, resumo: { ...x.resumo, melhores: x.resumo.melhores.map((c) => { const { email, ...m } = semValor(q, semContato(q, c)); return m; }) } } : x; return pessoasSem(q, d); }; const pessoasSem = (q, d) => ({ ...d, contas: { ...d.contas, vendido: tem(q.conta.cargo, 'valores') ? d.contas.vendido : 0 }, clientes: d.clientes.map((c) => semValor(q, semContato(q, c))), ...(d.resumo ? { resumo: tem(q.conta.cargo, 'valores') ? d.resumo : { ...d.resumo, valor: 0, parte: null, retorno: d.resumo.retorno && { ...d.resumo.retorno, vendeu: 0 } } } : {}) });
  painel.get('/clientes', (q, r) => r.json(pessoas(q, busca.clientes(q.query, acha(q))))); painel.get('/planilha/clientes', (q, r) => r.json(pessoas(q, busca.clientes({ ...q.query, pagina: 0 }, { por: 50000, ...acha(q) }))));
  painel.get('/clientes/:telefone', (q, r) => { const c = q.conta.cargo; const f = busca.ficha(q.params.telefone); r.json({ ...f, pedidos: f.pedidos.map((p) => ({ ...podarPedido(c, p), atrasado: p.atrasado, problema: p.problema })), trocas: f.trocas.map((t) => podarTroca(c, t)), ...(tem(c, 'valores') ? {} : { gastou: 0, media: 0, creditos: [] }), ...(tem(c, 'contato') ? {} : { emails: [], documento: '', telefone: apelido(f.telefone), sacola: f.sacola && { ...f.sacola, codigo: '' } }) }); });
  painel.get('/procurar', (q, r) => { const d = { q: q.query.q, por: 5 }; const c = q.conta.cargo; const [p, k] = [podeIr(c, 'GET', '/pedidos') ? busca.pedidos(d, acha(q)).pedidos : [], podeIr(c, 'GET', '/clientes') ? pessoas(q, busca.clientes(d, acha(q))).clientes : []]; r.json({ pedidos: p.map((x) => podarPedido(c, x)), clientes: k }); });
  painel.get('/trocas', (q, r) => { const d = busca.trocas(q.query, trocas.listar({ vivas: false }), acha(q)); r.json({ ...d, trocas: d.trocas.map((t) => podarTroca(q.conta.cargo, t)) }); });
  painel.get('/devolucoes', (q, r) => { const d = busca.devolucoes(q.query, acha(q)); r.json(tem(q.conta.cargo, 'contato') ? d : { ...d, lista: d.lista.map((x) => ({ ...x, telefone: '' })) }); });
  painel.post('/devolucoes/:id/de-novo', async (q, r) => r.json(await pagamentos.deNovo(Number(q.params.id)))); painel.post('/devolucoes/:id/por-fora', async (q, r) => { await pagamentos.porFora(Number(q.params.id)); r.json({ ok: true }); });
  // ---- corrigir um pedido e lançar venda à mão
  painel.post('/vendas', (q, r) => r.status(201).json(podarPedido(q.conta.cargo, correcoes.vender(q.body || {}, pagamentos.opcoes(loja())))));
  painel.put('/pedidos/:numero/endereco', (q, r) => { correcoes.endereco(Number(q.params.numero), q.body); r.json({ ok: true }); });
  painel.post('/pedidos/:numero/faltou', async (q, r) => { if (['devolver', 'credito'].includes(q.body?.como) && !tem(q.conta.cargo, 'devolver')) throw new Aviso('O seu cargo não devolve dinheiro. Marque que o cliente vai esperar, ou chame quem cuida do financeiro.', 403); r.json(await correcoes.faltou(Number(q.params.numero), q.body || {})); });
  painel.post('/clientes/:telefone/credito', (q, r) => r.status(201).json(correcoes.credito(q.params.telefone, q.body || {})));
  painel.post('/preparo', (q, r) => { const a = q.body?.acao; if (!['separado', 'embalado'].includes(a)) throw new Aviso('Não conheço essa ação.'); const l = numeros(q.body?.pedidos); let foi = 0; const nao = []; for (const n of l) try { andarPedido(banco, n, a); foi += 1; } catch (e) { if (!(e instanceof Aviso)) throw e; nao.push({ pedido: n, motivo: e.message }); } if (!foi) throw new Aviso(nao[0].motivo, 409); r.json({ foi, nao }); });
  // ---- equipe: só o dono
  painel.get('/equipe', (q, r) => r.json(cargos.listar())); painel.post('/equipe', async (q, r) => { await cargos.chamar(q.body || {}); r.status(201).json(cargos.listar()); }); painel.put('/equipe/:id', async (q, r) => { await cargos.mudar(Number(q.params.id), q.body || {}); r.json(cargos.listar()); }); painel.delete('/equipe/:id', (q, r) => { cargos.tirar(Number(q.params.id)); r.json(cargos.listar()); });
  // ---- a equipe entre si: calendário, mural e conversas
  const feito = (f, s = 200) => (q, r) => { r.status(s).json(f(q.conta, q.params, q.body || {}, q.query) ?? { ok: true }); }; const muitoPapo = limite(40, 1); const muitaCoisa = limite(60, 10);
  painel.get('/agenda', feito((c, p, d, b) => equipe.agenda.ver(c, b))); painel.get('/agenda/:id', feito((c, p) => equipe.um(c, p.id))); painel.post('/agenda', feito((c, p, d) => { muitaCoisa(`a${c.id}`); return equipe.agenda.marcar(c, d); }, 201)); painel.post('/agenda/conflitos', feito((c, p, d) => equipe.agenda.conflitos(c, d))); painel.put('/agenda/:id', feito((c, p, d) => equipe.agenda.mudar(c, p.id, d))); painel.post('/agenda/:id/responder', feito((c, p, d) => equipe.agenda.responder(c, p.id, d.resposta))); painel.post('/agenda/:id/cancelar', feito((c, p, d) => equipe.agenda.cancelar(c, p.id, d)));
  painel.get('/mural', feito((c) => equipe.mural.ver(c))); painel.post('/mural', feito((c, p, d) => { muitaCoisa(`m${c.id}`); return equipe.mural.pregar(c, d); }, 201)); painel.post('/mural/:id/ler', feito((c, p) => equipe.mural.ler(c, p.id))); painel.post('/mural/:id/fixar', feito((c, p, d) => equipe.mural.fixar(c, p.id, d.sim === true))); painel.post('/mural/:id/tirar', feito((c, p) => equipe.mural.tirar(c, p.id)));
  painel.get('/conversas', feito((c) => equipe.conversas.listar(c))); painel.get('/conversas/:sala', feito((c, p, d, b) => equipe.conversas.ver(c, p.sala, b))); painel.post('/conversas/:sala', feito((c, p, d) => { muitoPapo(`p${c.id}`); return equipe.conversas.mandar(c, p.sala, d); }, 201)); painel.post('/conversas/:sala/vi', feito((c, p, d) => equipe.conversas.vi(c, p.sala, d.ate))); painel.delete('/conversas/:sala/:id', feito((c, p) => equipe.conversas.apagar(c, p.sala, p.id)));
  painel.post('/cargos', (q, r) => r.status(201).json(cargos.salvar(null, q.body || {}))); painel.put('/cargos/:id', (q, r) => r.json(cargos.salvar(Number(q.params.id), q.body || {}))); painel.delete('/cargos/:id', (q, r) => { cargos.apagar(Number(q.params.id)); r.json(cargos.listar()); });
  painel.get('/juntos/ideias', (q, r) => r.json(saemJuntos(banco)));
  painel.get('/analises', (q, r) => { const { dias: d, ate } = periodoDe(q.query.dias, agora()); const x = { ...analises(banco, d, ate), lucro: lucroDoPeriodo(banco, loja(), d, ate), receber: aReceber(banco), mes: doMes(banco, loja().meta, agora()) }; if (!tem(q.conta.cargo, 'contato')) for (const y of x.receber.lista) y.telefone = ''; r.json(tem(q.conta.cargo, 'lucro') ? x : { ...x, lucro: null, produtos: x.produtos.map((p) => ({ ...p, lucro: null })) }); });
  const semFone = (q, l) => (tem(q.conta.cargo, 'contato') ? l : l.map((x) => ({ ...x, telefone: '', email: '', codigo: '' })));
  painel.get('/avaliacoes/calados', (q, r) => { const d = avaliacoes.calados(); r.json({ ...d, lista: semFone(q, d.lista) }); }); painel.post('/avaliacoes/pedir', (q, r) => r.status(201).json(avaliacoes.pedir(q.conta.nome)));
  painel.post('/sacolas/oferecer', (q, r) => r.status(201).json(lembretes.oferecer(q.body?.cupom || null, q.conta.nome)));
  painel.get('/clube/convidar', (q, r) => { const d = clube.convidar(); r.json({ ...d, lista: semFone(q, d.lista) }); }); painel.post('/clube/convidar', (q, r) => r.status(201).json(recados.convidar(q.conta.nome)));
  painel.put('/avaliacoes/:id', (q, r) => { avaliacoes.mudar(Number(q.params.id), q.body || {}); r.json({ ok: true }); });
  painel.put('/pedidos/:numero/frete', (q, r) => { custoDoFrete(banco, Number(q.params.numero), q.body?.custo ?? null); r.json({ ok: true }); });
  painel.post('/estoque', (q, r) => r.json({ mudou: mexerNoEstoque(banco, q.body?.linhas) }));
  painel.post('/colecoes', (q, r) => r.status(201).json(salvarColecao(banco, null, q.body || {})));
  painel.put('/colecoes/:id', (q, r) => r.json(salvarColecao(banco, Number(q.params.id), q.body || {})));
  painel.delete('/colecoes/:id', (q, r) => { apagarColecao(banco, Number(q.params.id)); r.json({ ok: true }); });
  painel.post('/juntos', (q, r) => r.status(201).json(podarPromo(q.conta.cargo, salvarJunto(banco, null, q.body || {}))));
  painel.put('/juntos/:id', (q, r) => r.json(podarPromo(q.conta.cargo, salvarJunto(banco, Number(q.params.id), q.body || {}))));
  painel.delete('/juntos/:id', (q, r) => { apagarJunto(banco, Number(q.params.id)); r.json({ ok: true }); });
  painel.post('/campanhas', (q, r) => r.status(201).json(podarPromo(q.conta.cargo, salvarCampanha(banco, null, q.body || {}, agora()))));
  painel.put('/campanhas/:id', (q, r) => r.json(podarPromo(q.conta.cargo, salvarCampanha(banco, Number(q.params.id), q.body || {}, agora()))));
  painel.delete('/campanhas/:id', (q, r) => { apagarCampanha(banco, Number(q.params.id)); r.json({ ok: true }); });
  painel.post('/cupons', (q, r) => r.status(201).json(podarPromo(q.conta.cargo, salvarCupom(banco, null, q.body || {}))));
  painel.put('/cupons/:id', (q, r) => r.json(podarPromo(q.conta.cargo, salvarCupom(banco, Number(q.params.id), q.body || {}))));
  painel.delete('/cupons/:id', (q, r) => { apagarCupom(banco, Number(q.params.id)); r.json({ ok: true }); });
  painel.put('/pedidos/:numero/nota', (q, r) => { anotarPedido(banco, Number(q.params.numero), q.body?.nota); r.json({ ok: true }); });
  painel.get('/recados', (q, r) => r.json(recados.conta(q.query.filtro))); painel.post('/recados', (q, r) => r.status(201).json(recados.enviar(q.body || {}, q.conta.nome)));
  painel.post('/clientes/:telefone/falei', (q, r) => { falouCom(banco, q.params.telefone, q.conta.nome, q.body?.motivo ?? ''); r.json({ ok: true }); });
  painel.put('/clientes/:telefone/nota', (q, r) => { anotarCliente(banco, q.params.telefone, q.body?.nota); r.json({ ok: true }); });
  const muitosTestes = limite(20, 10);
  painel.get('/estrelas', async (q, r) => r.json(await comunidade.estrelas())); painel.get('/ranking', async (q, r) => r.json(await comunidade.ranking(q.query.pagina)));
  painel.get('/ranking/logo/:nome', async (q, r) => { const { tipo, corpo } = await comunidade.logo(q.params.nome); r.set({ 'Content-Type': tipo, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' }).send(corpo); });
  const daVersao = () => ({ ...versao?.painel(), copias: copias.listar() });
  painel.get('/versao', (q, r) => r.json(daVersao()));
  painel.post('/versao/procurar', async (q, r) => { muitosTestes(q.conta.id); await versao?.procurar(); r.json(daVersao()); });
  painel.post('/versao/atualizar', (q, r) => { if (!versao) throw new Aviso('Esta loja não atualiza por aqui.', 409); versao.atualizar(q.body?.versao); r.status(202).json(daVersao()); });
  painel.get('/copia', (q, r) => copias.baixar(r));
  painel.get('/conexoes', (q, r) => r.json({ catalogo: { endereco: `${loja().avisos.site || endereco(q)}/catalogo.xml`, produtos: doCatalogo(banco, agora()).length }, conexoes: conexoes.listar(), problemas: tarefas.problemas() }));
  painel.put('/conexoes/:id', async (q, r) => { muitosTestes(q.conta.id); const x = await conexoes.salvar(q.params.id, q.body); if (q.params.id === 'sefaz') { notas.emitir('certificado'); tarefas.rodar().catch(console.error); } r.json(x); });
  painel.post('/conexoes/:id/testar', async (q, r) => { muitosTestes(q.conta.id); r.json(await conexoes.testar(q.params.id)); });
  painel.post('/conexoes/:id/ligar', (q, r) => r.json(conexoes.ligar(q.params.id, Boolean(q.body?.ligada))));
  painel.delete('/conexoes/:id', (q, r) => { conexoes.esquecer(q.params.id); parceiros.esquecer(q.params.id); r.json({ ok: true }); });
  painel.get('/conexoes/:id/levar', (q, r) => r.json(parceiros.quantos(q.params.id))); painel.post('/conexoes/:id/levar', (q, r) => { const x = parceiros.levar(q.params.id); tarefas.rodar().catch(console.error); r.status(202).json(x); });
  painel.post('/tarefas/:id/de-novo', (q, r) => { if (!tarefas.deNovo(Number(q.params.id))) throw new Aviso('Essa tarefa não está parada.', 409); tarefas.rodar().catch(console.error); r.json({ ok: true }); });
  painel.post('/avisos/:tipo/previa', (q, r) => r.json(avisos.previa(q.params.tipo, q.body?.recado, endereco(q))));
  painel.post('/avisos/:tipo/teste', async (q, r) => { muitosTestes(q.conta.id); try { r.json({ para: await avisos.provar(q.params.tipo, q.body?.recado) }); } catch (e) { throw 'definitivo' in e ? new Aviso(e.message, 502) : e; } });
  painel.get('/conexoes/parcelas', async (q, r) => { const v = Number(q.query.valor); if (!Number.isInteger(v) || v < 1500 || v > 5_000_000) throw new Aviso('Confira o valor.'); const c = pagamentos.opcoes(loja(), true).cartao; r.json({ quem: c?.id ?? null, custos: c?.custos ? await c.custos(c.segredos, v, { buscar }).catch(() => []) : [] }); });
  painel.put('/ajustes/:parte', (q, r) => r.json(podarLoja(q.conta.cargo, salvarAjustes(banco, q.params.parte, q.body))));
  painel.post('/produtos', (q, r) => { const p = salvarProduto(banco, null, { ...q.body, exemplo: false }); clube.anunciar(p.id); r.status(201).json(podarProduto(q.conta.cargo, p)); });
  painel.put('/produtos/:id', (q, r) => { const { cargo } = q.conta; const id = Number(q.params.id); const d = { ...q.body }; if (!tem(cargo, 'lucro')) d.custo = banco.um('SELECT custo FROM produtos WHERE id = ?', id)?.custo ?? null; const p = salvarProduto(banco, id, d); clube.anunciar(p.id); r.json(podarProduto(cargo, p)); }); // quem não vê o custo não apaga ele sem querer
  painel.delete('/produtos/:id', (q, r) => { apagarProduto(banco, Number(q.params.id)); r.json({ ok: true }); });
  painel.post('/exemplos', (q, r) => { porExemplos(banco, loja().tipo); r.json({ ok: true }); });
  painel.delete('/exemplos', (q, r) => r.json({ tirados: tirarExemplos(banco) }));
  painel.post('/fotos', express.raw({ type: ['image/*', 'application/octet-stream'], limit: '10mb' }), (q, r) => r.status(201).json({ arquivo: guardarFoto(banco, q.body, q.query.solta === '1') }));
  painel.get('/recorte', (q, r) => r.json(recorte.estado()));
  painel.post('/recorte/baixar', (q, r) => r.json(recorte.baixar()));
  painel.post('/recorte', express.raw({ type: 'application/octet-stream', limit: '4mb' }), async (q, r) => r.type('application/octet-stream').send(await recorte.mascara(q.body)));
  painel.post('/demonstracao/:codigo', async (q, r) => { await pagamentos.simular(q.params.codigo, q.body?.resultado); r.json({ ok: true }); });
  // ---- frete e despacho
  function numeros(v) { const l = [...new Set((Array.isArray(v) ? v : []).map(Number))]; if (!l.length || l.length > 100 || !l.every(Number.isInteger)) throw new Aviso('Escolha de 1 a 100 pedidos.'); return l; }
  painel.get('/frete', (q, r) => r.json({ transportadora: conexoes.ligadas('frete')[0]?.nome ?? null, custo: fretes.custo() }));
  painel.post('/frete/provar', async (q, r) => { muitosTestes(q.conta.id); r.json(await fretes.provar(q.body?.cep)); });
  painel.post('/frete/simular', (q, r) => r.json(fretes.simular(regraLimpa({ ...q.body, nome: 'Simulação' }))));
  painel.post('/envios/imprimir', async (q, r) => r.json({ url: await envios.imprimir(numeros(q.body?.pedidos)) }));
  painel.post('/envios/postar', (q, r) => r.json({ foi: envios.postar(numeros(q.body?.pedidos)) }));
  // Quem não vê valores compra pelo nome da entrega: o preço não vai para a tela dele, e por isso não tem o que conferir.
  const semPreco = (q, d) => (tem(q.conta.cargo, 'valores') ? d : { ...d, ...(d.cobrado === undefined ? {} : { cobrado: 0 }), ...(d.volta ? { volta: { ...d.volta, dinheiro: 0 } } : {}), ...(d.opcoes ? { opcoes: d.opcoes.map((x) => ({ ...x, preco: 0 })) } : {}), ...(d.lista ? { lista: d.lista.map((x) => ({ ...x, preco: 0 })) } : {}) });
  const comVisto = (q) => (tem(q.conta.cargo, 'valores') ? q.body || {} : { ...q.body, visto: Number.MAX_SAFE_INTEGER });
  painel.get('/etiquetas/papel', async (q, r) => r.type('html').send(await envios.papel(numeros(String(q.query.pedidos ?? '').split(',')), naFolha(q.conta.cargo))));
  painel.get('/pedidos/:numero/previa', async (q, r) => r.json(await envios.previa(Number(q.params.numero), naFolha(q.conta.cargo))));
  painel.get('/pedidos/:numero/etiqueta', async (q, r) => r.json(semPreco(q, await envios.opcoes(Number(q.params.numero)))));
  painel.post('/pedidos/:numero/etiqueta', async (q, r) => { if (q.body?.documento) banco.faz("UPDATE pedidos SET documento = ? WHERE id = ? AND documento = ''", documentoLimpo(q.body.documento), Number(q.params.numero)); await envios.comprar(Number(q.params.numero), comVisto(q)); r.json({ ok: true }); });
  painel.delete('/pedidos/:numero/etiqueta', async (q, r) => { await envios.cancelar(Number(q.params.numero)); r.json({ ok: true }); });
  painel.get('/pedidos/:numero/rastro', (q, r) => r.json({ rastro: envios.rastro(banco.um('SELECT * FROM pedidos WHERE id = ?', Number(q.params.numero)) ?? {}) }));
  painel.post('/pedidos/:numero/rastro', (q, r) => { envios.anotar(Number(q.params.numero), q.body || {}); r.json({ ok: true }); });
  painel.post('/pedidos/:numero/problema', (q, r) => { envios.problema(Number(q.params.numero), q.body?.motivo ?? null); r.json({ ok: true }); });
  painel.delete('/pedidos/:numero/rastro/:id', (q, r) => { envios.tirar(Number(q.params.numero), Number(q.params.id)); r.json({ ok: true }); });
  painel.post('/pedidos/:numero/simular', (q, r) => { envios.simular(Number(q.params.numero)); r.json({ ok: true }); });
  painel.post('/pedidos/:numero/enviado', (q, r) => { const n = Number(q.params.numero); const p = andarPedido(banco, n, 'enviado', q.body || {}); envios.porFora(n, q.body?.rastreio); r.json(podarPedido(q.conta.cargo, p)); });
  painel.post('/pedidos/:numero/devolver', async (q, r) => { await pagamentos.devolver(Number(q.params.numero), q.body?.valor); r.json({ ok: true }); });
  painel.post('/pedidos/:numero/cancelado', async (q, r) => { await pagamentos.cancelar(Number(q.params.numero)); envios.soltar(Number(q.params.numero)); r.json({ ok: true }); });
  // ---- clube
  painel.post('/clube/simular', (q, r) => r.json(clube.simular(clubeLimpo(q.body))));
  painel.post('/clube/:id/cancelar', async (q, r) => { await clube.cancelarPeloDono(Number(q.params.id)); r.json({ ok: true }); });
  painel.post('/clube/cobrancas/:id/devolver', async (q, r) => { await clube.devolver(Number(q.params.id)); r.json({ ok: true }); });
  painel.post('/clube/:id/demonstracao', async (q, r) => { if (!['pagar', 'recusar', 'mes'].includes(q.body?.oque)) throw new Aviso('Não conheço esse passo.'); await clube.simularPasso(Number(q.params.id), q.body.oque); r.json({ ok: true }); });
  // ---- trocas e notas
  painel.post('/pedidos/:numero/trocas', async (q, r) => { const p = banco.um('SELECT * FROM pedidos WHERE id = ?', Number(q.params.numero)); if (!p) throw new Aviso('Esse pedido não existe.', 404); r.status(201).json({ id: trocas.pedir(p, q.body || {}, { dono: true }) }); });
  painel.get('/trocas/:id', (q, r) => { const t = trocas.listar({ id: Number(q.params.id) })[0]; if (!t) throw new Aviso('Essa troca não existe.', 404); r.json(podarTroca(q.conta.cargo, t)); });
  painel.get('/trocas/:id/opcoes', async (q, r) => r.json(semPreco(q, await trocas.opcoes(Number(q.params.id)))));
  const daTroca = (f) => async (q, r) => { const id = Number(q.params.id); await f(id, q.body || {}, q); const t = trocas.ver(id, true); if (t.estado === 'feita') notas.devolver(id, true); await tarefas.rodar(); r.json(podarTroca(q.conta.cargo, trocas.ver(id, true))); };
  const comDinheiro = (termina) => (q, r, n) => { const t = trocas.ver(Number(q.params.id)); if (t.quer !== 'troca' && (termina || q.body?.como === 'nada') && !tem(q.conta.cargo, 'devolver')) throw new Aviso('O seu cargo não devolve dinheiro. Quem cuida do financeiro termina esta.', 403); n(); };
  painel.post('/trocas/:id/aprovar', comDinheiro(false), daTroca((id, d, q) => trocas.aprovar(id, { ...d, visto: comVisto(q).visto }))); painel.post('/trocas/:id/recusar', daTroca((id, d) => trocas.recusar(id, d.resposta))); painel.post('/trocas/:id/codigo', daTroca((id, d) => trocas.codigo(id, d.codigo)));
  painel.post('/trocas/:id/chegou', daTroca((id) => trocas.chegou(id))); painel.post('/trocas/:id/terminar', comDinheiro(true), daTroca((id, d) => trocas.terminar(id, d))); painel.post('/trocas/:id/mudar', daTroca((id, d) => trocas.mudar(id, d.quer))); painel.post('/trocas/:id/simular', daTroca((id) => trocas.simular(id)));
  painel.post('/trocas/:id/nota', async (q, r) => { notas.devolver(Number(q.params.id)); await tarefas.rodar(); r.json({ ok: true }); });
  painel.post('/notas/:id/carta', async (q, r) => { await notas.corrigir(Number(q.params.id), q.body?.texto); r.json({ ok: true }); });
  painel.get('/notas', (q, r) => r.json(busca.notas(q.query, Boolean(banco.teste) || conexoes.ligadas('nota').length > 0, acha(q))));
  painel.get('/ncm', (q, r) => r.json(procurarNcm(q.query.q)));
  painel.get('/notas/resolver/:pedido', (q, r) => { const x = notas.resolver(Number(q.params.pedido), Number(q.query.troca) || null); const { cargo } = q.conta; r.json({ ...x, podeLoja: pode(cargo, 'configuracoes', 2), ...(tem(cargo, 'contato') ? {} : { telefone: '', documento: '' }) }); });
  painel.post('/notas/arrumar', async (q, r) => {
    const d = q.body || {}; if (d.loja) { if (!pode(q.conta.cargo, 'configuracoes', 2)) throw new Aviso('O seu cargo não muda os dados da loja. Fale com quem cuida dela.', 403); const l = loja(); const cnpj = String(d.loja.cnpj ?? l.contato.documento); if (d.loja.cnpj !== undefined && !cnpjValido(cnpj.toUpperCase().replace(/[^0-9A-Z]/g, ''))) throw new Aviso('Confira o CNPJ da loja.'); if (d.loja.cnpj !== undefined) salvarAjustes(banco, 'contato', { contato: { ...l.contato, documento: cnpj } }); if (d.loja.ie !== undefined || d.loja.origem) salvarAjustes(banco, 'frete', { frete: { ...l.frete, ie: d.loja.ie ?? l.frete.ie, origem: d.loja.origem ?? l.frete.origem } }); }
    const x = notas.arrumar(Number(d.pedido), Number(d.troca) || null, d); await tarefas.rodar(); r.json(x);
  });
  painel.post('/notas/emitir', (q, r) => { const x = notas.emitir(q.body?.quais); tarefas.rodar().catch(console.error); r.json(x); });
  painel.get('/notas/meses', (q, r) => r.json(notas.meses()));
  painel.get('/notas/mes/:mes', (q, r) => { const m = q.params.mes.match(/^(\d{4}-\d{2})\.zip$/); if (!m) throw new Aviso('Esse mês não existe.', 404); arquivo(r, notas.pacote(m[1])); });
  painel.delete('/notas/:id', async (q, r) => { notas.cancelar(Number(q.params.id)); await tarefas.rodar(); r.json({ ok: true }); });
  painel.get('/notas/:arquivo', async (q, r) => { const m = q.params.arquivo.match(/^(\d+)\.(pdf|xml|carta)$/); if (!m) throw new Aviso('Essa nota não existe.', 404); arquivo(r, await notas.arquivo(Number(m[1]), m[2])); });
  painel.delete('/clientes/:telefone', (q, r) => r.json({ pedidos: apagarCliente(banco, q.params.telefone) }));
  painel.post('/pedidos/:numero/:acao', (q, r) => r.json(podarPedido(q.conta.cargo, andarPedido(banco, Number(q.params.numero), q.params.acao, q.body || {}))));
  painel.post('/senha', async (q, r) => { muitasSenhas(q.ip); await gente.trocarSenha(q.conta.id, q.body?.atual, q.body?.nova, segredo(q)); r.json({ ok: true }); });
  api.use('/painel', painel);
  api.use(() => { throw new Aviso('Esse endereço não existe.', 404); });
  app.use('/api', api);

  // ---- arquivos
  app.get('/fotos/:arquivo', (q, r) => {
    if (!ENVIADA.test(q.params.arquivo)) return r.sendStatus(404);
    return r.sendFile(q.params.arquivo, { root: path.join(banco.pasta, 'fotos'), immutable: true, maxAge: '365d' }, (e) => { if (e && !r.headersSent) r.sendStatus(404); });
  });
  // O endereço do catálogo é do Google e da Meta: sai com o site de verdade, não com o nome por onde alguém chegou.
  app.get('/catalogo.xml', (q, r) => { if (!loja()) return r.sendStatus(404); return r.set('Cache-Control', 'public, max-age=600').type('xml').send(catalogo(banco, { base: loja().avisos.site || endereco(q), agora: agora() })); });
  if (dist) {
    app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '365d', fallthrough: true }), (q, r) => r.set('Cache-Control', 'no-store').sendStatus(404)); // arquivo de uma versão antiga: não pode ficar guardado como "não existe"
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    const casca = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
    app.get('/robots.txt', (q, r) => r.type('text').send(`User-agent: *\nDisallow: /painel\nDisallow: /pedido/\nDisallow: /fechar\nDisallow: /conta\nSitemap: ${q.protocol}://${q.get('host')}/sitemap.xml\n`));
    app.get('/medir', (q, r) => { if (!medem()) return r.sendStatus(404); const m = medem(); return r.set({ 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' }).type('html').send(`<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>Medição</title><script src="/medir.js" data-ga="${esc(m.analytics ?? '')}" data-fb="${esc(m.meta ?? '')}" data-tt="${esc(m.tiktok ?? '')}"></script>`); });
    app.get('/sitemap.xml', (q, r) => { const b = `${q.protocol}://${q.get('host')}`; r.type('xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['/', '/produtos', ...categoriasDe(daLoja(banco)).flatMap((c) => [`/categoria/${c.slug}`, ...c.subs.map((x) => `/categoria/${c.slug}/${x.slug}`)]), ...listarColecoes(banco).map((c) => `/c/${c.slug}`), ...daLoja(banco).map((p) => `/p/${p.slug}`)].map((u) => `<url><loc>${esc(b + u)}</loc></url>`).join('')}</urlset>`); });
    // Título, descrição e foto já vêm prontos do servidor: é o que o WhatsApp e o Google leem quando alguém manda o link.
    app.get(/.*/, (q, r) => {
      const l = loja(); const base = `${q.protocol}://${q.get('host')}`; const m = q.path.match(/^\/p\/([a-z0-9-]+)$/);
      const lista = l ? comCampanha(daLoja(banco), campanhaDe(banco, agora())) : []; const p = m && lista.find((x) => x.slug === m[1]);
      const mc = q.path.match(/^\/c\/([a-z0-9-]+)$/); const c = l && mc ? listarColecoes(banco).find((x) => x.slug === mc[1]) : null;
      const mk = q.path.match(/^\/categoria\/([a-z0-9-]+)(?:\/([a-z0-9-]+))?$/); const cat = mk ? categoriasDe(lista, l?.pagina.categorias).find((x) => x.slug === mk[1]) : null; const sub = cat && mk[2] ? cat.subs.find((x) => x.slug === mk[2]) : null; const semCat = Boolean(mk) && (!cat || Boolean(mk[2] && !sub));
      const nome = p?.nome || c?.nome || (cat && !semCat ? [sub?.nome, cat.nome].filter(Boolean).join(', ') : null) || { '/produtos': 'Produtos', '/ofertas': campanhaDe(banco, agora())?.nome ?? null, '/favoritos': 'Favoritos', '/conta': 'Sua conta', '/clube': l?.clube.liga ? l.clube.nome : null, '/entregas': 'Entregas', '/trocas': 'Trocas e devoluções', '/privacidade': 'Privacidade' }[q.path.replace(/^\/conta\/\w+$/, '/conta')];
      const div = l?.pagina.divulga; const titulo = l && nome ? `${nome} | ${l.nome}` : div?.titulo || l?.nome || 'Sua loja'; const desc = p ? p.descricao.slice(0, 160) : c?.descricao || div?.texto || l?.recado || (l ? `Compre online na ${l.nome}.` : '');
      const foto = c?.foto || cat?.foto || cat?.produtos.find((x) => x.fotos.length)?.fotos[0].arquivo || (!p && !c && div?.foto) || (p || (c && lista.find((x) => c.produtos.includes(x.id))) || lista[0])?.fotos[0]?.arquivo; const reservado = /^\/(painel|pedido|fechar|conta|sacola|parar)/.test(q.path);
      const cabeca = `<title>${esc(titulo)}</title><meta name="description" content="${esc(desc)}"><meta property="og:title" content="${esc(titulo)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="${p ? 'product' : 'website'}"><meta property="og:url" content="${esc(base + q.path)}">${foto ? `<meta property="og:image" content="${esc(`${base}/${foto.startsWith('exemplos/') ? '' : 'fotos/'}${foto}`)}">` : ''}${reservado ? '<meta name="robots" content="noindex">' : ''}${/^\/painel(\/|$)/.test(q.path) || !l ? '<link rel="icon" href="/icone.svg">' : l.pagina.logo ? `<link rel="icon" href="${esc(`/${l.pagina.logo.startsWith('exemplos/') ? '' : 'fotos/'}${l.pagina.logo}`)}">` : '<link rel="icon" href="data:,">'}<meta name="theme-color" content="${esc(l?.visual.fundo || '#ffffff')}">${conexoes.ligadas('vitrine').map((c) => { const v = soCodigo(c.segredos.verificacao); return v ? `<meta name="${c.id === 'google' ? 'google-site-verification' : 'facebook-domain-verification'}" content="${esc(v)}">` : ''; }).join('')}`;
      // O Google mostra preço, estoque e estrelas no resultado da busca. Só vai o que está na página.
      const n = p && avaliacoes.resumo().get(p.id); const url = (a) => `${base}/${a.startsWith('exemplos/') ? '' : 'fotos/'}${a}`; const precos = p ? p.variantes.map((v) => v.preco ?? p.preco) : [];
      const ficha = p ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'Product', name: p.nome, description: p.descricao || undefined, image: p.fotos.map((f) => url(f.arquivo)), brand: p.marca ? { '@type': 'Brand', name: p.marca } : undefined, offers: { '@type': 'Offer', url: base + q.path, priceCurrency: 'BRL', price: (Math.min(...precos) / 100).toFixed(2), availability: `https://schema.org/${p.variantes.some((v) => v.estoque !== 0) ? 'InStock' : 'OutOfStock'}` }, aggregateRating: n ? { '@type': 'AggregateRating', ratingValue: n.media, reviewCount: n.total } : undefined }).replace(/</g, '\\u003c')}</script>` : '';
      r.status((m && !p) || (mc && !c) || semCat ? 404 : 200).set('Cache-Control', 'no-cache').type('html').send(casca.replace('<title>Loja</title>', () => cabeca + ficha));
    });
  }

  // eslint-disable-next-line no-unused-vars
  app.use((e, q, r, n) => {
    if (r.headersSent) return r.end();
    if (e instanceof Aviso) return r.status(e.status).json({ erro: e.message, ...e.extra });
    if (e.type === 'entity.too.large') return r.status(413).json({ erro: 'Arquivo grande demais.' });
    if (e.status >= 400 && e.status < 500) return r.status(e.status).json({ erro: 'Não entendi esse pedido.' });
    console.error(e);
    return r.status(500).json({ erro: 'Algo deu errado aqui. Tente de novo.' });
  });
  app.locals.codigo = gente.codigo; app.locals.confere = gente.codigoConfere;
  return app;
}
