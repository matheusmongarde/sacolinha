import crypto from 'node:crypto';
import { precoClube } from '../compartilhado/clube.mjs';
import { contaJunto } from '../compartilhado/junto.mjs';
import { contaDo } from '../compartilhado/conta.mjs';
import { promessa } from '../compartilhado/prazo.mjs';
import { diaDe } from './analises.mjs';
import { abrirBanco, lojaPadrao } from './banco.mjs';
import { criarCargos } from './cargos.mjs';
import { criarCofre } from './cofre.mjs';
import { contas } from './contas.mjs';
import { criarEquipe } from './equipe.mjs';
import demonstracao from './conexoes/demonstracao.mjs';
import { cotaDeMentira } from './fretes.mjs';
import { juntosDe, salvarJunto } from './juntos.mjs';
import { fotoDosCustos } from './lucro.mjs';
import { porExemplos } from './produtos.mjs';
import { criarVale, gastarVale } from './vales.mjs';

// A loja de teste: uma loja inteira, com meses de movimento, para conhecer antes de abrir a sua.
// Ninguém daqui existe. Os e-mails terminam em .exemplo, que não é endereço de lugar nenhum, e os telefones começam em 90000, que ninguém tem.
const HORA = 36e5; const DIA = 864e5; const DIAS = 120;
const NOMES = 'Alice Amanda André Aurora Beatriz Benício Bianca Caio Camila Carla Cecília Clara Cláudio Daniel Débora Diego Eduarda Elisa Enzo Ester Fábio Felipe Fernanda Flávia Gael Gabriela Gustavo Helena Heitor Heloísa Igor Isabela Isadora Ivan Joana João Júlia Kauê Laís Larissa Laura Leandro Letícia Lorena Lucas Luísa Marcos Mariana Marina Miguel Mirela Murilo Natália Nicolas Noemi Olívia Otávio Patrícia Paulo Pietra Rafaela Renato Rosana Samuel Sara Sofia Tainá Teresa Tiago Valentina Vanessa Vera Vicente Vinícius Vitória Yasmin Yuri Zélia'.split(' ');
const SOBRENOMES = 'Abreu Aguiar Alencar Amaral Antunes Arruda Azevedo Barreto Bastos Bittencourt Borges Braga Brandão Cabral Camargo Campos Cardoso Carneiro Coelho Cordeiro Couto Diniz Duarte Esteves Falcão Figueira Fontes Galvão Guedes Lacerda Leal Lemos Macedo Machado Magalhães Meireles Moura Navarro Neves Paiva Peixoto Pimentel Pinheiro Prado Queiroz Rangel Resende Sampaio Siqueira Tavares Teles Valente Vargas Vasques Vilela Xavier'.split(' ');
const CIDADES = [['01310000', 'São Paulo', 'SP', 'Bela Vista', 'Avenida Paulista', 9], ['04538000', 'São Paulo', 'SP', 'Itaim Bibi', 'Rua Joaquim Floriano', 7], ['05422000', 'São Paulo', 'SP', 'Pinheiros', 'Rua dos Pinheiros', 7], ['13015000', 'Campinas', 'SP', 'Centro', 'Rua Barão de Jaguara', 5], ['14010000', 'Ribeirão Preto', 'SP', 'Centro', 'Rua General Osório', 3], ['20040000', 'Rio de Janeiro', 'RJ', 'Centro', 'Avenida Rio Branco', 6], ['24020000', 'Niterói', 'RJ', 'Centro', 'Rua da Conceição', 2], ['30130000', 'Belo Horizonte', 'MG', 'Centro', 'Avenida Afonso Pena', 5], ['38400000', 'Uberlândia', 'MG', 'Centro', 'Rua Santos Dumont', 2], ['29010000', 'Vitória', 'ES', 'Centro', 'Rua Sete de Setembro', 1], ['80010000', 'Curitiba', 'PR', 'Centro', 'Rua XV de Novembro', 4], ['86010000', 'Londrina', 'PR', 'Centro', 'Avenida Paraná', 2], ['88010000', 'Florianópolis', 'SC', 'Centro', 'Rua Felipe Schmidt', 3], ['89201000', 'Joinville', 'SC', 'Centro', 'Rua do Príncipe', 2], ['90010000', 'Porto Alegre', 'RS', 'Centro Histórico', 'Rua dos Andradas', 4], ['70040000', 'Brasília', 'DF', 'Asa Norte', 'Setor Bancário Norte', 3], ['74010000', 'Goiânia', 'GO', 'Centro', 'Avenida Goiás', 2], ['78005000', 'Cuiabá', 'MT', 'Centro', 'Rua Barão de Melgaço', 1], ['40020000', 'Salvador', 'BA', 'Centro', 'Rua Chile', 3], ['50010000', 'Recife', 'PE', 'Santo Antônio', 'Rua do Sol', 3], ['60025000', 'Fortaleza', 'CE', 'Centro', 'Rua Barão do Rio Branco', 3], ['59025000', 'Natal', 'RN', 'Cidade Alta', 'Avenida Rio Branco', 1], ['66010000', 'Belém', 'PA', 'Campina', 'Avenida Presidente Vargas', 1], ['69010000', 'Manaus', 'AM', 'Centro', 'Avenida Sete de Setembro', 1]];
const DDD = { SP: 11, RJ: 21, ES: 27, MG: 31, PR: 41, SC: 48, RS: 51, DF: 61, GO: 62, MT: 65, BA: 71, PE: 81, CE: 85, RN: 84, PA: 91, AM: 92 };
const NCM = { Relógios: '91021110', Calçados: '64041100', Beleza: '33049910', Moda: '62034200', Pet: '42010090', Casa: '94016100', Brinquedos: '95030031', Eletrônicos: '85182100' }; const PESO = { Relógios: 350, Calçados: 1100, Beleza: 400, Moda: 500, Pet: 300, Casa: 9000, Brinquedos: 600, Eletrônicos: 1500 };
const DISSE = {
  Relógios: ['Mais bonito que na foto. Uso todo dia.', 'Pulseira confortável e o mostrador é bem legível.', 'Dei de presente e a pessoa não tirou mais do pulso.', 'Chegou antes do prazo e muito bem embalado.', 'Pesado na medida, parece bem mais caro.'], Calçados: ['Serviu certinho, comprei o número que sempre uso.', 'Muito leve. Passei o dia em pé e nem senti.', 'A cor é igual à da foto. Já quero outro.', 'Já fiz duas viagens com ele e está novo.', 'Macio desde o primeiro dia.'],
  Beleza: ['Cheiro suave e rende bastante.', 'Minha pele adorou, não ficou oleosa.', 'Segundo que compro. Vale cada centavo.', 'Frasco lindo, ficou na minha pia.', 'Uma gota já resolve.'], Moda: ['Tecido ótimo, caiu super bem.', 'Costura caprichada, dá para ver a qualidade.', 'Veio bem embalada e passada.', 'Usei no trabalho e me perguntaram de onde era.', 'Lavei três vezes e a cor continua igual.'], Pet: ['Resistente! Meu cachorro puxa muito e aguentou.', 'Tamanho certinho, seguimos a medida do site.', 'Fácil de colocar, ele nem reclamou.', 'A trava é firme, dá segurança na rua.', 'Fecho bom e não machuca o pelo.'],
  Casa: ['Mudou a cara da sala.', 'Firme e muito confortável. Montei em dez minutos.', 'Chegou bem protegida, sem um arranhão.', 'Cor linda, combinou com tudo.', 'Sentei e não quis levantar.'], Brinquedos: ['Minha filha dorme abraçada com ele.', 'Fofo demais e muito bem costurado.', 'Presente certeiro.', 'Dei para o meu sobrinho e virou o preferido.', 'Material bom, não solta pelo.'], Eletrônicos: ['Som limpo e grave na medida.', 'Bateria dura o dia inteiro.', 'Fácil de ligar, funcionou de primeira.', 'Pequena, mas enche a sala.', 'Levei para a praia e aguentou bem.'],
};
const QUEBROU = { Relógios: 'O ponteiro parou no segundo dia.', Calçados: 'A sola descolou na primeira semana.', Beleza: 'Chegou vazando dentro da caixa.', Moda: 'A costura abriu no primeiro dia.', Pet: 'A trava não fecha direito.', Casa: 'Um dos pés veio solto.', Brinquedos: 'Uma das costuras abriu.', Eletrônicos: 'Não liga, já tentei em outra tomada.' };
const RUIM = [[3, 'Gostei do produto, mas a entrega demorou mais do que eu esperava.'], [3, 'Bom, só achei a cor um pouco diferente da tela.'], [2, 'A caixa chegou amassada. O produto está inteiro.'], [3, 'Bonito, mas pelo preço eu esperava uma embalagem melhor.'], [1, null]];
const CENAS = { Relógios: ['cena-relogios-1', 'cena-relogios-10', 'cena-relogios-3', 'cena-relogios-7'], Calçados: ['cena-calcados-11', 'cena-calcados-13', 'cena-calcados-9'], Pet: ['cena-pet-10', 'cena-pet-12', 'cena-pet-9'], Casa: ['cena-moveis-10', 'cena-moveis-7'], Moda: ['cena-roupas-6', 'cena-roupas-1'], Brinquedos: ['crua-urso'], Eletrônicos: ['cena-eletronicos-5'] };

