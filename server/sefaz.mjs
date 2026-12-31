import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import tls from 'node:tls';
import { Fora } from './conexoes/chamar.mjs';
import { codigoIbge } from './cidades.mjs';

// A nota vai direto da loja para a Sefaz. Quem assina e conversa com ela é o nfephp, em fiscal/nota.php; aqui ficam as contas e a tradução das respostas.
const PASTA = path.join(import.meta.dirname, '..', 'fiscal');

/** O PHP da pasta .php da loja, se a pessoa pôs um lá; senão, o do computador. */
const achaPhp = () => { const meu = path.join(PASTA, '..', '.php', process.platform === 'win32' ? 'php.exe' : 'php'); return process.env.PHP || (fs.existsSync(meu) ? meu : 'php'); };

/** Chama o nfephp: um processo por pedido. O certificado e a senha vão pela entrada, nunca na linha de comando. O nfephp precisa de um arquivo com a chave
 *  enquanto conversa: ele fica cifrado, numa pasta que só este usuário abre, e a loja apaga a pasta no fim, mesmo quando interrompe. */
export function criarSefaz({ php, arquivo = path.join(PASTA, 'nota.php'), prazo = 9e4 } = {}) {
  const rodar = (corpo, antigo) => new Promise((ok, no) => {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'loja-nota-')); const limpar = () => fs.rmSync(pasta, { recursive: true, force: true }); const raizes = path.join(pasta, 'raizes.pem');
    // Quem a loja aceita do outro lado: as autoridades que o Node conhece e as do governo, que quase nenhum computador traz.
    try { fs.writeFileSync(raizes, [...tls.rootCertificates, fs.readFileSync(path.join(PASTA, 'raizes.pem'), 'utf8')].join('\n'), { mode: 0o600 }); } catch (e) { limpar(); throw e; }
    const p = spawn(php ?? achaPhp(), ['-d', 'memory_limit=256M', arquivo], { stdio: ['pipe', 'pipe', 'pipe'], env: { PATH: process.env.PATH, HOME: process.env.HOME, SystemRoot: process.env.SystemRoot, TMPDIR: pasta, TEMP: pasta, TMP: pasta, LOJA_RAIZES: raizes, ...(antigo ? { OPENSSL_CONF: path.join(PASTA, 'openssl.cnf') } : {}) } });
    const partes = []; let queixa = ''; const t = setTimeout(() => p.kill('SIGKILL'), prazo);
    p.stdout.on('data', (b) => partes.push(b)); p.stderr.on('data', (b) => { if (queixa.length < 2000) queixa += b; }); p.stdin.on('error', () => {});
    p.once('error', (e) => { clearTimeout(t); limpar(); no(new Fora(e.code === 'ENOENT' ? 'Falta instalar o PHP neste computador. É ele que assina a nota. O passo a passo está no README, em Nota fiscal.' : 'Não consegui abrir o PHP.', { definitivo: true })); });
    p.once('close', () => { clearTimeout(t); limpar(); try { ok(JSON.parse(Buffer.concat(partes).toString('utf8'))); } catch { if (queixa) console.error('Nota fiscal:', queixa.slice(0, 600)); no(new Fora('A Sefaz demorou demais para responder.')); } });
    p.stdin.end(JSON.stringify(corpo));
  });
  return async (acao, dados = {}) => {
    let r = await rodar({ acao, ...dados }); const velho = (x) => x?.erro?.tipo === 'certificado' && /unsupported|0308010C/i.test(x.erro.texto); if (velho(r)) r = await rodar({ acao, ...dados }, true);
    const e = r?.erro; if (!e) return r;
    if (e.tipo === 'rede') throw new Fora('A Sefaz do seu estado não respondeu. Vou tentar de novo.');
    if (e.tipo === 'cadeado') { console.error('Certificado da Sefaz:', String(e.texto).slice(0, 300)); throw new Fora('Não consegui confirmar que era mesmo a Sefaz do outro lado, então não mandei nada. Vou tentar de novo. Se continuar, o README explica em Nota fiscal.'); }
    if (e.tipo === 'resposta') { console.error('Resposta da Sefaz:', String(e.texto).slice(0, 300)); throw new Fora('Não entendi a resposta da Sefaz. Vou conferir de novo.'); }
    if (e.tipo === 'certificado') throw new Fora(/mac verify|password/i.test(e.texto) ? 'A senha do certificado está errada.' : velho(r) ? 'Este certificado está num formato antigo, e o PHP deste computador não abre. O README ensina a converter, em Nota fiscal.' : 'Não consegui abrir o certificado. Confira se é o arquivo .pfx ou .p12 do tipo A1.', { definitivo: true });
    if (e.tipo === 'instalacao') throw new Fora(e.texto, { definitivo: true });
    return { cstat: '', motivo: emPortugues(e.texto), recusada: true };
  };
}

