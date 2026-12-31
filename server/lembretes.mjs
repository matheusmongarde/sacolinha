import crypto from 'node:crypto';
import { campanhaDe, precoDe } from './campanhas.mjs';
import { cupomVale } from './cupons.mjs';
import { Aviso } from './erro.mjs';
import { emailLimpo } from './pedidos.mjs';

const HORA = 36e5; const DIA = 864e5;
/** Quem quase comprou: a sacola que ficou para trás e o produto que acabou antes de a pessoa levar. */
export function criarLembretes(banco, avisos, { agora = Date.now } = {}) {
  const calado = (email) => Boolean(banco.um('SELECT 1 FROM silencio WHERE email = ?', email));
  /** Os itens como estão hoje: preço, foto e estoque de agora. */
  const itensDe = (l) => { const campanha = campanhaDe(banco, agora()); return l.flatMap((i) => {
    const v = banco.um('SELECT v.id, v.valores, v.estoque, v.preco, p.preco AS preco_produto, p.id AS produto, p.id AS produto_id, p.nome, p.slug, p.clube_ate FROM variantes v JOIN produtos p ON p.id = v.produto_id WHERE v.id = ? AND p.ativo = 1', i.variante); if (!v) return []; const valores = JSON.parse(v.valores); const fotos = banco.todos('SELECT arquivo, fundo, valor FROM fotos WHERE produto_id = ? ORDER BY ordem', v.produto); const f = fotos.find((x) => x.valor && valores.includes(x.valor)) ?? fotos[0];
    return [{ variante: v.id, produto: v.produto, nome: v.nome, slug: v.slug, opcao: valores.join(', '), foto: f?.arquivo ?? null, fundo: f?.fundo ?? null, preco: precoDe(v, { campanha }).preco, quantidade: v.estoque === null ? i.quantidade : Math.min(i.quantidade, v.estoque), acabou: v.estoque === 0, fechado: v.clube_ate > agora() }];
  }); };
  const ler = (s) => itensDe(JSON.parse(s.itens)); const somar = (l) => l.reduce((t, i) => t + i.preco * i.quantidade, 0);

  /** Guarda a sacola de quem já disse o e-mail. `dela`: a pessoa entrou na conta; sem isso, ninguém troca a sacola de quem entrou. */
  function guardar(bruto, itens, dela = false) {
    const email = emailLimpo(bruto); if (!banco.loja()?.lembrar.liga || calado(email)) return; if (!Array.isArray(itens) || itens.length > 60) throw new Aviso('São itens demais.');
    const l = itens.filter((i) => Number.isInteger(i?.variante) && Number.isInteger(i?.quantidade) && i.quantidade > 0 && i.quantidade < 1000).map((i) => ({ variante: i.variante, quantidade: i.quantidade })).filter((i) => banco.um('SELECT 1 FROM variantes WHERE id = ?', i.variante));
    banco.junto(() => {
      const s = banco.um("SELECT * FROM sacolas WHERE email = ? AND estado = 'aberta'", email); if (s?.dela && !dela) return;
      if (!l.length) { if (s) banco.faz("UPDATE sacolas SET estado = 'vazia' WHERE id = ?", s.id); return; }
      const j = JSON.stringify(l); if (!s) banco.faz('INSERT INTO sacolas (codigo, email, itens, dela, criada, mexida) VALUES (?,?,?,?,?,?)', crypto.randomBytes(15).toString('base64url'), email, j, dela ? 1 : 0, agora(), agora()); else if (s.itens !== j) banco.faz('UPDATE sacolas SET itens = ?, dela = ?, mexida = ? WHERE id = ?', j, dela ? 1 : 0, agora(), s.id);
    });
  }
  const daSacola = (codigo) => banco.um('SELECT * FROM sacolas WHERE codigo = ?', String(codigo));

  async function lembrarSacolas() {
    const l = banco.loja(); if (!l?.lembrar.liga || !avisos.pronto()) return; const t = agora(); const primeira = l.avisos.cliente.sacola.liga; const segunda = l.lembrar.segundo && l.avisos.cliente.sacola2.liga;
    for (const s of banco.todos("SELECT * FROM sacolas WHERE estado = 'aberta' AND mexida > ? AND ((lembrada IS NULL AND mexida < ?) OR (lembrada2 IS NULL AND lembrada < ?)) ORDER BY id LIMIT 50", t - 6 * DIA, t - l.lembrar.horas * HORA, t - DIA)) {
      const vez = s.lembrada ? 2 : 1; const marca = () => banco.faz(`UPDATE sacolas SET lembrada${vez === 2 ? '2' : ''} = ? WHERE id = ?`, t, s.id);
      if (vez === 1 ? !primeira || s.mexida < t - 3 * DIA : !segunda) continue; if (calado(s.email) || !ler(s).some((i) => !i.acabou && !i.fechado)) continue;
      // Voltou, mexeu na sacola e saiu de novo na mesma semana: não insiste.
      if (vez === 1 && banco.um('SELECT 1 FROM sacolas WHERE email = ? AND id <> ? AND lembrada > ?', s.email, s.id, t - 5 * DIA)) continue;
      banco.junto(() => { marca(); avisos.daLoja(vez === 2 ? 'sacola2' : 'sacola', { sacola: s.id }, `${s.id}`); });
    }
  }
  /** Chegou de novo: avisa quem pediu primeiro, e só o tanto de gente que o estoque aguenta por dia. */
  function avisarVolta() {
    const l = banco.loja(); if (!l?.avisos.cliente.voltou.liga || !avisos.pronto()) return; const t = agora();
    for (const v of banco.todos('SELECT DISTINCT v.id, v.estoque FROM esperas e JOIN variantes v ON v.id = e.variante_id JOIN produtos p ON p.id = v.produto_id WHERE e.avisada IS NULL AND p.ativo = 1 AND (v.estoque IS NULL OR v.estoque > 0) AND (p.clube_ate IS NULL OR p.clube_ate < ?)', t)) {
      const ja = banco.um('SELECT COUNT(*) AS n FROM esperas WHERE variante_id = ? AND avisada > ?', v.id, t - DIA).n; const cabe = v.estoque === null ? 200 : Math.max(0, v.estoque * 5 - ja);
      for (const e of banco.todos('SELECT * FROM esperas WHERE variante_id = ? AND avisada IS NULL AND (dela = 1 OR email NOT IN (SELECT email FROM silencio)) ORDER BY criada, id LIMIT ?', v.id, Math.min(cabe, 200))) banco.junto(() => { banco.faz('UPDATE esperas SET avisada = ? WHERE id = ?', t, e.id); avisos.daLoja('voltou', { espera: e.id }, `${e.id}-${t}`); });
    }
  }
  avisos.ensinarDaLoja((tipo, d) => {
    const loja = banco.loja();
    if (d.espera) { const e = banco.um('SELECT * FROM esperas WHERE id = ?', d.espera); const [i] = e ? itensDe([{ variante: e.variante_id, quantidade: 1 }]) : []; if (!i || i.acabou || (calado(e.email) && !e.dela)) return null; let k = e.codigo; if (!k) { k = crypto.randomBytes(15).toString('base64url'); banco.faz('UPDATE esperas SET codigo = ? WHERE id = ?', k, e.id); } return { para: e.email, itens: [i], parar: `/parar/${k}`, caminho: `/p/${i.slug}?opcao=${i.variante}` }; }
    const s = banco.um('SELECT * FROM sacolas WHERE id = ?', d.sacola); if (!s || s.estado !== 'aberta' || calado(s.email)) return null; const itens = ler(s).filter((i) => !i.acabou && !i.fechado); if (!itens.length) return null;
    const cod = d.cupom || (tipo === 'sacola2' && loja.lembrar.cupom); const c = cod ? cupomVale(banco, cod, somar(itens)) : null; return { para: s.email, itens, cupom: c, caminho: `/sacola/${s.codigo}${d.cupom && c ? `?cupom=${c.codigo}` : ''}`, parar: `/parar/${s.codigo}` };
  });
  let rodando = false;
  /** Dá para escrever para esta agora? Não insiste com quem ouviu da loja há menos de 3 dias. */
  const pode = (s, itens, tel) => { const t = agora() - 3 * DIA; return s.estado === 'aberta' && !calado(s.email) && !(s.lembrada > t) && !(s.lembrada2 > t) && itens.some((i) => !i.acabou && !i.fechado) && !(tel && banco.um('SELECT 1 FROM conversas WHERE telefone = ? AND quando > ?', tel, t)); };
  return {
    /** O dono escreve para todas as sacolas paradas de uma vez, com ou sem cupom. O lembrete sozinho não repete depois. */
    oferecer(codigo, por) {
      if (!avisos.pronto()) throw new Aviso('A loja ainda não conectou o e-mail dela.', 409); const c = codigo ? cupomVale(banco, codigo, 1e9) : null; if (codigo && !c) throw new Aviso('Esse cupom não vale mais. Escolha outro.', 409);
      return banco.junto(() => { const l = this.painel().lista.filter((s) => s.pode); if (!l.length) throw new Aviso('Todas já ouviram da loja há menos de 3 dias, ou não querem lembrete.', 409); const t = agora();
        l.forEach((s, i) => { banco.faz('UPDATE sacolas SET lembrada = COALESCE(lembrada, ?), lembrada2 = ? WHERE id = ?', t, t, s.id); if (s.telefone) banco.faz("INSERT INTO conversas (telefone, por, motivo, quando, como) VALUES (?,?,'Sacola esquecida',?,'email')", s.telefone, por, t); avisos.daLoja(c ? 'sacola2' : 'sacola', { sacola: s.id, ...(c ? { cupom: c.codigo } : {}) }, `oferta-${s.id}-${t}`, i * 3000); }); return { foram: l.length }; });
    },
    guardar,
    /** O link do e-mail abre a sacola em qualquer aparelho. Quem tem o link vê os produtos, nunca o e-mail. */
    abrir(codigo) { const s = daSacola(codigo); if (!s) throw new Aviso('Essa sacola não existe mais.', 404); if (!s.voltou) banco.faz('UPDATE sacolas SET voltou = ? WHERE id = ?', agora(), s.id); const l = ler(s).filter((i) => !i.acabou); const c = s.lembrada2 && banco.loja().lembrar.cupom; return { itens: l.map(({ variante, quantidade }) => ({ variante, quantidade })), cupom: c && cupomVale(banco, c, somar(l)) ? c : null }; },
    parar(codigo) { const s = daSacola(codigo) ?? banco.um('SELECT email FROM esperas WHERE codigo = ?', String(codigo)) ?? banco.um("SELECT email FROM pedidos WHERE codigo = ? AND email <> '' AND pago_em IS NOT NULL", String(codigo)); if (!s) throw new Aviso('Esse link não vale mais.', 404); banco.junto(() => { banco.faz('INSERT INTO silencio (email, quando) VALUES (?,?) ON CONFLICT DO NOTHING', s.email, agora()); banco.faz("UPDATE sacolas SET estado = 'vazia' WHERE email = ? AND estado = 'aberta'", s.email); banco.faz('DELETE FROM esperas WHERE email = ? AND avisada IS NULL', s.email); }); },
    /** `dela`: comprou dentro da conta. Sem entrar, ninguém fecha a sacola de quem entrou. */
    comprou(email, pedido, dela = false) { banco.faz("UPDATE sacolas SET estado = 'comprou', pedido_id = ? WHERE email = ? AND estado = 'aberta' AND (dela = 0 OR ?)", pedido, email, dela ? 1 : 0); },
    /** `dela`: a pessoa entrou na conta. Quem pediu para a loja parar só volta a receber se for ela mesma pedindo. */
    esperar(bruto, variante, dela = false) {
      const email = emailLimpo(bruto); if (!dela && calado(email)) throw new Aviso('Este e-mail pediu para não receber avisos. Entre na sua conta para pedir este.', 409); const v = Number.isInteger(variante) ? banco.um('SELECT v.estoque FROM variantes v JOIN produtos p ON p.id = v.produto_id WHERE v.id = ? AND p.ativo = 1', variante) : null; if (!v) throw new Aviso('Esse produto saiu da loja.', 404); if (v.estoque !== 0) throw new Aviso('Esse já voltou. Atualize a página para comprar.', 409);
      if (banco.um('SELECT COUNT(*) AS n FROM esperas WHERE email = ? AND avisada IS NULL', email).n >= 50) throw new Aviso('Você já pediu aviso de muitos produtos.', 409); banco.faz('INSERT INTO esperas (email, variante_id, criada, dela, codigo) VALUES (?,?,?,?,?) ON CONFLICT (email, variante_id) DO UPDATE SET avisada = NULL, criada = excluded.criada, dela = MAX(dela, excluded.dela)', email, variante, agora(), dela ? 1 : 0, crypto.randomBytes(15).toString('base64url'));
    },
    async vigiar() { if (rodando) return; rodando = true; try { await lembrarSacolas(); avisarVolta(); } finally { rodando = false; } },
    /** Para o painel: as sacolas dos últimos 30 dias, quem espera cada opção e quanto os lembretes trouxeram de volta. */
    painel() {
      const t = agora(); const corte = t - 30 * DIA;
      const l = banco.todos("SELECT s.*, p.pago_em, p.etapa, p.total, p.teste, (SELECT nome FROM pedidos x WHERE x.email = s.email ORDER BY pago_em IS NULL, id DESC LIMIT 1) AS nome, (SELECT telefone FROM pedidos x WHERE x.email = s.email ORDER BY pago_em IS NULL, id DESC LIMIT 1) AS telefone, c.nome AS nome_conta, c.telefone AS telefone_conta FROM sacolas s LEFT JOIN pedidos p ON p.id = s.pedido_id LEFT JOIN compradores c ON c.email = s.email WHERE s.estado IN ('aberta', 'comprou') AND s.mexida > ? AND s.email <> '' ORDER BY s.mexida DESC LIMIT 300", corte);
      const voltaram = l.filter((s) => s.estado === 'comprou' && s.lembrada && s.pago_em && s.etapa !== 'cancelado' && !s.teste);
      return { recuperado: voltaram.reduce((x, s) => x + s.total, 0), voltaram: voltaram.length, lembradas: l.filter((s) => s.lembrada).length, abriram: l.filter((s) => s.lembrada && (s.voltou || s.estado === 'comprou')).length,
        lista: l.filter((s) => s.estado === 'aberta' || s.lembrada).map((s) => { const itens = ler(s); const tel = s.telefone_conta || s.telefone || ''; return { pode: pode(s, itens, tel), id: s.id, codigo: s.codigo, email: s.email, nome: s.nome_conta || s.nome || '', telefone: s.telefone_conta || s.telefone || '', mexida: s.mexida, lembrada: s.lembrada, lembrada2: s.lembrada2, abriu: s.voltou, pedido: s.estado === 'comprou' ? s.pedido_id : null, pago: Boolean(s.pago_em), calado: calado(s.email), valor: s.estado === 'comprou' ? s.total : somar(itens), itens }; }),
        esperas: Object.fromEntries(banco.todos('SELECT variante_id AS v, COUNT(*) AS n FROM esperas WHERE avisada IS NULL GROUP BY variante_id').map((x) => [x.v, x.n])) };
    },
  };
}