const normal = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const cpf = (n) => { const d = String(n).padStart(9, '0').split('').map(Number); for (const k of [10, 11]) { const s = d.reduce((t, x, i) => t + x * (k - i), 0) % 11; d.push(s < 2 ? 0 : 11 - s); } return d.join(''); };
/** Sorteio com semente: toda loja de teste nasce igual, só as datas mudam. */
function sorte(semente) { let s = semente; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; const entre = (a, b) => a + Math.floor(r() * (b - a + 1)); return { r, entre, um: (l) => l[Math.floor(r() * l.length)], pesado: (l, peso) => { let x = r() * l.reduce((t, i) => t + peso(i), 0); return l.find((i) => (x -= peso(i)) < 0) ?? l.at(-1); } }; }

function montarLoja(banco) {
  const l = lojaPadrao('outro', 'Girassol');
  Object.assign(l, {
    contato: { whatsapp: '11900000000', email: 'oi@girassol.exemplo', instagram: '', endereco: 'Praça da Sé, 100, São Paulo', responsavel: 'Loja Girassol de Exemplo LTDA', documento: '11.222.333/0001-81' }, meta: 18_000_000,
    entregas: [...l.entregas, { id: 'motoboy', nome: 'Motoboy na cidade', preco: 1200, prazo: 'no mesmo dia', dias: 0, endereco: true, gratisAcima: null, area: 'cidade' }],
    gratis: [{ id: 'acima-de-400', liga: true, nome: 'Acima de R$ 400 no Sudeste', minimo: 40000, ufs: ['SP', 'RJ', 'MG', 'ES'], produtos: [], primeira: false, teto: 4000, vale: 'barata' }],
  });
  l.pagamento.entrega = true; Object.assign(l.frete, { ie: '110042490114', origem: { cep: '01001000', rua: 'Praça da Sé', numero: '100', complemento: '', bairro: 'Sé', cidade: 'São Paulo', uf: 'SP' } }); Object.assign(l.regras, { descontoPix: 5, parcelas: 6, parcelaMin: 3000, expira: 24 });
  l.custos = { embalagem: 250, imposto: 600, taxas: { pix: 99, cartao: 499, entrega: 0 } }; Object.assign(l.clube, { liga: true, nome: 'Clube Girassol', preco: 3990, frase: 'Dez por cento em tudo e frete por nossa conta, todo mês.' }); Object.assign(l.lembrar, { cupom: 'VOLTEI10' }); l.avaliar.premio = 1000;
  banco.guardar('loja', l); porExemplos(banco, l.tipo); return banco.loja();
}

function montarProdutos(banco, s, t0) {
  banco.faz('UPDATE produtos SET exemplo = 0'); banco.faz('UPDATE colecoes SET exemplo = 0'); // aqui eles são os produtos da loja, não um molde para trocar
  let n = 0;
  for (const p of banco.todos('SELECT id, preco, categoria FROM produtos ORDER BY id')) {
    banco.faz('UPDATE produtos SET custo = ?, ncm = ?, peso = ?, criado_em = ? WHERE id = ?', Math.round(p.preco * (0.38 + s.r() * 0.14)), NCM[p.categoria] ?? '95030099', PESO[p.categoria] ?? 500, t0 - DIAS * DIA - n * HORA, p.id); n += 1;
    for (const [i, v] of banco.todos('SELECT id FROM variantes WHERE produto_id = ? ORDER BY ordem', p.id).entries()) {
      banco.faz('UPDATE variantes SET estoque = ?, sku = ? WHERE id = ?', p.preco > 200000 ? s.entre(1, 5) : s.r() < 0.06 ? 0 : s.r() < 0.1 ? s.entre(1, 3) : s.entre(8, 46), `${normal(p.categoria).slice(0, 3).toUpperCase()}-${p.id}${i ? `-${i + 1}` : ''}`, v.id);
      for (const d of [96, 63, 31, 9]) if (s.r() < 0.7) banco.faz("INSERT INTO movimentos (variante_id, quantidade, motivo, quando) VALUES (?,?,'entrada',?)", v.id, s.um([5, 10, 12, 20, 30]), t0 - (d - s.entre(0, 6)) * DIA);
    }
  }
  const cat = new Map(banco.todos('SELECT id, categoria FROM produtos').map((p) => [p.id, p.categoria])); const peso = new Map([...cat.keys()].map((id) => [id, 0.3 + s.r() ** 2 * 4])); // uns vendem muito mais que os outros
  return banco.todos('SELECT v.id, v.produto_id, v.valores, v.preco, v.estoque, p.nome, p.preco AS cheio, p.custo, p.ncm, p.peso FROM variantes v JOIN produtos p ON p.id = v.produto_id ORDER BY v.id').map((v) => {
    const valores = JSON.parse(v.valores); const fotos = banco.todos('SELECT arquivo, fundo, valor FROM fotos WHERE produto_id = ? ORDER BY ordem', v.produto_id); const f = fotos.find((x) => valores.includes(x.valor)) ?? fotos[0]; const preco = v.preco ?? v.cheio;
    return { ...v, preco, valores, categoria: cat.get(v.produto_id), foto: f?.arquivo ?? null, fundo: f?.fundo ?? null, chance: (peso.get(v.produto_id) * (preco > 200000 ? 0.08 : preco > 90000 ? 0.35 : 1)) / banco.um('SELECT COUNT(*) AS n FROM variantes WHERE produto_id = ?', v.produto_id).n };
  });
}

