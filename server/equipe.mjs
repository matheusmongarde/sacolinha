import crypto from 'node:crypto';
import { tem } from '../compartilhado/cargos.mjs';
import { diaDaqui } from '../compartilhado/prazo.mjs';
import { Aviso, texto } from './erro.mjs';

/** Folga e plantão mexem na escala de alguém: só quem cuida da equipe lança. */
export const TIPOS = { reuniao: 'Reunião', treino: 'Treinamento', plantao: 'Plantão', folga: 'Folga', outro: 'Outro' }; const ESCALA = new Set(['folga', 'plantao']);
const RESPOSTAS = ['vou', 'talvez', 'nao']; const DESFAZ = 15 * 6e4; const POR_VEZ = 80; const MAX = 4000;
const maisDias = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const dia = (v, nome) => { if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v)) || new Date(v).toISOString().slice(0, 10) !== v) throw new Aviso(`${nome}: essa data não existe.`); return v; };
const hora = (v, nome) => { if (typeof v !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw new Aviso(`${nome}: essa hora não existe.`); return v; };
const numero = (v) => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : 0; };

/** Calendário, mural e conversas de quem trabalha na loja. */
export function criarEquipe(banco, cofre, { agora = Date.now } = {}) {
  // O número da conta volta a ser usado quando alguém sai. O crachá não: quem entra depois nunca herda conversa, aviso ou folga de outra pessoa.
  const cracha = (tabela, id) => { const c = banco.um(`SELECT cracha FROM ${tabela} WHERE id = ?`, id); if (!c) return null; if (c.cracha) return c.cracha; const novo = crypto.randomBytes(9).toString('hex'); banco.faz(`UPDATE ${tabela} SET cracha = ? WHERE id = ?`, novo, id); return novo; };
  const cuida = (conta) => tem(conta.cargo, 'equipe'); const eu = (conta) => (conta.olhando ? '-' : cracha('contas', conta.id)); // quem só olha com os olhos de um cargo não é ninguém da equipe
  const cargos = () => banco.todos('SELECT id, nome, cor FROM cargos ORDER BY id').map((c) => ({ ...c, k: cracha('cargos', c.id) }));
  const gente = () => { const c = new Map(cargos().map((x) => [x.id, x])); return banco.todos('SELECT id, nome, cargo_id FROM contas WHERE ativa = 1 ORDER BY cargo_id IS NOT NULL, nome').map((p) => { const g = c.get(p.cargo_id); return { k: cracha('contas', p.id), nome: p.nome, cargo: g?.nome ?? 'Dono da loja', cor: g?.cor ?? null, doCargo: g?.k ?? null }; }); };
  const cartao = ({ k, nome, cargo, cor }) => ({ k, nome, cargo, cor });

  // ---- calendário
  const convites = (id) => banco.todos('SELECT quem, resposta FROM equipe_convites WHERE evento_id = ? ORDER BY rowid', id);
  const evento = (conta, e, time) => { const m = eu(conta); const l = convites(e.id); return { id: e.id, tipo: e.tipo, titulo: e.titulo, texto: e.texto, lugar: e.lugar, inicio: e.inicio, fim: e.fim, inteiro: Boolean(e.inteiro), por: e.por, serie: Boolean(e.serie), cancelado: e.cancelado_em ? { motivo: e.motivo } : null, minha: l.find((x) => x.quem === m)?.resposta ?? null, pessoas: l.flatMap((x) => { const p = time.find((y) => y.k === x.quem); return p ? [{ ...cartao(p), resposta: x.resposta }] : []; }), mexe: !e.cancelado_em && (cuida(conta) || (e.de === m && !ESCALA.has(e.tipo))) }; };
  const acha = (id) => { const e = banco.um('SELECT * FROM equipe_eventos WHERE id = ?', numero(id)); if (!e) throw new Aviso('Esse compromisso não existe mais.', 404); return e; };
  const batem = (inicio, fim, quem, fora = 0) => { const time = gente(); return quem.flatMap((k) => banco.todos("SELECT e.titulo, e.tipo, e.inicio, e.fim, e.inteiro FROM equipe_eventos e JOIN equipe_convites c ON c.evento_id = e.id WHERE c.quem = ? AND c.resposta <> 'nao' AND e.cancelado_em IS NULL AND e.id <> ? AND e.inicio < ? AND e.fim > ? ORDER BY e.inicio LIMIT 3", k, fora, fim, inicio).map((e) => ({ ...e, inteiro: Boolean(e.inteiro), nome: time.find((p) => p.k === k)?.nome ?? '' }))); };
  function lido(conta, d) {
    const tipo = Object.hasOwn(TIPOS, d.tipo ?? '') ? d.tipo : null; if (!tipo) throw new Aviso('Escolha o que é.'); const escala = ESCALA.has(tipo); if (escala && !cuida(conta)) throw new Aviso('Folga e plantão só quem cuida da equipe lança.', 403);
    const inteiro = tipo === 'folga' || d.inteiro === true; const de = dia(d.dia, 'Dia'); const ate = inteiro && d.ate ? dia(d.ate, 'Até') : de;
    if (ate < de) throw new Aviso('O último dia vem antes do primeiro.'); if (Date.parse(ate) - Date.parse(de) > 60 * 864e5) throw new Aviso('Cada compromisso vai até 60 dias.');
    const inicio = `${de}T${inteiro ? '00:00' : hora(d.das, 'Das')}`; const fim = `${ate}T${inteiro ? '23:59' : hora(d.as, 'Às')}`; if (fim <= inicio) throw new Aviso('O fim precisa ser depois do começo.');
    const time = new Set(gente().map((p) => p.k)); const pedidas = [...new Set(Array.isArray(d.pessoas) ? d.pessoas : [])]; if (pedidas.length > 200 || pedidas.some((k) => !time.has(k))) throw new Aviso('Tem alguém na lista que não está mais na equipe.');
    if (escala && !pedidas.length) throw new Aviso(`Diga de quem é ${tipo === 'folga' ? 'a folga' : 'o plantão'}.`);
    return { tipo, escala, titulo: texto(d.titulo, 80, 'Nome') || TIPOS[tipo], texto: texto(d.texto, 1000, 'Detalhes'), lugar: texto(d.lugar, 120, 'Onde'), inicio, fim, inteiro, pessoas: escala ? pedidas : [...new Set([eu(conta), ...pedidas])] };
  }
  const chama = (id, x, m) => { for (const k of x.pessoas) banco.faz('INSERT INTO equipe_convites (evento_id, quem, resposta) VALUES (?,?,?)', id, k, x.escala || k === m ? 'vou' : 'espera'); };
  const anda = (t, n) => maisDias(t.slice(0, 10), n) + t.slice(10);
  const dono = (conta, e) => { if (!cuida(conta) && (e.de !== eu(conta) || ESCALA.has(e.tipo))) throw new Aviso('Só quem marcou ou quem cuida da equipe muda isso.', 403); if (e.cancelado_em) throw new Aviso('Esse compromisso já foi cancelado.', 409); };
  const agenda = {
    ver(conta, d) {
      const de = dia(d.de, 'De'); const ate = dia(d.ate, 'Até'); if (ate < de || Date.parse(ate) - Date.parse(de) > 62 * 864e5) throw new Aviso('Peça até dois meses por vez.'); const time = gente();
      const m = eu(conta); const aqui = new Date(agora() - 3 * 36e5).toISOString().slice(0, 16); const series = new Set();
      // O que espera resposta e o que vem a seguir valem para qualquer mês aberto na tela. De uma série, só o mais perto.
      const adiante = banco.todos('SELECT * FROM equipe_eventos WHERE cancelado_em IS NULL AND fim >= ? ORDER BY inicio LIMIT 300', aqui).filter((e) => { if (!e.serie) return true; if (series.has(e.serie)) return false; series.add(e.serie); return true; }).map((e) => evento(conta, e, time));
      return { eu: m, cuida: cuida(conta), pessoas: time.map(cartao), convites: banco.todos("SELECT e.* FROM equipe_eventos e JOIN equipe_convites c ON c.evento_id = e.id WHERE c.quem = ? AND c.resposta = 'espera' AND e.cancelado_em IS NULL AND e.fim >= ? ORDER BY e.inicio LIMIT 20", m, aqui).map((e) => evento(conta, e, time)), adiante: adiante.slice(0, 8), eventos: banco.todos('SELECT * FROM equipe_eventos WHERE inicio <= ? AND fim >= ? ORDER BY inteiro DESC, inicio LIMIT 2000', `${ate}T23:59`, `${de}T00:00`).map((e) => evento(conta, e, time)) };
    },
    conflitos(conta, d) { const x = lido(conta, d); return batem(x.inicio, x.fim, x.pessoas, numero(d.id)); },
    marcar(conta, d) {
      const x = lido(conta, d); const vezes = d.vezes === undefined ? 1 : d.vezes; if (!Number.isInteger(vezes) || vezes < 1 || vezes > 52) throw new Aviso('Repita de 1 a 52 semanas.'); const serie = vezes > 1 ? crypto.randomBytes(6).toString('hex') : ''; const m = eu(conta);
      return banco.junto(() => { let um = 0; for (let i = 0; i < vezes; i += 1) { const id = Number(banco.faz('INSERT INTO equipe_eventos (tipo, titulo, texto, lugar, inicio, fim, inteiro, de, por, serie, criado_em, mexido_em, mexeu) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', x.tipo, x.titulo, x.texto, x.lugar, anda(x.inicio, i * 7), anda(x.fim, i * 7), x.inteiro ? 1 : 0, m, conta.nome, serie, agora(), agora(), m).lastInsertRowid); chama(id, x, m); um ||= id; } return { id: um }; });
    },
    /** Mudou o horário: quem já tinha dito que vai responde de novo. */
    mudar(conta, id, d) {
      const e = acha(id); dono(conta, e); const x = lido(conta, d); const m = eu(conta); const outra = x.inicio !== e.inicio || x.fim !== e.fim; const antes = new Map(convites(e.id).map((c) => [c.quem, c.resposta])); if (!x.escala && !x.pessoas.includes(e.de) && gente().some((p) => p.k === e.de)) x.pessoas.push(e.de); if (!x.escala && e.de !== m && !antes.has(m)) x.pessoas = x.pessoas.filter((k) => k !== m);
      banco.junto(() => { banco.faz('UPDATE equipe_eventos SET tipo = ?, titulo = ?, texto = ?, lugar = ?, inicio = ?, fim = ?, inteiro = ?, mexido_em = ?, mexeu = ? WHERE id = ?', x.tipo, x.titulo, x.texto, x.lugar, x.inicio, x.fim, x.inteiro ? 1 : 0, agora(), m, e.id); banco.faz('DELETE FROM equipe_convites WHERE evento_id = ?', e.id); chama(e.id, x, m); if (!outra && !x.escala) for (const [k, r] of antes) banco.faz('UPDATE equipe_convites SET resposta = ? WHERE evento_id = ? AND quem = ?', r, e.id, k); });
    },
    responder(conta, id, resposta) {
      if (!RESPOSTAS.includes(resposta)) throw new Aviso('Responda vou, talvez ou não vou.'); const e = acha(id); if (e.cancelado_em) throw new Aviso('Esse compromisso foi cancelado.', 409); if (ESCALA.has(e.tipo)) throw new Aviso('Folga e plantão não pedem resposta. Fale com quem cuida da equipe.', 409);
      if (!banco.faz('UPDATE equipe_convites SET resposta = ? WHERE evento_id = ? AND quem = ?', resposta, e.id, eu(conta)).changes) throw new Aviso('Você não foi chamado para este.', 403);
    },
    cancelar(conta, id, d) { const e = acha(id); dono(conta, e); const motivo = texto(d.motivo, 200, 'Motivo'); if (d.todos === true && e.serie) banco.faz('UPDATE equipe_eventos SET cancelado_em = ?, motivo = ?, mexido_em = ?, mexeu = ? WHERE serie = ? AND inicio >= ? AND cancelado_em IS NULL', agora(), motivo, agora(), eu(conta), e.serie, e.inicio); else banco.faz('UPDATE equipe_eventos SET cancelado_em = ?, motivo = ?, mexido_em = ?, mexeu = ? WHERE id = ?', agora(), motivo, agora(), eu(conta), e.id); },
  };

  // ---- mural
  const meuCargo = (conta) => (conta.cargo ? cracha('cargos', conta.cargo.id) : null);
  const noMural = (conta) => { const m = meuCargo(conta); const k = eu(conta); return banco.todos('SELECT * FROM equipe_mural WHERE tirado_em IS NULL AND (vale_ate IS NULL OR vale_ate >= ?) ORDER BY fixado DESC, criado_em DESC, id DESC LIMIT 200', diaDaqui(agora())).filter((p) => !p.para || cuida(conta) || p.para === m || p.de === k); };
  const falta = (conta, p) => { const k = eu(conta); if (p.de === k || (p.para && p.para !== meuCargo(conta))) return false; const l = banco.um('SELECT ciente FROM equipe_mural_lidos WHERE aviso_id = ? AND quem = ?', p.id, k); return p.ciencia ? !l?.ciente : !l; };
  const doMural = (conta, id) => { const p = noMural(conta).find((x) => x.id === numero(id)); if (!p) throw new Aviso('Esse aviso não está mais no mural.', 404); return p; };
  const mural = {
    ver(conta) {
      const time = gente(); const nomes = new Map(cargos().map((c) => [c.k, c])); const k = eu(conta);
      return { cuida: cuida(conta), cargos: cuida(conta) ? [...nomes.values()].map(({ k: c, nome, cor }) => ({ k: c, nome, cor })) : [], avisos: noMural(conta).map((p) => { const meu = p.de === k || cuida(conta); const l = meu ? new Map(banco.todos('SELECT quem, ciente FROM equipe_mural_lidos WHERE aviso_id = ?', p.id).map((x) => [x.quem, x.ciente])) : null;
        return { id: p.id, titulo: p.titulo, texto: p.texto, fixado: Boolean(p.fixado), ciencia: Boolean(p.ciencia), por: p.por, cor: time.find((x) => x.k === p.de)?.cor ?? null, quando: p.criado_em, vale: p.vale_ate, para: p.para ? nomes.get(p.para)?.nome ?? 'Um cargo que saiu' : null, falta: falta(conta, p), mexe: meu, leu: l && time.filter((x) => x.k !== p.de && (!p.para || x.doCargo === p.para)).map((x) => ({ ...cartao(x), leu: p.ciencia ? Boolean(l.get(x.k)) : l.has(x.k) })) }; }) };
    },
    pregar(conta, d) {
      if (!cuida(conta)) throw new Aviso('No mural só escreve quem cuida da equipe.', 403); const titulo = texto(d.titulo, 100, 'Título', true); const corpo = texto(d.texto, MAX, 'Aviso'); const vale = d.vale ? dia(d.vale, 'Vale até') : null; if (vale && vale < diaDaqui(agora())) throw new Aviso('Esse dia já passou.'); if (d.para && !cargos().some((c) => c.k === d.para)) throw new Aviso('Esse cargo não existe mais.');
      return { id: Number(banco.faz('INSERT INTO equipe_mural (titulo, texto, fixado, ciencia, para, de, por, criado_em, vale_ate) VALUES (?,?,?,?,?,?,?,?,?)', titulo, corpo, d.fixado === true ? 1 : 0, d.ciencia === true ? 1 : 0, d.para || '', eu(conta), conta.nome, agora(), vale).lastInsertRowid) };
    },
    ler(conta, id) { const p = doMural(conta, id); banco.faz('INSERT INTO equipe_mural_lidos (aviso_id, quem, quando, ciente) VALUES (?,?,?,?) ON CONFLICT (aviso_id, quem) DO UPDATE SET ciente = MAX(ciente, excluded.ciente)', p.id, eu(conta), agora(), p.ciencia ? 1 : 0); },
    fixar(conta, id, sim) { const p = doMural(conta, id); if (!cuida(conta)) throw new Aviso('Só quem cuida da equipe fixa.', 403); banco.faz('UPDATE equipe_mural SET fixado = ? WHERE id = ?', sim ? 1 : 0, p.id); },
    tirar(conta, id) { const p = doMural(conta, id); if (p.de !== eu(conta) && !cuida(conta)) throw new Aviso('Só quem escreveu ou quem cuida da equipe tira.', 403); banco.faz('UPDATE equipe_mural SET tirado_em = ? WHERE id = ?', agora(), p.id); },
  };

  // ---- conversas. Na internet a sala entre duas pessoas é só "com quem": não existe endereço para pedir a conversa dos outros.
  const dupla = (a, b) => `d:${[a, b].sort().join(':')}`;
  const abre = (m) => { if (m.apagada_em) return ''; try { return cofre.abrir(m.texto, `conversa ${m.sala}`); } catch { return null; } };
  const salas = (conta, time) => {
    const m = eu(conta); const deCargo = cargos().filter((c) => (conta.cargo ? c.id === conta.cargo.id : time.some((p) => p.doCargo === c.k)));
    const l = [{ u: 'todos', sala: 't', nome: 'Toda a equipe', cor: null, tipo: 'todos', escreve: true }, ...deCargo.map((c) => ({ u: `c-${c.k}`, sala: `c:${c.k}`, nome: c.nome, cor: c.cor, tipo: 'cargo', escreve: true }))]; if (conta.olhando) return l;
    const vistas = banco.todos("SELECT DISTINCT sala FROM equipe_mensagens WHERE sala LIKE 'd:' || ? || ':%' OR sala LIKE 'd:%:' || ?", m, m).map((x) => x.sala.slice(2).split(':').find((k) => k !== m)).filter(Boolean);
    for (const p of time) if (p.k !== m) l.push({ u: `p-${p.k}`, sala: dupla(m, p.k), nome: p.nome, cor: p.cor, cargo: p.cargo, tipo: 'pessoa', escreve: true });
    // Quem saiu: a conversa fica para ler, sem dar para responder.
    for (const k of vistas) if (!time.some((p) => p.k === k)) l.push({ u: `p-${k}`, sala: dupla(m, k), nome: banco.um('SELECT por FROM equipe_mensagens WHERE sala = ? AND de = ? ORDER BY id DESC LIMIT 1', dupla(m, k), k)?.por ?? 'Alguém que saiu', cor: null, cargo: 'Sem acesso ao painel', tipo: 'pessoa', escreve: false });
    return l;
  };
  const naSala = (conta, u) => { const s = salas(conta, gente()).find((x) => x.u === u); if (!s) throw new Aviso('Essa conversa não existe.', 404); return s; };
  const ate = (sala, k) => banco.um('SELECT ate FROM equipe_vistas WHERE sala = ? AND quem = ?', sala, k)?.ate ?? 0;
  // Quem entrou hoje não começa com meses de conversa por ler.
  const novas = (sala, m, desde) => banco.um('SELECT COUNT(*) AS n FROM equipe_mensagens WHERE sala = ? AND id > ? AND de <> ? AND apagada_em IS NULL AND quando >= ?', sala, ate(sala, m), m, desde).n;
  const entrou = (conta) => banco.um('SELECT criada_em FROM contas WHERE id = ?', conta.id)?.criada_em ?? 0;
  const mostra = (m, k) => ({ id: m.id, de: m.de, por: m.por, texto: abre(m), quando: m.quando, meu: m.de === k, apagada: Boolean(m.apagada_em), desfaz: m.de === k && !m.apagada_em && agora() - m.quando < DESFAZ });
  const conversas = {
    listar(conta, time = gente()) {
      const m = eu(conta); const desde = entrou(conta);
      return salas(conta, time).map(({ sala, ...s }) => { const u = banco.um('SELECT * FROM equipe_mensagens WHERE sala = ? ORDER BY id DESC LIMIT 1', sala); return { ...s, novas: novas(sala, m, desde), ultima: u ? { por: u.de === m ? 'Você' : u.por, texto: u.apagada_em ? 'Mensagem apagada' : (abre(u) ?? '').slice(0, 120), quando: u.quando } : null }; });
    },
    ver(conta, u, d) {
      const s = naSala(conta, u); const m = eu(conta); const depois = numero(d.depois); const antes = numero(d.antes);
      const l = depois ? banco.todos('SELECT * FROM equipe_mensagens WHERE sala = ? AND id > ? ORDER BY id LIMIT 200', s.sala, depois) : banco.todos('SELECT * FROM equipe_mensagens WHERE sala = ? AND id < ? ORDER BY id DESC LIMIT ?', s.sala, antes || Number.MAX_SAFE_INTEGER, POR_VEZ).reverse();
      return { mensagens: l.map((x) => mostra(x, m)), tem: !depois && l.length === POR_VEZ, apagadas: depois ? banco.todos('SELECT id FROM equipe_mensagens WHERE sala = ? AND apagada_em > ?', s.sala, agora() - 2 * DESFAZ).map((x) => x.id) : [], visto: s.tipo === 'pessoa' ? ate(s.sala, u.slice(2)) : 0 };
    },
    mandar(conta, u, d) { const s = naSala(conta, u); if (!s.escreve) throw new Aviso('Essa pessoa está sem acesso ao painel e não vai ler.', 409); const t = texto(d.texto, MAX, 'Mensagem', true); const m = eu(conta); const id = Number(banco.faz('INSERT INTO equipe_mensagens (sala, de, por, texto, quando) VALUES (?,?,?,?,?)', s.sala, m, conta.nome, cofre.fechar(t, `conversa ${s.sala}`), agora()).lastInsertRowid); conversas.vi(conta, u, id); return mostra(banco.um('SELECT * FROM equipe_mensagens WHERE id = ?', id), m); },
    vi(conta, u, id) { const s = naSala(conta, u); const teto = banco.um('SELECT MAX(id) AS n FROM equipe_mensagens WHERE sala = ?', s.sala).n ?? 0; banco.faz('INSERT INTO equipe_vistas (sala, quem, ate) VALUES (?,?,?) ON CONFLICT (sala, quem) DO UPDATE SET ate = MAX(ate, excluded.ate)', s.sala, eu(conta), Math.min(numero(id), teto)); },
    apagar(conta, u, id) {
      const s = naSala(conta, u); const x = banco.um('SELECT * FROM equipe_mensagens WHERE id = ? AND sala = ?', numero(id), s.sala); if (!x) throw new Aviso('Essa mensagem não existe.', 404); if (x.de !== eu(conta)) throw new Aviso('Só quem escreveu apaga.', 403); if (agora() - x.quando >= DESFAZ) throw new Aviso('Só dá para apagar nos primeiros 15 minutos.', 409);
      banco.faz("UPDATE equipe_mensagens SET apagada_em = ?, texto = '' WHERE id = ?", agora(), x.id);
    },
  };

  /** O que espera esta pessoa: vai no menu, no sino e em Hoje. */
  function resumo(conta) {
    const time = gente(); const m = eu(conta); const naoLidas = conversas.listar(conta, time).filter((s) => s.novas > 0); const avisos = noMural(conta).filter((p) => falta(conta, p)); const aqui = new Date(agora() - 3 * 36e5).toISOString().slice(0, 16);
    const meus = banco.todos("SELECT e.*, c.resposta FROM equipe_eventos e JOIN equipe_convites c ON c.evento_id = e.id WHERE c.quem = ? AND e.fim >= ? AND (e.mexeu <> ? OR c.resposta = 'espera') ORDER BY e.inicio LIMIT 200", m, aqui, m); const convida = meus.filter((e) => e.resposta === 'espera' && !e.cancelado_em); const quando = (e) => `${e.inicio.slice(8, 10)}/${e.inicio.slice(5, 7)}${e.inteiro ? '' : `, ${e.inicio.slice(11)}`}`; const vistas = new Set();
    return { conversas: naoLidas.reduce((n, s) => n + s.novas, 0), mural: avisos.length, convites: convida.length, novos: [
      ...naoLidas.map((s) => ({ k: `m${s.u}`, t: s.ultima.quando, u: `/painel/equipe/conversas/${s.u}`, n: s.nome, s: s.tipo === 'pessoa' ? s.ultima.texto : `${s.ultima.por.split(' ')[0]}: ${s.ultima.texto}` })),
      ...avisos.map((p) => ({ k: `a${p.id}`, t: p.criado_em, u: '/painel/equipe/mural', n: p.titulo, s: `${p.por.split(' ')[0]} escreveu no mural` })),
      ...meus.filter((e) => { if (agora() - e.mexido_em > 14 * 864e5) return false; const k = e.serie && `${e.serie}${e.cancelado_em ? 'x' : ''}`; if (k && vistas.has(k)) return false; if (k) vistas.add(k); return true; }).map((e) => ({ k: `e${e.id}`, t: e.mexido_em, u: `/painel/equipe/calendario/${e.id}`, n: e.titulo, s: e.cancelado_em ? `Cancelado, era ${quando(e)}` : e.de === m ? `Mudou, agora é ${quando(e)}` : ESCALA.has(e.tipo) ? `${TIPOS[e.tipo]} para você, ${quando(e)}` : `${e.por.split(' ')[0]} chamou você, ${quando(e)}` })),
    ].sort((a, b) => b.t - a.t).slice(0, 15) };
  }
  return { agenda, mural, conversas, resumo, um: (conta, id) => evento(conta, acha(id), gente()) };
}
