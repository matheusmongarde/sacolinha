import crypto from 'node:crypto';
import { PELO_ZAP, vaiPeloZap } from '../compartilhado/avisos.mjs';
import { diaDaqui, quando } from '../compartilhado/prazo.mjs';
import { premioDe } from './avaliacoes.mjs';
import { daLoja } from './produtos.mjs';
import { Aviso } from './erro.mjs';
import { verPedido } from './pedidos.mjs';
import { valeBonito } from './vales.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const dinheiro = (c) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
/** O cartão já foi mandado e o banco ainda não respondeu: ninguém cobra quem está esperando. */
const emAnalise = (p) => p.cobranca?.meio === 'cartao' && p.cobranca.estado === 'aberto' && !p.cobranca.url;
/** Quem faz o pedido escreve o nome e o endereço, e a loja manda para o e-mail que a pessoa disse. Nada ali pode virar link na caixa de outro. */
const semLink = (t) => String(t).replace(/:\/\//g, ' ').replace(/([\p{L}\d-])\.(?=\p{L}{2,})/gu, '$1 ');
const primeiro = (n) => { const x = n.trim().split(/\s+/)[0]; return /[/:@]|\.\p{L}{2,}/u.test(x) ? 'Oi' : x; };
const daVez = (p, d) => p.trocas?.find((t) => t.id === d.troca);
const conta = (n) => Math.min(n, 1e9);

/** Cada aviso ao cliente. `vale`: se na hora de mandar o pedido já andou, o aviso velho não sai. */
export const AVISOS = {
  recebido: { vale: (p) => p.etapa === 'novo', titulo: () => 'Recebemos o seu pedido', texto: (p) => (p.entrega.endereco ? 'Já vamos separar. Avisamos quando sair para entrega.' : 'Já vamos separar. Avisamos quando puder buscar.'), botao: 'Ver o pedido' },
  falta: { vale: (p) => p.etapa === 'novo' && !p.pago && !emAnalise(p), titulo: () => 'Falta só pagar', texto: (p) => `Seu pedido está guardado. São ${dinheiro(p.total)}, e dá para pagar em um minuto.`, botao: 'Pagar agora' },
  pago: { vale: (p) => p.pago && p.etapa === 'novo', titulo: () => 'Pagamento confirmado', texto: (p) => (p.entrega.endereco ? 'Agora é com a gente. Avisamos quando sair para entrega.' : 'Agora é com a gente. Avisamos quando puder buscar.'), botao: 'Acompanhar' },
  enviado: { vale: (p) => p.etapa === 'enviado', titulo: (p) => (p.entrega.endereco ? 'Seu pedido saiu' : 'Pode vir buscar'), texto: (p, l) => (p.entrega.endereco ? (p.rastreio && !/^https?:/.test(p.rastreio) ? `Código de rastreio: ${p.rastreio}.` : 'Está a caminho de você.') : [l.contato.endereco && `Estamos em ${l.contato.endereco}.`, 'Seu pedido está separado.'].filter(Boolean).join(' ')), botao: 'Acompanhar' },
  chegando: { vale: (p) => p.etapa === 'enviado', titulo: () => 'Chega hoje', texto: () => 'Seu pedido saiu para a sua casa. Deixe alguém para receber.', botao: 'Ver no mapa' },
  entregue: { vale: (p) => p.etapa === 'entregue', titulo: () => 'Chegou!', texto: () => 'Esperamos que você goste. Se algo não veio certo, dá para trocar ou devolver na página do pedido.', botao: 'Ver o pedido' },
  cancelado: { vale: (p) => p.etapa === 'cancelado', titulo: () => 'Pedido cancelado', texto: (p) => (p.credito && p.pagamento === 'troca' ? 'O valor virou crédito na loja. Fale com a gente para receber o código.' : p.pago && !p.total ? 'O crédito que você usou já está de volta.' : p.pago ? 'O que você pagou volta para você. Avisamos quando for devolvido.' : 'Nada foi cobrado. Se ainda quiser, é só pedir de novo.'), botao: 'Ver o pedido' },
  devolvido: { vale: () => true, titulo: () => 'Seu dinheiro voltou', texto: (p, l, d) => `Devolvemos ${dinheiro(d.valor ?? p.devolvido ?? p.total)}. No Pix, cai na conta que pagou. No cartão, aparece na fatura.`, botao: 'Ver o pedido' },
  nota: { vale: (p) => p.etapa !== 'cancelado', titulo: () => 'Sua nota fiscal', texto: () => 'A nota da sua compra está pronta. Baixe na página do pedido.', botao: 'Ver a nota' },
  trocaPedida: { vale: (p, d) => daVez(p, d)?.estado === 'pedida', titulo: () => 'Recebemos o seu pedido de troca', texto: () => 'A loja vai olhar e responder. Você acompanha tudo na página do pedido.', botao: 'Acompanhar a troca' },
  trocaAprovada: { vale: (p, d) => daVez(p, d)?.estado === 'aprovada', titulo: () => 'Pode mandar de volta', texto: (p, l, d) => { const t = daVez(p, d); return t.como === 'etiqueta' ? (t.codigo ? `Leve o produto embalado a uma agência dos Correios e mostre o código ${t.codigo}. Você não paga nada.` : 'Leve o produto embalado a uma agência dos Correios. O código para postar sem pagar chega em outro e-mail, dos Correios.') : [t.como === 'loja' && `Traga o produto na loja${l.contato.endereco ? `, em ${l.contato.endereco}` : ''}.`, t.recado, t.como === 'fora' && t.codigo && `Código: ${t.codigo}.`].filter(Boolean).join(' '); }, botao: 'Ver como devolver' },
  trocaRecusada: { vale: (p, d) => daVez(p, d)?.estado === 'recusada', titulo: () => 'Sobre o seu pedido de troca', texto: (p, l, d) => `Não conseguimos fazer essa troca. ${daVez(p, d).resposta}`, botao: 'Ver o pedido' },
  trocaFeita: { vale: (p, d) => daVez(p, d)?.estado === 'feita', titulo: (p, d) => (d && daVez(p, d)?.novo ? 'O seu novo já está com a gente' : daVez(p, d ?? {})?.credito ? 'Seu crédito está pronto' : 'Devolução concluída'), texto: (p, l, d) => { const t = daVez(p, d); return t.novo ? `Já estamos separando a troca. Ela é o pedido ${l.regras.prefixo}${t.novo.numero}.` : [t.devolvido > 0 && `Vamos devolver ${dinheiro(t.devolvido)}.`, t.credito && `Você tem ${dinheiro(t.credito.valor)} para usar na loja. Escreva ${t.credito.codigo} na hora de fechar o pedido.`].filter(Boolean).join(' ') || 'Está tudo certo.'; }, botao: 'Ver a troca' },
};

/** Pedir a opinião: sai uns dias depois de chegar, e só se ainda falta avaliar e não tem troca aberta. */
AVISOS.avaliar = { vale: (p) => p.etapa === 'entregue' && !p.trocas?.some((t) => !['recusada', 'desistiu'].includes(t.estado)), titulo: () => 'Chegou bem?', texto: (p, l) => `Conte o que achou. Uma foto sua ajuda quem está em dúvida${premioDe(l, p) ? `, e com ela você ganha ${dinheiro(l.avaliar.premio)} de crédito` : ''}.`, botao: 'Contar o que achei' };

/** Os e-mails para quem ainda não comprou. `x.itens` são os produtos como estão agora. */
export const DA_LOJA = {
  sacola: { titulo: () => 'Você esqueceu isto aqui', texto: (x) => `${x.itens.length > 1 ? 'Seus produtos ainda estão' : `${x.itens[0].nome} ainda está`} na sacola. Dá para terminar de onde parou, em qualquer aparelho.`, botao: 'Voltar para a sacola' },
  sacola2: { titulo: (x) => (x.cupom ? 'Um empurrãozinho' : 'Ainda dá tempo'), texto: (x) => (x.cupom ? `Use ${x.cupom.codigo} e leve ${x.cupom.tipo === 'frete' ? 'com frete grátis' : `com ${x.cupom.tipo === 'percentual' ? `${x.cupom.valor}%` : dinheiro(x.cupom.valor)} de desconto`}. Ele já vai aplicado no botão.` : 'Sua sacola continua guardada. Este é o último lembrete sobre ela.'), botao: 'Voltar para a sacola' },
  voltou: { titulo: (x) => `${x.itens[0].nome} voltou`, texto: (x) => `Você pediu para avisar${x.itens[0].opcao ? `: ${x.itens[0].opcao} chegou` : ', e chegou'}. Não fica reservado, então vale correr.`, botao: 'Ver o produto' },
};
export function montarDaLoja(loja, tipo, x, { base, recado = loja.avisos.cliente[tipo]?.recado, modo = DA_LOJA[tipo] } = {}) {
  const m = modo; const titulo = m.titulo(x); const texto = m.texto(x); const link = `${base}${x.caminho}`; const heroi = x.itens.find((i) => i.foto); const quem = [loja.contato.responsavel || loja.nome, loja.contato.endereco].filter(Boolean).join(' · ');
  const miolo = lista(base, x.itens.slice(0, 6), x.itens.length > 1 ? [['Total', dinheiro(x.itens.reduce((s, i) => s + i.preco * i.quantidade, 0)), true]] : []);
  const pe = `${esc(quem)}${x.parar ? `<br><a href="${esc(base + x.parar)}" style="color:#6b6b66">Não quero mais lembretes</a>` : ''}`;
  return { assunto: titulo, html: moldura(loja, { titulo, texto, recado, miolo, botao: m.botao, link, pe, heroi, base }), texto: [titulo, '', texto, recado, '', ...x.itens.map((i) => `${i.quantidade}x ${i.nome}${i.opcao ? ` (${i.opcao})` : ''}  ${dinheiro(i.preco * i.quantidade)}`), '', `${m.botao}: ${link}`, x.parar && `Não quero mais lembretes: ${base}${x.parar}`, '', loja.nome].filter((y) => y !== undefined && y !== null && y !== false).join('\n') };
}

const dia = (t) => new Date(t).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', timeZone: 'America/Sao_Paulo' }); const dava = (c) => [c.desconto > 0 && `${c.desconto}% de desconto`, c.frete.liga && (c.frete.minimo ? `frete grátis a partir de ${dinheiro(c.frete.minimo)}` : 'frete grátis')].filter(Boolean).join(' e ');
/** Os e-mails do clube. `a` é a assinatura como está agora, `l` a loja, `x` o produto que abriu antes. */
export const DO_CLUBE = {
  clubeComecou: { vale: (a) => a.estado !== 'cancelada', titulo: (a, l) => `${l.clube.nome}: você está dentro`, texto: (a, l) => `Já vale na próxima compra: ${dava(l.clube)}. São ${dinheiro(a.preco)} por mês, e você pula ou cancela quando quiser.`, botao: 'Ver o clube' },
  clubeFalhou: { vale: (a) => a.estado === 'atrasada', titulo: () => 'A mensalidade não passou', texto: (a, l) => `${a.recado || 'O banco não aprovou a cobrança.'} Troque o cartão para continuar no clube.`, botao: 'Trocar o cartão' },
  clubeVolta: { vale: (a) => ['ativa', 'pausada'].includes(a.estado) && a.dados.cobraEm > Date.now(), titulo: (a, l) => `${l.clube.nome}: volta dia ${dia(a.dados.cobraEm)}`, texto: (a) => `Nesse dia a mensalidade de ${dinheiro(a.preco)} volta a ser cobrada. Se não quiser agora, dá para pular de novo ou cancelar.`, botao: 'Ver o clube' },
  clubeAcabou: { vale: (a) => a.estado === 'cancelada', titulo: () => 'Assinatura cancelada', texto: (a, l) => (a.valido_ate > Date.now() ? `Nada mais será cobrado. O clube ainda vale até ${dia(a.valido_ate)}.` : 'Nada mais será cobrado. Se quiser voltar, a porta está aberta.'), botao: 'Ver o clube' },
  clubeAntes: { vale: (a, l, x) => Boolean(x), titulo: (a, l, x) => `${x.nome} abriu antes para você`, texto: (a, l, x) => `Só quem é do clube compra até ${dia(x.clubeAte)}. Depois abre para todo mundo.`, botao: 'Ver o produto' },
};
export function montarClube(loja, a, tipo, { base, recado = loja.avisos.cliente[tipo]?.recado, produto = null } = {}) {
  const m = DO_CLUBE[tipo]; const titulo = m.titulo(a, loja, produto); const t = m.texto(a, loja, produto); const texto = a.nome && /^[A-ZÀ-Ú][a-zà-ú]/.test(t) && tipo !== 'clubeAntes' ? `${primeiro(a.nome)}, ${t[0].toLowerCase()}${t.slice(1)}` : t; const link = produto ? `${base}/p/${produto.slug}` : `${base}/clube`; const f = produto?.fotos[0];
  return { assunto: titulo, html: moldura(loja, { titulo, texto, recado, botao: m.botao, link, base, calmo: ['clubeFalhou', 'clubeAcabou'].includes(tipo), heroi: f && { foto: f.arquivo, nome: produto.nome } }), texto: [titulo, '', texto, recado, '', `${m.botao}: ${link}`, '', loja.nome].filter((x) => x !== undefined && x !== null).join('\n') };
}

const foto = (base, a) => `${base}/${a.startsWith('exemplos/') ? '' : 'fotos/'}${a}`;
const F = "font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"; const HEX = (x) => /^#[0-9a-f]{6}$/i.test(x ?? '');
const tabela = (dentro, mais = '') => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"${mais}>${dentro}</table>`;
/** Os produtos, com a foto pequena de cada um. `linhas` são as contas de baixo: [nome, valor, forte]. */
function lista(base, itens, linhas = []) {
  const um = (i) => `<tr><td width="64" style="padding:8px 14px 8px 0">${i.foto ? `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td align="center" width="64" height="64" style="width:64px;height:64px;border-radius:14px;background:${HEX(i.fundo) ? i.fundo : '#f3f3f1'}"><img src="${esc(foto(base, i.foto))}" alt="" width="52" height="52" style="display:block;width:52px;height:52px;object-fit:contain"></td></tr></table>` : ''}</td><td style="padding:8px 0;${F};font-size:16px;line-height:1.35;color:#141414"><b>${esc(i.nome)}</b>${i.opcao || i.quantidade > 1 ? `<br><span style="color:#6b6b66;font-size:14px">${esc([i.opcao, i.quantidade > 1 && `${conta(i.quantidade)} un.`].filter(Boolean).join(', '))}</span>` : ''}</td><td align="right" style="padding:8px 0 8px 12px;${F};font-size:16px;color:#141414;white-space:nowrap">${dinheiro(i.preco * conta(i.quantidade))}</td></tr>`;
  return `<tr><td style="padding:22px 32px 0">${tabela(itens.slice(0, 20).map(um).join(''))}${linhas.length ? tabela(linhas.map(([n, v, forte]) => `<tr><td style="padding:${forte ? '10px' : '4px'} 0 0;${F};font-size:${forte ? 20 : 15}px;${forte ? 'font-weight:700;color:#141414' : 'color:#6b6b66'}">${esc(n)}</td><td align="right" style="padding:${forte ? '10px' : '4px'} 0 0;${F};font-size:${forte ? 20 : 15}px;${forte ? 'font-weight:700;color:#141414' : 'color:#6b6b66'};white-space:nowrap">${esc(v)}</td></tr>`).join(''), ' style="margin-top:12px;border-top:1px solid #e7e7e3;padding-top:10px"') : ''}</td></tr>`;
}
/** Em que passo o pedido está: o mesmo caminho da página dele. */
const passos = (em, casa, pago) => { const l = [pago ? 'Pago' : 'Pedido', 'Separando', casa ? 'A caminho' : 'Pronto', 'Entregue']; return `<tr><td style="padding:26px 32px 0">${tabela(`<tr>${l.map((n, i) => `<td width="25%" valign="top" style="padding:0 3px"><div style="height:5px;border-radius:5px;background:${i <= em ? '#141414' : '#e3e3df'};font-size:0;line-height:0">&nbsp;</div><div style="padding-top:8px;text-align:center;${F};font-size:13px;color:${i === em ? '#141414;font-weight:700' : '#6b6b66'}">${n}</div></td>`).join('')}</tr>`)}</td></tr>`; };
const caixas = (l) => (l.length ? `<tr><td style="padding:20px 32px 0">${l.map(([n, x]) => `<div style="margin-bottom:8px;padding:14px 18px;border-radius:16px;background:#f3f3f1;${F};font-size:16px;line-height:1.4;color:#141414"><span style="font-size:14px;color:#6b6b66">${esc(n)}</span><br><b>${esc(x)}</b></div>`).join('')}</td></tr>` : '');

/** O corpo de todo e-mail da loja, com as cores dela. Tabela e estilo na linha: é o que todo programa de e-mail entende.
 *  `heroi`: o produto que aparece grande em cima. `calmo`: notícia ruim ou recado de serviço não vem colorido. */
export function moldura(loja, { titulo, texto, recado, miolo = '', botao, link, pe, heroi, calmo = false, base = loja.avisos?.site ?? '' }) {
  const v = loja.visual; const c = loja.contato; const fecho = { reto: '0', redondo: '999px' }[v.cantos] ?? '14px'; const fundo = calmo || !HEX(v.fundo) ? '#ffffff' : v.fundo; const tinta = calmo || !HEX(v.fundo) ? '#141414' : letraSobre(v.fundo); const p = (x) => `<tr><td align="center" style="padding:12px 34px 0;${F};font-size:17px;line-height:1.5;color:#3d3d3a">${x}</td></tr>`;
  const marca = loja.pagina?.logo && base ? `<img src="${esc(foto(base, loja.pagina.logo))}" alt="${esc(loja.nome)}" height="34" style="display:inline-block;height:34px;max-width:200px;object-fit:contain">` : `${esc(loja.nome)}<span style="color:${!calmo && v.ponto?.toLowerCase() === fundo.toLowerCase() ? tinta : HEX(v.ponto) ? v.ponto : tinta}">.</span>`;
  const a = (url, n) => `<a href="${esc(url)}" style="color:#141414;font-weight:600;text-decoration:underline">${esc(n)}</a>`; const fala = [c.whatsapp && a(`https://wa.me/55${c.whatsapp}`, 'WhatsApp'), c.email && a(`mailto:${c.email}`, 'E-mail'), c.instagram && a(`https://instagram.com/${c.instagram}`, 'Instagram')].filter(Boolean).join(' &nbsp;&nbsp; ');
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"></head><body style="margin:0;background:#eeeeeb"><div style="display:none;max-height:0;overflow:hidden">${esc(texto)}</div>${tabela(`<tr><td align="center" style="padding:28px 12px">${tabela(`
<tr><td align="center" style="background:${fundo};padding:28px 28px ${heroi ? 26 : calmo ? 0 : 34}px">${tabela(`<tr><td align="center" style="${F};font-size:21px;font-weight:700;letter-spacing:-.5px;color:${tinta}">${marca}</td></tr><tr><td align="center" style="padding:24px 0 0;${F};font-size:38px;line-height:1.05;letter-spacing:-1.4px;font-weight:700;color:${tinta}">${esc(titulo)}</td></tr>${heroi ? `<tr><td align="center" style="padding:22px 0 0"><img src="${esc(foto(base, heroi.foto))}" alt="${esc(heroi.nome)}" height="${calmo ? 120 : 210}" style="display:block;height:${calmo ? 120 : 210}px;max-width:100%;object-fit:contain"></td></tr>` : ''}`)}</td></tr>
${calmo ? '' : '<tr><td style="height:12px;font-size:0;line-height:0">&nbsp;</td></tr>'}${p(esc(texto))}
${recado ? p(esc(recado).replace(/\n/g, '<br>')) : ''}${botao ? `<tr><td align="center" style="padding:24px 28px 0"><a href="${esc(link)}" style="display:inline-block;background:${esc(v.botao)};color:${letraSobre(v.botao)};${F};font-size:17px;font-weight:600;text-decoration:none;padding:16px 36px;border-radius:${fecho}">${esc(botao)}</a></td></tr>` : ''}${miolo}
<tr><td align="center" style="padding:32px 28px 34px;${F};font-size:14px;line-height:1.7;color:#6b6b66">${fala ? `<div style="padding-bottom:8px">${fala}</div>` : ''}${pe ?? esc([c.responsavel || loja.nome, c.endereco].filter(Boolean).join(' · '))}</td></tr>`, ' style="max-width:560px;background:#ffffff;border-radius:26px;overflow:hidden"')}</td></tr>`, ' style="background:#eeeeeb"')}</body></html>`;
}
function letraSobre(hex) { const n = parseInt(String(hex).replace('#', ''), 16) || 0; return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150 ? '#141414' : '#ffffff'; }

/** O que aconteceu, em uma frase, com o dia em que chega. */
const corpoDo = (p, loja, tipo, d) => `${AVISOS[tipo].texto(p, loja, d)}${!daVez(p, d) && ['recebido', 'pago', 'enviado'].includes(tipo) && p.chega && p.entrega.endereco && p.chega >= diaDaqui(Date.now()) ? ` ${quando(p.chega, true)}.` : ''}`;
/** O mesmo aviso do jeito que se escreve no WhatsApp: curto, com o link do pedido no fim. */
const textoZap = (loja, p, tipo, { base, recado = loja.avisos.cliente[tipo]?.recado, ...d }) => { const a = AVISOS[tipo]; const x = corpoDo(p, loja, tipo, d); return [`*${a.titulo(p, d)}*`, `${primeiro(p.nome)}, ${x[0].toLowerCase()}${x.slice(1)}`, recado, base && `${a.botao}: ${base}/pedido/${p.codigo}`, `${loja.nome}, pedido ${loja.regras.prefixo}${p.numero}`].filter(Boolean).join('\n\n'); };
const CALMOS = ['cancelado', 'devolvido', 'nota', 'trocaPedida', 'trocaAprovada', 'trocaRecusada', 'falta']; const EM = { recebido: 1, pago: 1, enviado: 2, chegando: 2, entregue: 3 };
export function montar(loja, p, tipo, { base, recado = loja.avisos.cliente[tipo]?.recado, valor, troca } = {}) {
  const a = AVISOS[tipo]; const numero = `${loja.regras.prefixo}${p.numero}`; const link = `${base}/pedido/${p.codigo}`;
  const titulo = a.titulo(p, { troca }); const t = daVez(p, { troca }); const texto = corpoDo(p, loja, tipo, { valor, troca }); const itens = t ? t.itens : p.itens; const heroi = itens.find((i) => i.foto);
  const contas = t ? [] : [...(p.desconto > 0 || p.frete > 0 ? [['Produtos', dinheiro(p.subtotal ?? p.total + (p.desconto ?? 0) - (p.frete ?? 0))]] : []), ...(p.desconto > 0 ? [[p.cupom ? `Desconto ${p.cupom}` : 'Desconto', `−${dinheiro(p.desconto)}`]] : []), ...(p.frete !== undefined && p.entrega.nome ? [[p.entrega.nome, p.frete ? dinheiro(p.frete) : 'Grátis']] : []), ...(p.credito > 0 ? [['Seu crédito', `−${dinheiro(p.credito)}`]] : []), ['Total', dinheiro(p.total), true]];
  const e = p.endereco; const vai = tipo in EM && tipo !== 'entregue'; const onde = vai && (p.entrega.endereco ? e && semLink([[e.rua, e.numero].filter(Boolean).join(', '), e.complemento, e.bairro, [e.cidade, e.uf].filter(Boolean).join(' ')].filter(Boolean).join(', ')) : loja.contato.endereco);
  const miolo = `${tipo in EM ? passos(EM[tipo], p.entrega.endereco, p.pago) : ''}${caixas([vai && p.chega && p.chega >= diaDaqui(Date.now()) && [p.entrega.endereco ? 'Previsão' : 'Retirada', quando(p.chega, p.entrega.endereco)], tipo === 'enviado' && p.rastreio && !/^https?:/.test(p.rastreio) && ['Código de rastreio', p.rastreio], onde && [p.entrega.endereco ? 'Vai para' : 'Retire em', onde]].filter(Boolean))}${lista(base, itens, contas)}`;
  // No e-mail desenhado, o prazo e o código têm lugar próprio: a frase não repete.
  const curto = tipo === 'enviado' && p.entrega.endereco ? 'Está a caminho de você.' : a.texto(p, loja, { valor, troca });
  const rastreia = tipo === 'enviado' && /^https?:\/\//.test(p.rastreio);
  return {
    assunto: `${titulo.replace(/[.!]$/, '')}: pedido ${numero}`, html: moldura(loja, { titulo, texto: `${primeiro(p.nome)}, ${curto[0].toLowerCase()}${curto.slice(1)}`, recado, miolo, botao: a.botao, link, heroi, base, calmo: CALMOS.includes(tipo) }),
    texto: [titulo, '', `${primeiro(p.nome)}, ${texto[0].toLowerCase()}${texto.slice(1)}`, recado, rastreia && `Rastreio: ${p.rastreio}`, '', ...itens.map((i) => `${i.quantidade}x ${i.nome}${i.opcao ? ` (${i.opcao})` : ''}  ${dinheiro(i.preco * i.quantidade)}`), !t && `Total: ${dinheiro(p.total)}`, '', `${a.botao}: ${link}`, '', loja.nome].filter((x) => x !== false && x !== undefined && x !== null).join('\n'),
  };
}

/** Os e-mails da loja. Quem decide que algo aconteceu é o pedido: cada passo gravado põe o aviso na fila, junto, e a fila manda. */
export function criarAvisos(banco, conexoes, tarefas, { postar, buscar, agora = Date.now } = {}) {
  /** Quem leva os e-mails: o PomboFlow, se a loja escolheu ele, ou o e-mail comum. */
  const carteiro = () => { const l = conexoes.ligadas('aviso'); return l.find((c) => c.id === 'pomboflow' && c.segredos.emails !== 'nao') ?? l.find((c) => ['email', 'resend'].includes(c.id)) ?? null; }; const comZap = () => conexoes.ligadas('atender').length > 0;
  // Endereço de exemplo não é de ninguém: a loja cheia de clientes de mentira nunca escreve para eles.
  const deMentira = (e) => /@(?:[\w-]+\.)*(?:exemplo|example)\.(?:com|com\.br|org|net)$|\.(?:example|invalid|test)$/i.test(String(e ?? '').trim());
  const mandar = async (m) => { if (deMentira(m.para)) return; const c = carteiro(); if (!c) throw new Aviso('A loja ainda não conectou o e-mail dela.', 409); const l = banco.loja(); await c.mandar(c.segredos, { loja: l.nome, responder: l.contato.email, ...m }, { postar, buscar }); };
  const base = () => banco.loja()?.avisos.site || '';
  const donoDe = () => banco.um('SELECT email FROM contas WHERE cargo_id IS NULL ORDER BY id LIMIT 1')?.email;

  banco.aoPassar = (id, passo) => {
    const l = banco.loja(); if (!l || (!carteiro() && !comZap())) return; const p = banco.um('SELECT * FROM pedidos WHERE id = ?', id); const sozinho = ['pix', 'cartao'].includes(p.pagamento);
    const por = (tipo, marca = '', em = 0) => {
      const a = l.avisos.cliente[tipo]; const d = { id, tipo, valor: tipo === 'devolvido' ? banco.um("SELECT d.valor FROM devolucoes d JOIN pagamentos g ON g.id = d.pagamento_id WHERE g.pedido_id = ? AND d.estado = 'feita' ORDER BY d.terminou DESC LIMIT 1", id)?.valor : undefined };
      if (carteiro() && p.email && a?.liga) tarefas.por('email', d, { unica: `email-${tipo}-${id}${marca}`, em }); if (comZap() && p.telefone && !deMentira(p.email) && vaiPeloZap(a, tipo)) tarefas.por('zap-aviso', d, { unica: `zap-${tipo}-${id}${marca}`, em });
    };
    const dono = () => { if (carteiro() && l.avisos.dono && !p.teste) tarefas.por('email-dono', { id }, { unica: `email-dono-${id}` }); };
    // Quem paga na hora não precisa de lembrete: o "falta pagar" espera dez minutos.
    if (passo === 'novo') { if (sozinho) por('falta', '', 6e5); else if (!['credito', 'troca'].includes(p.pagamento)) { por('recebido'); dono(); } }
    if (passo === 'pago' && (sozinho || p.pagamento === 'credito')) { por('pago'); dono(); } if (passo === 'nota') por('nota', `-${banco.um("SELECT MAX(id) AS n FROM notas_fiscais WHERE pedido_id = ?", id).n}`);
    if (passo === 'enviado') por('enviado', `-${crypto.createHash('sha256').update(p.rastreio).digest('hex').slice(0, 8)}`);
    if (passo === 'chegando') por('chegando'); if (passo === 'entregue') { por('entregue'); if (l.avaliar.liga && p.pagamento !== 'troca') por('avaliar', '', l.avaliar.dias * 864e5); } if (passo === 'cancelado') por('cancelado');
    if (passo === 'devolvido') por('devolvido', `-${banco.um('SELECT COUNT(*) AS n FROM pedido_passos WHERE pedido_id = ? AND passo = ?', id, 'devolvido').n}`);
  };
  const DE_TROCA = { pedida: 'trocaPedida', aprovada: 'trocaAprovada', recusada: 'trocaRecusada', feita: 'trocaFeita' };
  banco.aoTrocar = (id, estado) => {
    const l = banco.loja(); if (!l || (!carteiro() && !comZap())) return; const t = banco.um('SELECT t.pedido_id, p.email, p.telefone, p.teste FROM trocas t JOIN pedidos p ON p.id = t.pedido_id WHERE t.id = ?', id); const tipo = DE_TROCA[estado];
    if (tipo && comZap() && t.telefone && !deMentira(t.email) && vaiPeloZap(l.avisos.cliente[tipo], tipo)) tarefas.por('zap-aviso', { id: t.pedido_id, tipo, troca: id }, { unica: `zap-${tipo}-${id}` }); if (!carteiro()) return;
    if (tipo && t.email && l.avisos.cliente[tipo]?.liga) tarefas.por('email', { id: t.pedido_id, tipo, troca: id }, { unica: `email-${tipo}-${id}` }); if (l.avisos.dono && !t.teste && ['pedida', 'chegou'].includes(estado)) tarefas.por('email-dono', { id: t.pedido_id, troca: id, estado }, { unica: `email-dono-troca-${id}-${estado}` });
  };
  const produtoDe = (id) => daLoja(banco).find((p) => p.id === id && p.clubeAte) ?? null;
  tarefas.ensinar('email-clube', async ({ id, tipo, produto }, { id: tarefa }) => {
    const c = banco.um('SELECT * FROM assinaturas WHERE id = ?', id); const l = banco.loja(); if (!carteiro() || !c?.email) return; const a = { ...c, dados: JSON.parse(c.dados) };
    if (tipo === 'dono') { const para = donoDe(); const link = `${base()}/painel/clientes/clube`; if (para) await mandar({ para, id: `clube-dono-${tarefa}-${c.codigo}`, assunto: `${c.nome || c.email} entrou no clube`, html: moldura(l, { titulo: 'Mais uma pessoa no clube', texto: `${c.nome || c.email} assinou por ${dinheiro(c.preco)} ao mês.`, botao: 'Ver o clube', link }), texto: `${c.nome || c.email} assinou por ${dinheiro(c.preco)} ao mês.\n\n${link}` }); return; }
    const x = produto ? produtoDe(produto) : null; if (DO_CLUBE[tipo].vale(a, l, x)) await mandar({ para: c.email, id: `clube-${tarefa}-${c.codigo}`, ...montarClube(l, a, tipo, { base: base(), produto: x }) });
  });
  /** O pedido como está agora, se o aviso ainda faz sentido. */
  const aindaVale = (cru, id, tipo, troca) => { const p = verPedido(banco, cru.codigo); if (!AVISOS[tipo].vale(p, { troca }) || (tipo === 'avaliar' && (!banco.loja().avaliar.liga || banco.um('SELECT 1 FROM avaliacoes WHERE pedido_id = ?', id) || banco.um('SELECT 1 FROM silencio WHERE email = ?', cru.email)))) return null; return p; };
  tarefas.ensinar('email', async ({ id, tipo, valor, troca }, { id: tarefa }) => {
    if (!carteiro()) return; const cru = banco.um('SELECT codigo, email FROM pedidos WHERE id = ?', id); if (!cru?.email) return; const p = aindaVale(cru, id, tipo, troca); if (!p) return;
    await mandar({ para: cru.email, id: `aviso-${tarefa}-${cru.codigo}`, ...montar(banco.loja(), p, tipo, { base: base(), valor, troca }) });
  });
  tarefas.ensinar('email-dono', async ({ id, troca, estado }, { id: tarefa }) => {
    const para = donoDe(); if (!carteiro() || !para) return; const cru = banco.um('SELECT codigo FROM pedidos WHERE id = ?', id); if (!cru) return; const p = verPedido(banco, cru.codigo); const l = banco.loja(); const t = troca && daVez(p, { troca }); if (t) { const link = `${base()}/painel/trocas/${t.id}`; const oque = t.itens.map((i) => `${i.quantidade}x ${i.nome}${i.opcao ? ` (${i.opcao})` : ''}`).join(', '); const titulo = estado === 'chegou' ? 'A devolução chegou' : 'Pediram uma troca'; const texto = estado === 'chegou' ? `Confira ${oque}, de ${semLink(p.nome)}, e termine a troca.` : `${semLink(p.nome)} quer devolver ${oque}.`; await mandar({ para, id: `dono-${tarefa}-${cru.codigo}`, assunto: `${titulo}: pedido ${l.regras.prefixo}${p.numero}`, html: moldura(l, { titulo, texto, botao: 'Abrir a troca', link }), texto: `${texto}\n\n${link}` }); return; }
    const link = `${base()}/painel/pedidos/${p.numero}`; const itens = p.itens.map((i) => `${i.quantidade}x ${i.nome}${i.opcao ? ` (${i.opcao})` : ''}`).join(', ');
    await mandar({ para, id: `dono-${tarefa}-${cru.codigo}`, assunto: `Pedido ${l.regras.prefixo}${p.numero}, ${dinheiro(p.total)}`, html: moldura(l, { titulo: dinheiro(p.total), texto: `${semLink(p.nome)} comprou ${itens}.`, botao: 'Abrir o pedido', link }), texto: `${semLink(p.nome)} comprou ${itens}.\nTotal: ${dinheiro(p.total)}\n\n${link}` });
  });

  let achar = () => null;
  tarefas.ensinar('email-loja', async ({ tipo, ...d }, { id: tarefa }) => { if (!carteiro()) return; const x = achar(tipo, d); if (x) await mandar({ para: x.para, id: `loja-${tarefa}-${crypto.createHash('sha256').update(x.para).digest('hex').slice(0, 10)}`, ...montarDaLoja(banco.loja(), tipo, x, { base: base() }) }); });
  tarefas.ensinar('email-dono-avaliacao', async ({ id }, { id: tarefa }) => {
    const para = donoDe(); const a = banco.um('SELECT a.*, p.nome AS produto FROM avaliacoes a JOIN produtos p ON p.id = a.produto_id WHERE a.id = ?', id); if (!carteiro() || !para || !a) return; const link = `${base()}/painel/clientes/avaliacoes`; const titulo = `${a.nota} ${a.nota === 1 ? 'estrela' : 'estrelas'} para ${a.produto}`; const t = a.texto || `${a.nome} avaliou sem escrever nada.`;
    await mandar({ para, id: `avaliacao-${tarefa}-${a.id}`, assunto: titulo, html: moldura(banco.loja(), { titulo, texto: t, botao: 'Ver a avaliação', link }), texto: `${t}\n\n${link}` });
  });

  const exemplo = (l) => { const casa = l.entregas.find((e) => e.endereco); const x = daLoja(banco)[0]; const f = x?.fotos[0]; const preco = x?.preco ?? 12900; const item = { nome: x?.nome ?? 'Produto', opcao: x?.variantes[0]?.valores.join(', ') ?? '', foto: f?.arquivo ?? null, fundo: f?.fundo ?? null, preco, quantidade: 1 }; return { trocas: [{ id: 1, estado: 'aprovada', como: 'etiqueta', codigo: '2024123456', recado: '', resposta: 'O produto voltou usado.', devolvido: 0, credito: { codigo: valeBonito('VALE7K2M9QXD4TRB'), valor: preco }, novo: null, itens: [item] }], numero: 128, codigo: 'exemplo', nome: 'Ana Lima', etapa: 'novo', pago: true, subtotal: preco, desconto: Math.round(preco / 10), cupom: 'VOLTA10', frete: casa?.preco ?? 0, credito: 0, total: preco - Math.round(preco / 10) + (casa?.preco ?? 0), chega: new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10), endereco: casa ? { rua: 'Rua das Flores', numero: '100', complemento: '', bairro: 'Centro', cidade: l.frete.origem.cidade || 'São Paulo', uf: l.frete.origem.uf || 'SP' } : null, devolvido: preco, rastreio: 'BR123456789BR', entrega: { nome: (casa ?? l.entregas[0])?.nome ?? '', endereco: Boolean(casa) }, itens: [{ nome: x?.nome ?? 'Produto', opcao: x?.variantes[0]?.valores.join(', ') ?? '', foto: f?.arquivo ?? null, fundo: f?.fundo ?? null, preco, quantidade: 1 }] }; };
  return {
    /** Quem cuida das sacolas ensina a achar para quem vai e o que leva. Se devolver nada, o aviso perdeu a graça e não sai. */
    ensinarDaLoja(f) { achar = f; },
    daLoja(tipo, d, marca, em = 0) { tarefas.por('email-loja', { tipo, ...d }, { unica: `loja-${tipo}-${marca}`, em }); },
    avaliou(id) { if (carteiro() && banco.loja().avisos.dono) tarefas.por('email-dono-avaliacao', { id }, { unica: `avaliou-${id}` }); },
    /** Algo aconteceu no clube: quem é dele, ou o dono, fica sabendo. */
    clube(id, tipo, marca = '', mais = {}) { const l = banco.loja(); if (!carteiro()) return; if (tipo === 'dono' ? !l.avisos.dono || banco.um('SELECT teste FROM assinaturas WHERE id = ?', id).teste : !l.avisos.cliente[tipo]?.liga) return; tarefas.por('email-clube', { id, tipo, ...mais }, { unica: `clube-${tipo}-${id}${marca}` }); },
    pronto: () => Boolean(carteiro()), mandar, base,
    /** O mesmo aviso, do jeito que se escreve no WhatsApp. Devolve nada se o pedido já andou ou a loja desligou este aviso. */
    paraZap(id, { tipo, valor, troca }) {
      const l = banco.loja(); if (!vaiPeloZap(l.avisos.cliente[tipo], tipo)) return null; const cru = banco.um('SELECT codigo, nome, telefone, email FROM pedidos WHERE id = ?', id); if (!cru?.telefone) return null; const p = aindaVale(cru, id, tipo, troca); if (!p) return null;
      const t = textoZap(l, p, tipo, { base: base(), valor, troca });
      return { ref: `${tipo}-${id}-${crypto.createHash('sha256').update(JSON.stringify([valor, troca, t])).digest('hex').slice(0, 10)}`, customer: { name: cru.nome, phone: cru.telefone, email: cru.email }, text: t };
    },
    previa(tipo, recado, site) {
      if (Object.hasOwn(DO_CLUBE, tipo)) { const l = banco.loja(); const t = agora(); const x = tipo === 'clubeAntes' ? { ...(daLoja(banco)[0] ?? { nome: 'Produto', slug: '', fotos: [] }), clubeAte: t + 2 * 864e5 } : null; return montarClube(l, { nome: 'Ana Lima', preco: l.clube.preco, estado: 'ativa', recado: '', valido_ate: t + 12 * 864e5, dados: { cobraEm: t + 3 * 864e5 } }, tipo, { base: site, produto: x, recado: String(recado ?? '').slice(0, 300) }); }
      if (Object.hasOwn(DA_LOJA, tipo)) { const l = banco.loja(); const [i] = exemplo(l).itens; const c = tipo === 'sacola2' && l.lembrar.cupom ? banco.um('SELECT codigo, tipo, valor FROM cupons WHERE codigo = ?', l.lembrar.cupom) : null; return montarDaLoja(l, tipo, { itens: [i], cupom: c, caminho: '/', parar: '/parar/exemplo' }, { base: site, recado: String(recado ?? '').slice(0, 300) }); }
      if (!Object.hasOwn(AVISOS, tipo)) throw new Aviso('Não conheço esse aviso.', 404); const l = banco.loja(); const d = { base: site, ...(tipo.startsWith('troca') ? { troca: 1 } : {}), recado: String(recado ?? '').slice(0, 300) }; return { ...montar(l, exemplo(l), tipo, d), ...(Object.hasOwn(PELO_ZAP, tipo) ? { zap: textoZap(l, exemplo(l), tipo, d) } : {}) }; },
    async provar(tipo, recado) { const { zap: _, ...m } = this.previa(tipo, recado, base()); const para = donoDe(); await mandar({ para, ...m, assunto: `Teste. ${m.assunto}` }); return para; },
    async codigo(para, codigo, senha = false) { const l = banco.loja(); const n = `${codigo.slice(0, 3)} ${codigo.slice(3)}`; await mandar({ para, assunto: `${codigo} é o seu código ${senha ? 'para trocar a senha' : 'na'} ${senha ? 'da ' : ''}${l.nome}`, html: moldura(l, { calmo: true, titulo: n, texto: `Este é o seu código para ${senha ? 'criar uma senha nova no painel' : 'entrar'}. Vale por 10 minutos.`, pe: 'Se não foi você que pediu, ignore este e-mail. Não passe o código para ninguém.' }), texto: `Seu código para ${senha ? 'criar uma senha nova no painel da' : 'entrar na'} ${l.nome}: ${codigo}\nVale por 10 minutos. Se não foi você, ignore. Não passe o código para ninguém.` }); },
    /** O endereço dos links vem do painel, aberto pelo dono. O de quem compra não serve: dá para forjar. */
    lembrarSite(site) { const l = banco.loja(); const local = (x) => /\/\/(localhost|127\.|192\.168\.|10\.|\[)/.test(x); if (l && site !== l.avisos.site && (!l.avisos.site || (local(l.avisos.site) && !local(site)))) banco.guardar('loja', { ...l, avisos: { ...l.avisos, site } }); },
  };
}