function montarGente(s) {
  const vistos = new Set(); const l = [];
  while (l.length < 330) {
    const nome = `${s.um(NOMES)} ${s.um(SOBRENOMES)}`; if (vistos.has(nome)) continue; vistos.add(nome); const n = l.length; const [cep, cidade, uf, bairro, rua] = s.pesado(CIDADES, (c) => c[5]);
    // Um terço compra sempre, o resto uma ou duas vezes: é o que faz a ficha do cliente ter história.
    l.push({ nome, email: `${normal(nome).replace(' ', '.')}@cliente.exemplo`, telefone: `${DDD[uf]}90000${String(1000 + n)}`, documento: cpf(1000 + n), chance: n % 3 === 0 ? 3 + s.r() * 5 : 0.6, desde: s.r() * 0.8 * DIAS, endereco: { cep, rua, numero: String(s.entre(12, 1980)), complemento: s.r() < 0.4 ? `Apto ${s.entre(11, 184)}` : '', bairro, cidade, uf } });
  }
  return l;
}

/** Loja nenhuma vende igual toda hora: mais no fim do dia, mais no fim de semana, e crescendo com o tempo. */
function horarios(s, agora, campanhas) {
  const l = [];
  for (let d = DIAS; d >= 0; d -= 1) {
    const meia = Date.parse(diaDe(agora - d * DIA)) + 3 * HORA; const semana = new Date(meia).getUTCDay(); const n = Math.round((4 + (DIAS - d) * 0.055) * (semana === 0 ? 0.8 : semana === 6 ? 1.25 : semana === 1 ? 1.15 : 1) * (campanhas.some((c) => meia >= c.comeca && meia < c.acaba) ? 1.9 : 1) * (0.7 + s.r() * 0.65));
    for (let i = 0; i < n; i += 1) { const t = meia + s.um([8, 9, 10, 11, 12, 12, 13, 14, 15, 16, 18, 19, 20, 20, 21, 21, 22]) * HORA + s.entre(0, 59) * 6e4 + s.entre(0, 59999); if (t < agora - 3 * 6e4) l.push(t); }
  }
  // Abriu de manhãzinha? Hoje já tem movimento mesmo assim.
  for (const h of [0.2, 0.7, 1.6, 2.4, 4, 6, 9]) l.push(Math.round(agora - h * HORA)); return l.sort((a, b) => a - b);
}

/** O caminho do pacote, do depósito até a porta. */
const passosDoPacote = (e) => [['Objeto postado', 'São Paulo', 'SP', 0], ['Em transferência, chegou à unidade', 'Cajamar', 'SP', 0.22], ['Em transferência, chegou à unidade', e.uf === 'SP' ? 'Campinas' : CIDADES.find((c) => c[2] === e.uf)[1], e.uf, 0.6], ['Chegou à cidade de entrega', e.cidade, e.uf, 0.82], ['Saiu para entrega', e.cidade, e.uf, 0.95], ['Entregue', e.cidade, e.uf, 1]].filter((x, i, l) => !i || x[1] !== l[i - 1][1] || x[0] !== l[i - 1][0]);