/** O leiaute da Receita reclama em inglês e com o nome da etiqueta: aqui vira o nome do campo. */
const CAMPO = { CEP: 'o CEP', xLgr: 'a rua', nro: 'o número do endereço', xCpl: 'o complemento do endereço', xBairro: 'o bairro', cMun: 'a cidade', xMun: 'a cidade', UF: 'o estado', IE: 'a inscrição estadual', CPF: 'o CPF', CNPJ: 'o CNPJ', fone: 'o telefone da loja', email: 'o e-mail', xNome: 'o nome', xFant: 'o nome da loja', NCM: 'o NCM do produto', CFOP: 'o CFOP', CSOSN: 'o CSOSN', xProd: 'o nome do produto', cProd: 'o código do produto', natOp: 'a natureza da operação', infCpl: 'o texto da nota', cClassTrib: 'a classificação do IBS e da CBS', CST: 'a situação do imposto', serie: 'a série', nNF: 'o número da nota' };
function emPortugues(t) { const quais = [...new Set([...t.matchAll(/Element '(?:\{[^}]*\})?(\w+)'/g)].map((m) => CAMPO[m[1]]).filter(Boolean))].slice(0, 3); if (!quais.length) return t; return `Confira ${quais.join(', ').replace(/, ([^,]*)$/, ' e $1')}: do jeito que está, a Sefaz não aceita.`; }

/** As recusas mais comuns, em português de gente. As outras aparecem como a Sefaz escreveu. */
const RECUSA = {
  203: 'A Sefaz ainda não liberou a sua empresa para emitir nota. Fale com o seu contador sobre o credenciamento.', 204: 'Este número de nota já foi usado. Emita de novo, que ela vai com o próximo.', 208: 'O CNPJ do cliente está errado.', 209: 'A inscrição estadual da loja está errada.', 213: 'O certificado é de outra empresa. O CNPJ dele precisa ser o da loja.',
  228: 'A data da nota ficou antiga. Emita de novo.', 230: 'A inscrição estadual da loja não está cadastrada na Sefaz do seu estado.', 232: 'Este cliente é empresa com inscrição estadual, e a nota precisa dela.', 237: 'O CPF do cliente está errado.', 280: 'O certificado não vale mais ou é de outro tipo.', 539: 'Este número de nota já foi usado por outro programa. Emita de novo, que ela vai com o próximo.', 778: 'O NCM de um dos produtos não existe.',
};
export const recadoDe = (r) => (RECUSA[r.cstat] ?? (r.motivo ? `${r.recusada ? '' : 'A Sefaz recusou: '}${r.motivo.replace(/\s+/g, ' ').trim()}` : 'A Sefaz recusou a nota.')).slice(0, 400);
/** Autorizada, em análise, fora do ar, não existe lá, ou recusada. */
export function leitura(r) {
  const c = String(r.cstat ?? ''); if (['100', '120', '150'].includes(c) && r.xml) return 'autorizada'; if (['103', '105', '104'].includes(c)) return 'processando'; if (c === '217') return 'sumiu';
  return !r.recusada && (!c || ['108', '109', '656', '678', '999'].includes(c)) ? 'fora' : 'erro';
}
/** O número de uma nota recusada volta a valer, menos quando a Sefaz já gastou ele. */
export const numeroVolta = (r) => !['101', '110', '151', '155', '204', '205', '206', '301', '302', '303', '539'].includes(String(r.cstat ?? ''));