function montarPedidos(banco, loja, s, agora, { itens, gente, time, campanhas, clube }) {
  const conjuntos = juntosDe(banco); const doProduto = (id) => itens.find((v) => v.produto_id === id && v.estoque > 0) ?? itens.find((v) => v.produto_id === id);
  const feitos = []; const cotados = new Map(); const custos = fotoDosCustos(loja);
  const passo = (id, x, t, por = '') => banco.faz('INSERT INTO pedido_passos (pedido_id, passo, quando, por) VALUES (?,?,?,?)', id, x, Math.round(t), por);
  for (const criado of horarios(s, agora, campanhas)) {
    const idade = (agora - criado) / DIA; const pessoa = s.pesado(gente, (g) => (DIAS - idade < g.desde ? 0.02 : g.chance)); const e = pessoa.endereco; const camp = campanhas.find((c) => criado >= c.comeca && criado < c.acaba) ?? null; const socio = clube.get(pessoa.email); const doClube = Boolean(socio && criado > socio.desde && !camp);
    const levou = new Map(); for (let k = s.pesado([1, 2, 3, 4], (n) => [0, 62, 25, 9, 4][n]); k > 0; k -= 1) { const v = s.pesado(itens, (i) => i.chance); levou.set(v.produto_id, { v, q: v.preco < 20000 && s.r() < 0.14 ? 2 : 1 }); }
    if (s.r() < 0.045) { levou.clear(); for (const id of s.um(conjuntos).produtos) levou.set(id, { v: doProduto(id), q: 1 }); }
    let subtotal = 0; let deu = 0; let poupou = 0; const linhas = [...levou.values()].map(({ v, q }) => { const comCamp = camp ? Math.round(v.preco * (1 - camp.desconto / 100)) : v.preco; const preco = doClube ? precoClube(comCamp, loja.clube.desconto) : comCamp; deu += (v.preco - comCamp) * q; poupou += (comCamp - preco) * q; subtotal += preco * q; return { v, q, preco }; });
    const { total: junto, quais } = contaJunto(linhas.map((i) => ({ produto: i.v.produto_id, preco: i.preco, quantidade: i.q })), conjuntos); const pesa = linhas.reduce((t, i) => t + i.v.peso * i.q, 0); const jeito = s.r(); let entrega; let custoFrete = null; const pertinho = e.cidade === 'São Paulo';
    if (pertinho && jeito < 0.22) entrega = { nome: 'Retirar na loja', prazo: '', endereco: false, preco: 0, conta: { dias: 0, preparo: 1, propria: true } };
    else if (pertinho && jeito < 0.7) entrega = { nome: 'Motoboy na cidade', prazo: 'no mesmo dia', endereco: true, preco: 1200, conta: { dias: 0, preparo: 0, propria: true } };
    else {
      const k = `${e.cep}-${pesa}`; if (!cotados.has(k)) cotados.set(k, cotaDeMentira({ de: loja.frete.origem.cep, para: e.cep, itens: [{ id: 1, peso: pesa, quantidade: 1 }] })); const x = cotados.get(k)[s.r() < 0.74 ? 0 : 1]; custoFrete = x.preco;
      entrega = { nome: `Demonstração ${x.nome}`, prazo: `até ${x.dias + 1} dias úteis`, endereco: true, preco: x.preco, conta: { dias: x.dias, preparo: 1, propria: false }, servico: { conexao: 'demonstracao', id: x.id, nome: `Demonstração ${x.nome}`, preco: x.preco } };
    }
    const cheio = entrega.preco; let regra = ''; const g = loja.gratis[0]; if (cheio && doClube) { entrega.preco = 0; regra = loja.clube.nome; } else if (cheio && subtotal >= g.minimo && g.ufs.includes(e.uf)) { entrega.preco = Math.max(0, cheio - g.teto); regra = g.nome; }
    const cupom = !camp && !doClube && s.r() < 0.13 ? s.um([{ codigo: 'VOLTEI10', tipo: 'percentual', valor: 10 }, { codigo: 'PRIMEIRA', tipo: 'percentual', valor: 8 }, { codigo: 'FRETEZERO', tipo: 'frete', valor: 0 }, { codigo: 'PRESENTE30', tipo: 'valor', valor: 3000 }].filter((x) => subtotal >= ({ FRETEZERO: 15000, PRESENTE30: 25000 }[x.codigo] ?? 0))) : null; if (cupom?.tipo === 'frete' && entrega.preco) regra = 'Cupom FRETEZERO';
    const meio = pertinho && entrega.preco === 1200 && s.r() < 0.12 ? 'entrega' : s.r() < 0.57 ? 'pix' : 'cartao'; const c = contaDo({ subtotal, junto, entrega: { preco: entrega.preco, gratisAcima: null }, cupom, pagamento: meio, descontoPix: loja.regras.descontoPix });
    // Em que pé está: quem comprou há mais tempo já recebeu.
    const x = s.r(); const naoPagou = meio !== 'entrega' && (idade < 0.9 ? x < 0.34 : x < 0.035); const desistiu = !naoPagou && idade > 1 && x > 0.975; const dia = promessa(loja, entrega.conta, criado); const saiu = Date.parse(dia.sai) + 3 * HORA + (15 + s.r() * 3) * HORA; let chegou = Date.parse(dia.chega) + 3 * HORA + (10 + s.r() * 8) * HORA - (entrega.conta.propria ? 0 : s.entre(0, 2) * DIA); if (chegou < saiu + 2 * HORA) chegou = saiu + (2 + s.r() * 3) * HORA; if (s.r() < 0.05) chegou += 3 * DIA;
    const emperrou = !naoPagou && !desistiu && idade > 2 && idade < 6 && s.r() < 0.05; const etapa = naoPagou ? (idade < 0.9 ? 'novo' : 'cancelado') : desistiu ? 'cancelado' : emperrou ? 'novo' : agora > chegou ? 'entregue' : agora > saiu ? 'enviado' : 'novo';
    const pago = naoPagou ? null : meio === 'entrega' ? (etapa === 'entregue' ? chegou : null) : criado + (meio === 'pix' ? s.entre(1, 25) : s.entre(1, 3)) * 6e4; if (pago && pago > agora) continue;
    const corre = s.r(); const separado = etapa === 'enviado' || etapa === 'entregue' ? saiu - 5 * HORA : etapa === 'novo' && !naoPagou && corre > 0.42 ? Math.min(agora - 40 * 6e4, criado + 3 * HORA) : null; const embalado = etapa === 'enviado' || etapa === 'entregue' ? saiu - 3 * HORA : separado && corre > 0.7 ? separado + 25 * 6e4 : null;
    const codigo = crypto.randomBytes(12).toString('base64url');
    const id = Number(banco.faz(`INSERT INTO pedidos (codigo, repeticao, nome, telefone, email, documento, entrega, endereco, observacao, subtotal, frete, total, pagamento, criado_em, etapa, pago_em, desconto, desconto_pix, cupom, vence_em, frete_cheio, frete_regra, custos, campanha_id, campanha_deu, clube_id, clube_poupou, prazo, sai, chega, separado_em, embalado_em, rastreio, junto, juntos) VALUES (${Array(35).fill('?').join(',')})`,
      codigo, crypto.randomUUID(), pessoa.nome, pessoa.telefone, pessoa.email, pessoa.documento, JSON.stringify({ nome: entrega.nome, prazo: entrega.prazo, endereco: entrega.endereco, ...(entrega.servico ? { servico: entrega.servico } : {}) }), entrega.endereco ? JSON.stringify(e) : null, s.r() < 0.07 ? s.um(['Pode deixar com a portaria.', 'É presente, tem como embrulhar?', 'Entregar depois das 14h, por favor.', 'Interfone quebrado, me chama no WhatsApp.']) : '',
      subtotal, c.frete, c.total, meio, criado, etapa, pago && Math.round(pago), junto + c.desconto + c.pix, c.pix, cupom?.codigo ?? '', naoPagou ? criado + 24 * HORA : null, cheio, regra, custos, camp && deu ? camp.id : null, deu, doClube ? socio.id : null, doClube ? poupou + (cheio - entrega.preco) : 0, JSON.stringify(entrega.conta), naoPagou ? null : dia.sai, naoPagou ? null : dia.chega, separado && Math.round(separado), embalado && Math.round(embalado), entrega.servico && ['enviado', 'entregue'].includes(etapa) ? `DEMO${String(feitos.length + 1).padStart(8, '0')}` : '', junto, quais.length ? JSON.stringify(quais) : null).lastInsertRowid);
    for (const i of linhas) banco.faz('INSERT INTO pedido_itens (pedido_id, produto_id, variante_id, nome, opcao, foto, fundo, preco, quantidade, tirou_estoque, custo, ncm) VALUES (?,?,?,?,?,?,?,?,?,1,?,?)', id, i.v.produto_id, i.v.id, i.v.nome, i.v.valores.join(', '), i.v.foto, i.v.fundo, i.preco, i.q, i.v.custo, i.v.ncm);
    passo(id, 'novo', criado); if (pago && meio !== 'entrega') passo(id, 'pago', pago); if (separado) passo(id, 'separado', separado, s.um(time.separa)); if (embalado) passo(id, 'embalado', embalado, s.um(time.separa));
    if (etapa === 'enviado' || etapa === 'entregue') passo(id, 'enviado', saiu, s.um(time.separa)); if (etapa === 'entregue') { passo(id, 'entregue', chegou); if (meio === 'entrega') passo(id, 'pago', chegou); } const cancelou = naoPagou ? criado + 24 * HORA : Math.min(agora - 1e4, criado + s.entre(2, 20) * HORA); if (etapa === 'cancelado') passo(id, 'cancelado', cancelou);
    let pg = null; if (meio !== 'entrega') { const estado = pago ? 'pago' : etapa === 'cancelado' ? 'cancelado' : 'aberto'; pg = Number(banco.faz('INSERT INTO pagamentos (pedido_id, conexao, meio, valor, estado, externo, referencia, chave, dados, taxa, vence_em, criado_em, conferido_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', id, demonstracao.id, meio, c.total, estado, crypto.randomUUID(), `${codigo}-${id}`, crypto.randomUUID(), JSON.stringify(estado === 'aberto' ? { copia: `DEMONSTRACAO.${codigo}` } : { simulado: estado }), pago ? Math.round((c.total * (meio === 'pix' ? 99 : 499)) / 10000) : null, naoPagou ? criado + 24 * HORA : null, criado, Math.round(pago ?? criado)).lastInsertRowid); }
    if (entrega.servico && (embalado || etapa === 'enviado' || etapa === 'entregue')) {
      const cod = `DEMO${String(id).padStart(8, '0')}`; banco.faz("INSERT INTO envios (pedido_id, conexao, servico, nome, externo, preco, estado, rastreio, fase, criado_em) VALUES (?,?,?,?,?,?,'pronta',?,?,?)", id, demonstracao.id, entrega.servico.id, entrega.nome, cod, custoFrete, cod, etapa === 'entregue' ? 'entregue' : '', Math.round(embalado ?? saiu)); banco.faz('UPDATE pedidos SET rastreio = ? WHERE id = ?', cod, id);
      if (etapa !== 'novo') { let fase = 'andando'; for (const [txt, cid, uf, k] of passosDoPacote(e)) { const t = saiu + (chegou - saiu) * k; if (t > agora) break; banco.faz('INSERT INTO rastros (pedido_id, quando, texto, cidade, uf) VALUES (?,?,?,?,?)', id, Math.round(t), txt, cid, uf); if (txt === 'Saiu para entrega') fase = 'chegando'; } if (etapa === 'enviado') banco.faz('UPDATE envios SET fase = ? WHERE pedido_id = ?', fase, id); }
    }
    feitos.push({ id, codigo, etapa, meio, pago, criado, chegou, saiu, cancelou, total: c.total, subtotal, pessoa, linhas, pg, entrega });
  }
  return feitos;
}

function devolver(banco, p, valor, motivo, quando, falhou = false) {
  if (!p.pg || valor <= 0) return; const q = Math.round(quando); banco.faz('INSERT INTO devolucoes (pagamento_id, valor, estado, motivo, chave, erro, criada_em, terminou) VALUES (?,?,?,?,?,?,?,?)', p.pg, valor, falhou ? 'falhou' : 'feita', motivo, crypto.randomUUID(), falhou ? 'O serviço de pagamento disse que não tem saldo para devolver.' : '', q, q + 9e4);
  if (falhou) return; banco.faz('UPDATE pagamentos SET devolvido = devolvido + ?, dados = ? WHERE id = ?', valor, JSON.stringify({ simulado: 'pago', devolvido: valor }), p.pg); banco.faz('UPDATE pedidos SET devolvido = devolvido + ? WHERE id = ?', valor, p.id); banco.faz("INSERT INTO pedido_passos (pedido_id, passo, quando) VALUES (?, 'devolvido', ?)", p.id, q);
}

function montarTrocas(banco, s, agora, feitos, itens) {
  const recentes = feitos.filter((p) => p.etapa === 'entregue' && p.chegou < agora - 0.6 * DIA && p.meio !== 'entrega').reverse(); const usadas = new Set();
  const FALAS = { tamanho: ['Achei que era maior.', 'Ficou apertado, preciso de um número acima.', 'Ficou grande em mim.'], errado: ['Veio outra cor.', 'Mandaram um modelo diferente do que comprei.'], desistiu: ['Mudei de ideia, desculpa.', 'Ganhei um igual de presente.'] };
  const ESTADOS = [...Array(5).fill('pedida'), ...Array(4).fill('aprovada'), ...Array(3).fill('voltando'), ...Array(3).fill('chegou'), ...Array(16).fill('feita'), 'recusada', 'recusada', 'recusada']; const ATE = { pedida: ['pedida'], aprovada: ['pedida', 'aprovada'], voltando: ['pedida', 'aprovada', 'voltando'], chegou: ['pedida', 'aprovada', 'voltando', 'chegou'], feita: ['pedida', 'aprovada', 'voltando', 'chegou', 'feita'], recusada: ['pedida', 'recusada'] };
  for (const [k, estado] of ESTADOS.entries()) {
    const viva = !['feita', 'recusada'].includes(estado); const p = recentes.find((x) => !usadas.has(x.id) && (viva ? x.chegou > agora - 9 * DIA : x.chegou < agora - 14 * DIA) && s.r() < 0.4); if (!p) continue; usadas.add(p.id); const i = banco.um('SELECT * FROM pedido_itens WHERE pedido_id = ? ORDER BY id LIMIT 1', p.id);
    const outra = itens.find((v) => v.produto_id === i.produto_id && v.id !== i.variante_id && v.estoque > 1); const motivo = outra && k % 2 === 0 ? 'tamanho' : s.um(['defeito', 'errado', 'desistiu', 'defeito']); const quer = viva && outra && motivo !== 'desistiu' && k % 3 !== 2 ? 'troca' : k % 2 ? 'dinheiro' : 'credito'; const passos = ATE[estado]; const abriu = Math.min(p.chegou + s.entre(6, 60) * HORA, agora - passos.length * 5 * HORA); const vao = (Math.min(agora - 2 * HORA, abriu + 9 * DIA) - abriu) / passos.length; const cobrado = Math.round((i.preco * p.total) / Math.max(p.total, p.subtotal));
    let vale = null; const fim = abriu + vao * (passos.length - 1); if (estado === 'feita' && quer === 'credito') { vale = criarVale(banco, { email: p.pessoa.email, valor: cobrado, motivo: `Troca do pedido ${p.id}` }).id; banco.faz('UPDATE vales SET criado_em = ? WHERE id = ?', Math.round(fim), vale); }
    const id = Number(banco.faz('INSERT INTO trocas (pedido_id, estado, motivo, texto, fotos, quer, valor, como, codigo, resposta, devolvido, vale_id, criada_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', p.id, estado, motivo, motivo === 'defeito' ? QUEBROU[itens.find((v) => v.id === i.variante_id).categoria] : s.um(FALAS[motivo]), JSON.stringify(['defeito', 'errado'].includes(motivo) && i.foto ? [i.foto] : []), quer, cobrado, passos.length > 2 || estado === 'aprovada' ? 'postar' : '', ['voltando', 'chegou', 'feita'].includes(estado) ? `DEMOVOLTA${p.id}` : '', estado === 'recusada' ? 'O prazo para trocar por gosto já passou. Se tiver defeito, manda uma foto que a gente resolve.' : '', estado === 'feita' && quer === 'dinheiro' ? cobrado : 0, vale, Math.round(abriu)).lastInsertRowid);
    banco.faz('INSERT INTO troca_itens (troca_id, item_id, quantidade, variante_id, opcao, reservou, voltou) VALUES (?,?,1,?,?,?,?)', id, i.id, quer === 'troca' ? outra.id : null, quer === 'troca' ? outra.valores.join(', ') : '', quer === 'troca' ? 1 : 0, estado === 'feita' ? 1 : 0); passos.forEach((x, n) => banco.faz('INSERT INTO troca_passos (troca_id, passo, quando) VALUES (?,?,?)', id, x, Math.round(abriu + vao * n)));
    if (estado === 'feita' && quer === 'dinheiro') devolver(banco, p, cobrado, 'Devolução', fim);
  }
  const canceladas = feitos.filter((p) => p.etapa === 'cancelado' && p.pago); canceladas.forEach((p, i) => devolver(banco, p, p.total, 'Pedido cancelado', p.cancelou, i === canceladas.length - 1)); return usadas;
}

function montarNotas(banco, s, agora, feitos) {
  let numero = 1200; const deles = feitos.filter((p) => p.pago && p.entrega.endereco && p.criado > agora - 75 * DIA && p.etapa !== 'cancelado'); const fim = deles.length;
  for (const [i, p] of deles.entries()) {
    if (i >= fim - 3) continue; const ruim = i === fim - 8 || i === fim - 14; const falta = i === fim - 11; const estado = ruim ? 'erro' : falta ? 'falta' : i === fim - 30 || i === fim - 90 ? 'cancelada' : 'autorizada'; const t = Math.round(p.pago + s.entre(1, 4) * 6e4); if (!ruim && !falta) numero += 1;
    banco.faz("INSERT INTO notas_fiscais (pedido_id, tipo, conexao, ref, estado, recado, teste, chave, numero, serie, criada_em, autorizada_em) VALUES (?, 'venda', 'demonstracao', ?, ?, ?, 1, ?, ?, '1', ?, ?)", p.id, `loja-${p.codigo}-1`, estado, ruim ? 'O NCM de um dos produtos não existe.' : falta ? 'Falta o CPF do cliente.' : '', ruim || falta ? '' : String(numero).padStart(44, '0'), ruim || falta ? '' : String(numero), t, ruim || falta ? null : t);
    if (falta) banco.faz("UPDATE pedidos SET documento = '' WHERE id = ?", p.id); if (!ruim && !falta) banco.faz("INSERT INTO pedido_passos (pedido_id, passo, quando) VALUES (?, 'nota', ?)", p.id, t);
  }
}