const reais = (c) => (c / 100).toFixed(2); const pc = (v) => Number(String(v).replace(',', '.')) || 0; const FALSA = 'EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL';
const lugar = (e, fone) => ({ xLgr: e.rua.slice(0, 60), nro: String(e.numero || 'S/N').slice(0, 60), ...(e.complemento ? { xCpl: e.complemento.slice(0, 60) } : {}), xBairro: (e.bairro || 'Centro').slice(0, 60), cMun: String(codigoIbge(e.cidade, e.uf)), xMun: e.cidade.slice(0, 60), UF: e.uf, CEP: e.cep.replace(/\D/g, ''), cPais: '1058', xPais: 'Brasil', ...(fone ? { fone } : {}) });
/** A nota no formato do nfephp: cada par é uma etiqueta e o que vai nela. `n` é a nota da loja: quem vende, quem compra, itens e como foi pago. */
export function etiquetas(n, { numero, serie, teste }) {
  const f = n.fiscal; const r = f.reforma; const fora = n.para.uf !== n.de.uf; const doc = n.para.documento; const volta = n.tipo === 'devolucao'; const cfop = volta ? (fora ? '2202' : '1202') : fora ? f.fora : f.dentro; const l = [];
  const imposto = (cst, x) => (['01', '02', '49'].includes(cst) || Number(cst) >= 50 ? { CST: cst, vBC: '0.00', [`p${x}`]: '0.0000', [`v${x}`]: '0.00' } : { CST: cst });
  l.push(['infNFe', { versao: '4.00' }], ['ide', { cUF: String(codigoIbge(n.de.cidade, n.de.uf)).slice(0, 2), natOp: volta ? 'Devolução de venda de mercadoria' : f.natureza, mod: 55, serie, nNF: numero, dhEmi: n.quando, tpNF: volta ? 0 : 1, idDest: fora ? 2 : 1, cMunFG: String(codigoIbge(n.de.cidade, n.de.uf)), tpImp: 1, tpEmis: 1, tpAmb: teste ? 2 : 1, finNFe: volta ? 4 : 1, indFinal: 1, indPres: 2, indIntermed: 0, procEmi: 0, verProc: 'Loja' }]);
  if (volta) l.push(['refNFe', { refNFe: n.referencia }]);
  l.push(['emit', { xNome: n.de.nome.slice(0, 60), ...(n.de.fantasia ? { xFant: n.de.fantasia.slice(0, 60) } : {}), IE: n.de.ie, CRT: f.regime, CNPJ: n.cnpj }], ['enderEmit', lugar(n.de, n.de.telefone)]);
  l.push(['dest', { xNome: teste ? `NF-E EMITIDA ${FALSA}` : n.para.nome.slice(0, 60), ...(doc.length === 11 ? { CPF: doc } : { CNPJ: doc }), indIEDest: 9, ...(n.para.email ? { email: n.para.email.slice(0, 60) } : {}) }], ['enderDest', lugar(n.para)]);
  n.itens.forEach((i, k) => {
    const item = k + 1; const valor = i.preco * i.quantidade; const base = valor - i.desconto + i.frete; const parte = (p) => reais(Math.round((base * pc(p)) / 100));
    l.push(['prod', { item, cProd: i.codigo, cEAN: 'SEM GTIN', xProd: (teste && !k ? `NOTA FISCAL EMITIDA ${FALSA}` : i.nome).slice(0, 120), NCM: i.ncm, CFOP: cfop, uCom: 'UN', qCom: i.quantidade, vUnCom: reais(i.preco), vProd: reais(valor), cEANTrib: 'SEM GTIN', uTrib: 'UN', qTrib: i.quantidade, vUnTrib: reais(i.preco), ...(i.frete ? { vFrete: reais(i.frete) } : {}), ...(i.desconto ? { vDesc: reais(i.desconto) } : {}), indTot: 1 }], ['imposto', { item }]);
    l.push(['ICMSSN', { item, orig: i.origem, CSOSN: f.csosn }], ['PIS', { item, ...imposto(f.pis, 'PIS') }], ['COFINS', { item, ...imposto(f.cofins, 'COFINS') }]);
    if (r.situacao) l.push(['IBSCBS', { item, CST: r.situacao, cClassTrib: r.classe, ...(r.uf || r.cbs ? { vBC: reais(base), gIBSUF_pIBSUF: pc(r.uf), gIBSUF_vIBSUF: parte(r.uf), gIBSMun_pIBSMun: pc(r.municipio), gIBSMun_vIBSMun: parte(r.municipio), gCBS_pCBS: pc(r.cbs), gCBS_vCBS: parte(r.cbs) } : {}) }]);
  });
  l.push(['transp', { modFrete: n.entrega ? 0 : 9 }], ['pag', {}]);
  // 01 dinheiro, 03 cartão de crédito, 05 crédito da loja, 17 Pix, 90 sem pagamento.
  for (const p of volta ? [{ meio: 'nada', valor: 0 }] : n.pagos) l.push(['detPag', { tPag: { cartao: '03', pix: '17', credito: '05', nada: '90' }[p.meio] ?? '01', vPag: reais(p.valor), ...(['cartao', 'pix'].includes(p.meio) ? { tpIntegra: 2 } : {}) }]);
  l.push(['infAdic', { infCpl: ['Documento emitido por ME ou EPP optante pelo Simples Nacional. Não gera direito a crédito fiscal de IPI.', `Pedido ${n.pedido}.`, volta && `Devolução da nota ${n.referencia}.`, f.recado].filter(Boolean).join(' ') }]);
  // Alguns estados exigem o responsável pelo programa. Quem instala a própria loja responde por ela.
  if (n.de.email && n.de.telefone) l.push(['infRespTec', { CNPJ: n.cnpj, xContato: n.de.nome.slice(0, 60), email: n.de.email.slice(0, 60), fone: n.de.telefone }]);
  return l;
}
/** O que vai em todo pedido à Sefaz: quem assina e em qual ambiente. */
export const quemAssina = (s, loja, teste) => ({ certificado: s.certificado, senha: s.senha, config: { tpAmb: teste ? 2 : 1, razaosocial: loja.contato.responsavel || loja.nome, cnpj: loja.contato.documento.toUpperCase().replace(/[^0-9A-Z]/g, ''), siglaUF: loja.frete.origem.uf } });