function montarAvaliacoes(banco, s, agora, feitos, usadas) {
  const DONO = ['Que bom que gostou! Obrigado por contar.', 'Ficamos felizes demais. Volte sempre!', 'Obrigado pelo carinho e pela foto linda.']; const prontos = feitos.filter((p) => p.etapa === 'entregue' && p.chegou < agora - DIA); let novas = 0; let ruins = 0; const vezes = {};
  for (const p of [...prontos].reverse()) {
    if (s.r() > 0.46) continue; const i = p.linhas[0]; const ruim = usadas.has(p.id) ? s.r() < 0.7 : s.r() < 0.07; const [nota, texto] = ruim ? (([n, t]) => [n, t ?? `${QUEBROU[i.v.categoria]} Quero trocar.`])(RUIM[(ruins += 1) % RUIM.length]) : [s.r() < 0.78 ? 5 : 4, DISSE[i.v.categoria][(vezes[i.v.categoria] = (vezes[i.v.categoria] ?? 0) + 1) % DISSE[i.v.categoria].length]]; const quando = Math.min(agora - 9e5, p.chegou + s.entre(20, 110) * HORA); const nova = quando > agora - 4 * DIA && novas < 14; if (nova) novas += 1; const cenas = CENAS[i.v.categoria]; const fotos = !ruim && cenas && s.r() < 0.2 ? [`exemplos/${s.um(cenas)}.webp`] : []; const partes = p.pessoa.nome.split(' ');
    banco.faz('INSERT INTO avaliacoes (pedido_id, produto_id, nota, texto, fotos, nome, opcao, estado, resposta, criada) VALUES (?,?,?,?,?,?,?,?,?,?)', p.id, i.v.produto_id, nota, s.r() < 0.16 && !ruim ? '' : texto, JSON.stringify(fotos), `${partes[0]} ${partes[1][0]}.`, i.v.valores.join(', '), nova ? 'nova' : 'publicada', nova ? '' : ruim ? 'Sentimos muito. Já chamamos você no WhatsApp para resolver.' : s.r() < 0.25 ? s.um(DONO) : '', Math.round(quando));
  }
}

function montarClube(banco, loja, s, agora, gente) {
  const socios = new Map();
  for (const [i, g] of gente.filter((x, i) => x.chance < 1 || i % 15 === 0).slice(0, 72).entries()) {
    const estado = i % 24 === 0 ? 'atrasada' : i % 13 === 7 ? 'pausada' : i % 10 === 8 ? 'cancelada' : 'ativa'; const desde = Math.round(agora - (12 + s.r() * 85) * DIA); const cob = []; for (let t = desde; t < agora; t += 30 * DIA) cob.push({ externo: crypto.randomUUID(), valor: loja.clube.preco, estado: 'paga', em: t, ate: t + 30 * DIA, recado: '' }); const ate = cob.at(-1).ate; let vale = ate; const RECADO = 'O cartão não tem limite para esta compra.';
    if (estado === 'atrasada') { const c = cob.at(-1); Object.assign(c, { estado: 'falhou', recado: RECADO, ate: c.em }); vale = c.em + 2 * DIA; }
    const id = Number(banco.faz('INSERT INTO assinaturas (codigo, email, nome, conexao, externo, estado, preco, chave, valido_ate, proxima, volta_em, comecou_em, terminou_em, recado, dados, criado_em, conferido_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', crypto.randomBytes(12).toString('base64url'), g.email, g.nome, demonstracao.id, crypto.randomUUID(), estado, loja.clube.preco, crypto.randomUUID(), vale, estado === 'cancelada' ? null : ate, estado === 'pausada' ? ate + 29 * DIA : null, desde, estado === 'cancelada' ? Math.round(agora - 3 * DIA) : null, estado === 'atrasada' ? RECADO : '',
      JSON.stringify({ volta: '', pagador: g.email, sim: { estado: estado === 'atrasada' ? 'ativa' : estado, proxima: ate, cobrancas: [...cob].reverse() }, ...(estado === 'pausada' ? { cobraEm: ate + 30 * DIA } : {}) }), desde, agora).lastInsertRowid);
    for (const c of cob) banco.faz('INSERT INTO assinatura_cobrancas (assinatura_id, externo, valor, estado, em, ate, recado) VALUES (?,?,?,?,?,?,?)', id, c.externo, c.valor, c.estado, c.em, c.ate, c.recado); socios.set(g.email, { id, desde });
  }
  return socios;
}

function montarResto(banco, s, agora, feitos, gente, itens) {
  const compraram = [...new Map(feitos.filter((p) => p.pago).map((p) => [p.pessoa.email, p.pessoa])).values()];
  for (const g of compraram.slice(0, 190)) { banco.faz('INSERT INTO compradores (email, nome, telefone, documento, criado_em) VALUES (?,?,?,?,?)', g.email, g.nome, g.telefone, g.documento, agora - s.entre(5, 100) * DIA); banco.faz('INSERT INTO enderecos (email, dados, usado_em) VALUES (?,?,?)', g.email, JSON.stringify(g.endereco), agora - s.entre(1, 60) * DIA); }
  for (const g of gente) if (s.r() < 0.5) banco.faz('INSERT OR IGNORE INTO inscritos (email, quando) VALUES (?,?)', g.email, agora - s.entre(0, 110 * 24) * HORA);
  for (let d = DIAS; d >= 0; d -= 1) banco.faz('INSERT INTO visitas (dia, quantas) VALUES (?,?)', diaDe(agora - d * DIA), Math.round((150 + (DIAS - d) * 2.4) * (0.75 + s.r() * 0.5) * (d ? 1 : 0.45)));
  // Sacolas paradas agora e as que voltaram depois do lembrete.
  const livres = gente.filter((g) => !feitos.some((p) => p.pessoa === g && p.criado > agora - 4 * DIA)); const codigo = () => crypto.randomBytes(12).toString('base64url'); const enche = () => JSON.stringify(Array.from({ length: s.entre(1, 3) }, () => s.pesado(itens.filter((v) => v.estoque > 2), (v) => v.chance).id).filter((v, i, l) => l.indexOf(v) === i).map((variante) => ({ variante, quantidade: 1 })));
  for (let i = 0; i < 24; i += 1) { const t = Math.round(agora - (0.4 + i * 3.6 + s.r() * 2) * HORA); banco.faz('INSERT INTO sacolas (codigo, email, itens, estado, criada, mexida, lembrada, lembrada2, voltou) VALUES (?,?,?,?,?,?,?,?,?)', codigo(), livres[i].email, enche(), 'aberta', t - 9e5, t, t < agora - 3 * HORA ? t + 2 * HORA : null, t < agora - 30 * HORA ? t + 26 * HORA : null, t < agora - 6 * HORA && i % 3 === 0 ? t + 4 * HORA : null); }
  for (const p of feitos.filter((x) => x.pago && x.criado > agora - 28 * DIA && x.criado < agora - DIA).filter((_, i) => i % 13 === 0)) banco.faz("INSERT INTO sacolas (codigo, email, itens, estado, criada, mexida, lembrada, voltou, pedido_id) VALUES (?,?,?,'comprou',?,?,?,?,?)", codigo(), p.pessoa.email, JSON.stringify(p.linhas.map((i) => ({ variante: i.v.id, quantidade: i.q }))), p.criado - 5 * HORA, p.criado - 5 * HORA, p.criado - 3 * HORA, p.criado - HORA, p.id);
  for (const v of itens.filter((x) => x.estoque === 0)) for (let i = s.entre(1, 6); i > 0; i -= 1) banco.faz('INSERT OR IGNORE INTO esperas (email, variante_id, criada, codigo) VALUES (?,?,?,?)', s.um(gente).email, v.id, Math.round(agora - s.r() * 12 * DIA), codigo());
  for (const [i, g] of compraram.slice(8, 26).entries()) { const v = criarVale(banco, { email: g.email, valor: s.um([2000, 3000, 5000, 8900]), motivo: s.um(['Atraso na entrega', 'Presente de aniversário', 'Desculpa pela caixa amassada']) }); banco.faz('UPDATE vales SET criado_em = ? WHERE id = ?', agora - s.entre(2, 60) * DIA, v.id); const p = i % 3 === 0 && feitos.findLast((x) => x.pessoa === g && x.etapa === 'entregue' && x.total > 9000); if (p) gastarVale(banco, v.id, p.id, 1500); }
  for (const g of compraram.slice(30, 74)) banco.faz('INSERT INTO conversas (telefone, por, motivo, quando, como) VALUES (?,?,?,?,?)', g.telefone, s.um(['Camila Rocha', 'Duda Moraes']), s.um(['Hora de voltar', 'Pediu avaliação', 'Conversa', 'Agradecimento']), agora - s.entre(3, 700) * HORA, s.um(['zap', 'zap', 'email']));
  for (const g of compraram.slice(2, 14)) banco.faz('INSERT OR IGNORE INTO notas (telefone, nota) VALUES (?,?)', g.telefone, s.um(['Prefere mensagem a ligação.', 'Compra sempre para presente. Oferecer embrulho.', 'Mora em prédio sem portaria, combinar horário.', 'Pediu para avisar quando chegar cor nova.']));
}

function montarEquipe(banco, cofre, conta, agora, feitos) {
  let t = agora; const cargos = criarCargos(banco); const q = criarEquipe(banco, cofre, { agora: () => t }); const pega = (nome) => { const c = banco.um('SELECT id, nome, cargo_id FROM contas WHERE nome = ?', nome); return { id: c.id, nome: c.nome, cargo: c.cargo_id ? cargos.um(c.cargo_id) : null }; };
  const D = pega(conta); q.agenda.ver(D, { de: diaDe(agora), ate: diaDe(agora) }); const [C, R, J, B, L] = TIME.map(([n]) => pega(n)); const k = (c) => banco.um('SELECT cracha FROM contas WHERE id = ?', c.id).cracha; const doCargo = banco.um("SELECT cracha FROM cargos WHERE nome = 'Separação'").cracha;
  const dia = (n) => diaDe(agora + n * DIA); const prox = (semana, de = 1) => { let n = de; while (new Date(`${dia(n)}T12:00Z`).getUTCDay() !== semana) n += 1; return n; }; const antes = (h) => { t = agora - h * HORA; }; const marca = (c, d) => q.agenda.marcar(c, { lugar: '', texto: '', pessoas: [], titulo: '', ...d }).id; const seg = prox(1); const sab = prox(6); const qua = prox(3, 2);
  const volta = (semana) => { let n = -1; while (new Date(`${dia(n)}T12:00Z`).getUTCDay() !== semana) n -= 1; return n; }; const segP = volta(1) - 21; const sabP = volta(6) - 21; antes(30 * 24);
  marca(D, { tipo: 'reuniao', titulo: 'Conversa da semana', dia: dia(segP), das: '09:00', as: '09:30', lugar: 'No balcão', pessoas: [C, R, J, B, L].map(k), vezes: 4 }); for (const i of [0, 1, 2, 3]) marca(D, { tipo: 'plantao', dia: dia(sabP + i * 7), das: '09:00', as: '14:00', pessoas: [k(i % 2 ? J : R)] }); marca(D, { tipo: 'folga', dia: dia(segP + 9), pessoas: [k(C)] }); marca(D, { tipo: 'outro', titulo: 'Contar o estoque', dia: dia(segP + 17), das: '08:00', as: '12:00', pessoas: [k(R), k(J), k(L)] }); marca(L, { tipo: 'treino', titulo: 'Foto de produto com celular', dia: dia(segP + 3), das: '15:00', as: '16:00', pessoas: [k(C), k(D)] }); marca(B, { tipo: 'outro', titulo: 'Fechar o mês com o contador', dia: dia(segP + 11), das: '14:00', as: '15:00', pessoas: [k(D)] });
  for (const v of banco.todos('SELECT evento_id, quem FROM equipe_convites')) banco.faz("UPDATE equipe_convites SET resposta = 'vou' WHERE evento_id = ? AND quem = ?", v.evento_id, v.quem);
  antes(50); marca(D, { tipo: 'reuniao', titulo: 'Abertura da semana', dia: dia(seg), das: '09:00', as: '09:30', lugar: 'No balcão', pessoas: [C, R, J, B, L].map(k), vezes: 4 }); marca(D, { tipo: 'plantao', dia: dia(sab), das: '09:00', as: '14:00', pessoas: [k(R)], vezes: 2 }); marca(D, { tipo: 'plantao', dia: dia(sab + 7), das: '09:00', as: '14:00', pessoas: [k(J)] }); marca(D, { tipo: 'folga', dia: dia(qua), pessoas: [k(J)] }); marca(D, { tipo: 'folga', titulo: 'Férias', dia: dia(seg + 7), ate: dia(seg + 13), pessoas: [k(B)] });
  marca(D, { tipo: 'outro', titulo: 'Conferir o caixa', dia: dia(0), das: '17:00', as: '17:30', pessoas: [k(B)] }); const treino = marca(L, { tipo: 'treino', titulo: 'Como embalar vidro', dia: dia(qua + 1), das: '15:00', as: '16:00', lugar: 'No estoque', texto: 'Vou mostrar com as peças que voltaram quebradas.', pessoas: [k(D), k(R), k(J)] }); const fotos = marca(L, { tipo: 'reuniao', titulo: 'Fotos da coleção nova', dia: dia(seg), das: '14:00', as: '15:30', lugar: 'Estúdio', pessoas: [k(D), k(C)] }); marca(R, { tipo: 'outro', titulo: 'Chegada do fornecedor', dia: dia(seg + 1), das: '10:00', as: '11:00', lugar: 'Porta dos fundos', pessoas: [k(J)] });
  q.agenda.responder(R, treino, 'vou'); q.agenda.responder(J, treino, 'talvez'); q.agenda.responder(C, fotos, 'vou'); for (const e of banco.todos("SELECT id FROM equipe_eventos WHERE titulo = 'Abertura da semana'")) for (const p of [C, R, J]) q.agenda.responder(p, e.id, 'vou');
  antes(30); const foto = q.mural.pregar(D, { titulo: 'Troca de produto quebrado: peça foto antes de aprovar', texto: 'Antes de aprovar a troca, peça a foto e confira se o lacre está inteiro.\n\nSe a caixa chegou amassada, avise a transportadora no mesmo dia. Depois disso eles não pagam.', fixado: true, ciencia: true }).id; antes(26); const fita = q.mural.pregar(D, { titulo: 'Fita nova na embalagem', texto: 'A partir de segunda usamos a fita reforçada nas caixas acima de 3 kg. Ela está na prateleira de cima.', ciencia: true, para: doCargo }).id; antes(5); q.mural.pregar(D, { titulo: 'Sábado a loja abre às 10h', texto: 'Quem está no plantão chega 9h30 para adiantar os pedidos parados.', ciencia: false, vale: dia(sab) }); for (const p of [C, R, J, B]) q.mural.ler(p, foto); q.mural.ler(R, fita);
  const fala = (h, c, sala, texto) => { antes(h); q.conversas.mandar(c, sala, { texto }); }; const parado = feitos.findLast((p) => p.etapa === 'novo' && p.pago && p.entrega.endereco) ?? feitos.at(-1); const sala = `c-${doCargo}`;
  fala(27, D, 'todos', 'Pessoal, este foi o melhor mês da loja. Obrigado de verdade 👏'); fala(26.8, C, 'todos', 'Merecido! Os clientes elogiaram muito a embalagem'); fala(26.7, L, 'todos', 'As fotos da coleção nova já estão prontas para eu subir'); fala(3.2, R, 'todos', `O pedido #${parado.id} está sem o número do apartamento. Alguém consegue falar com o cliente?`); fala(3, C, 'todos', 'Deixa comigo'); fala(2.6, C, 'todos', 'Falei agora, é o 142. Já corrigi no pedido');
  fala(4, R, sala, 'Acabou o plástico bolha grande'); fala(3.9, J, sala, 'Tem mais dois rolos no armário do fundo'); fala(22, D, `p-${k(C)}`, 'Camila, consegue responder as avaliações de nota baixa hoje?'); fala(21.5, C, `p-${k(D)}`, 'Consigo sim, já respondi 12'); fala(1.2, C, `p-${k(D)}`, 'Uma cliente pediu 10 unidades para revenda. Posso dar 8% de desconto?'); fala(20, B, `p-${k(D)}`, 'As notas paradas precisam do NCM do produto');
}

const DONO = 'Duda Moraes'; const TIME = [['Camila Rocha', 'Atendimento'], ['Rafael Nunes', 'Separação'], ['Juliana Prado', 'Separação'], ['Bruno Teixeira', 'Financeiro'], ['Lívia Martins', 'Catálogo']];

/** Enche um banco vazio e devolve a loja pronta. */
export async function encherLoja(banco, { agora = Date.now(), semente = 77 } = {}) {
  const s = sorte(semente); const cofre = criarCofre(banco.pasta); await contas(banco).criar({ nome: DONO, email: 'dono@girassol.exemplo', senha: crypto.randomBytes(24).toString('hex') }); const cargos = criarCargos(banco); const doCargo = (n) => cargos.listar().cargos.find((c) => c.nome === n).id;
  for (const [nome, cargo] of TIME) await cargos.chamar({ nome, email: `${normal(nome.split(' ')[0])}@girassol.exemplo`, cargo: doCargo(cargo), senha: crypto.randomBytes(24).toString('hex') });
  banco.faz('UPDATE contas SET criada_em = ?', Math.round(agora - DIAS * DIA)); 
  banco.junto(() => { // uma gravação só: em vez de meio minuto, um segundo
    const loja = montarLoja(banco); const itens = montarProdutos(banco, s, agora); const gente = montarGente(s); const clube = montarClube(banco, loja, s, agora, gente);
    const campanha = (nome, frase, de, ate, desconto, x = {}) => { const comeca = Date.parse(diaDe(agora + de * DIA)) + 3 * HORA; const c = { nome, frase, comeca, acaba: Date.parse(diaDe(agora + ate * DIA)) + 3 * HORA, desconto, itens: [], ...x }; const id = Number(banco.faz('INSERT INTO campanhas (nome, frase, comeca, acaba, desconto, itens, frete, frete_minimo, criada_em) VALUES (?,?,?,?,?,?,?,?,?)', nome, frase, c.comeca, c.acaba, desconto, '[]', c.frete ? 1 : 0, c.freteMinimo ?? 0, Math.min(agora, comeca) - 9 * DIA).lastInsertRowid); return { ...c, id }; };
    const campanhas = [campanha('Semana do cliente', 'Quinze por cento em tudo, só esta semana', -64, -57, 15), campanha('Aniversário da loja', 'Um ano de Girassol, presente para você', -27, -22, 20)]; campanha('Volta às aulas', 'Tudo para começar bem o ano', 12, 24, 10, { frete: true, freteMinimo: 20000 });
    for (const [codigo, tipo, valor, minimo, quem, limite] of [['VOLTEI10', 'percentual', 10, 0, 'todos', null], ['PRIMEIRA', 'percentual', 8, 0, 'primeira', null], ['FRETEZERO', 'frete', 0, 15000, 'todos', null], ['PRESENTE30', 'valor', 3000, 25000, 'todos', 50]]) banco.faz('INSERT INTO cupons (codigo, tipo, valor, minimo, limite, quem, uma, criado_em) VALUES (?,?,?,?,?,?,0,?)', codigo, tipo, valor, minimo, limite, quem, Math.round(agora - 118 * DIA));
    const id = (n) => banco.um('SELECT id FROM produtos WHERE nome = ?', n).id; for (const [nome, l, valor] of [['Passeio completo', ['Guia Retrátil', 'Peitoral Azul', 'Coleira Osso'], 15], ['Ritual da noite', ['Óleo de Lavanda', 'Gel Hidratante'], 10], ['Quarto de criança', ['Urso de Pelúcia', 'Carrinho de Corda'], 12]]) salvarJunto(banco, null, { nome, produtos: l.map(id), tipo: 'percentual', valor });
    const feitos = montarPedidos(banco, loja, s, agora, { itens, gente, time: { separa: ['Rafael Nunes', 'Juliana Prado'] }, campanhas, clube }); const usadas = montarTrocas(banco, s, agora, feitos, itens); montarNotas(banco, s, agora, feitos); montarAvaliacoes(banco, s, agora, feitos, usadas); montarResto(banco, s, agora, feitos, gente, itens);
    const pacotes = feitos.filter((p) => p.etapa === 'enviado' && p.entrega.servico); for (const [p, txt] of [[pacotes[1], 'Ninguém em casa nas duas tentativas'], [pacotes[4], 'Endereço não localizado']]) if (p) { banco.faz("UPDATE envios SET fase = 'problema', erro = ? WHERE pedido_id = ?", txt, p.id); banco.faz("INSERT INTO pedido_passos (pedido_id, passo, quando) VALUES (?, 'problema', ?)", p.id, Math.round(agora - 7 * HORA)); }
    for (const [i, [nome, foto, l]] of [['Para dar de presente', 'cena-relogios-1', ['Urso de Pelúcia', 'Relógio Rubi', 'Óleo de Lavanda', 'Câmera de Fole', 'Bolsa Ubud']], ['Casa nova', 'cena-moveis-10', ['Sofá Curva', 'Poltrona Lina', 'Poltrona Hortelã', 'Caixa de Som']], ['Para o melhor amigo', 'cena-pet-10', ['Guia Retrátil', 'Peitoral Azul', 'Coleira Osso']], ['Sair andando', 'cena-calcados-11', ['Tênis Nuvem', 'Tênis Folha', 'Tênis Brisa', 'Conjunto Jeans']]].entries()) { const c = Number(banco.faz('INSERT INTO colecoes (nome, slug, foto, ordem, criado_em) VALUES (?,?,?,?,?)', nome, normal(nome).replaceAll(' ', '-'), `exemplos/${foto}.webp`, i, Math.round(agora - 90 * DIA)).lastInsertRowid); l.forEach((n, k) => banco.faz('INSERT INTO colecao_produtos (colecao_id, produto_id, ordem) VALUES (?,?,?)', c, id(n), k)); }
    montarEquipe(banco, cofre, DONO, agora, feitos); banco.faz('DELETE FROM sessoes'); banco.guardar('loja-de-teste', { quando: agora });
  });
}

/** Abre a loja de teste de uma pasta. `banco.teste`: aqui o pagamento, o frete e a nota de demonstração valem para quem entra, e a venda conta. */
export function abrirTeste(pasta) { const b = abrirBanco(pasta); b.teste = true; return b; }
