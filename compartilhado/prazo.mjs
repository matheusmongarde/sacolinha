// Que dia chega: a tela mostra com esta conta e o servidor guarda no pedido com ela.
const DIA = 864e5; const BRASILIA = 3 * 36e5;
export const diaDaqui = (t) => new Date(t - BRASILIA).toISOString().slice(0, 10);
const horaDaqui = (t) => new Date(t - BRASILIA).toISOString().slice(11, 16);
const mais = (d, n = 1) => new Date(Date.parse(d) + n * DIA).toISOString().slice(0, 10);
const semana = (d) => new Date(Date.parse(d)).getUTCDay();

const FIXOS = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'];
const pascoas = new Map();
/** Domingo de Páscoa do ano: dele saem Carnaval, Sexta-feira Santa e Corpus Christi. @param {number} a */
export function pascoa(a) {
  if (!pascoas.has(a)) { const b = a % 19; const c = Math.floor(a / 100); const d = a % 100; const e = Math.floor(c / 4); const g = Math.floor((8 * c + 13) / 25); const h = (19 * b + c - e - g + 15) % 30; const i = Math.floor(d / 4); const l = (32 + 2 * (c % 4) + 2 * i - h - (d % 4)) % 7; const m = Math.floor((b + 11 * h + 22 * l) / 451); const x = h + l - 7 * m + 114; pascoas.set(a, `${a}-${String(Math.floor(x / 31)).padStart(2, '0')}-${String((x % 31) + 1).padStart(2, '0')}`); }
  return pascoas.get(a);
}
const FERIADOS = { '01-01': 'Ano Novo', '04-21': 'Tiradentes', '05-01': 'Dia do Trabalho', '09-07': 'Independência', '10-12': 'Nossa Senhora Aparecida', '11-02': 'Finados', '11-15': 'Proclamação da República', '11-20': 'Consciência Negra', '12-25': 'Natal' };
/** @param {string} d @returns {string} vazio quando não é feriado */
export const nomeDoFeriado = (d) => FERIADOS[d.slice(5)] ?? [[-48, 'Carnaval'], [-47, 'Carnaval'], [-2, 'Sexta-feira Santa'], [60, 'Corpus Christi']].find(([n]) => mais(pascoa(Number(d.slice(0, 4))), n) === d)?.[1] ?? '';
/** Feriado nacional. Carnaval e Corpus Christi entram também: quase nada anda nesses dias, e é melhor chegar antes do que prometeu. @param {string} d */
export const feriado = (d) => FIXOS.includes(d.slice(5)) || [-48, -47, -2, 60].some((n) => mais(pascoa(Number(d.slice(0, 4))), n) === d);
const util = (d) => semana(d) > 0 && semana(d) < 6 && !feriado(d);

/** `dias`: quanto demora depois que sai. `preparo`: dias para separar. `propria`: entrega ou retirada da loja, que conta os dias em que ela abre; transportadora conta dia útil.
 * @param {{ horarios: { dia: number, aberto: boolean, abre: string, fecha: string }[], corte?: string, recesso?: { de: string, ate: string } }} loja
 * @param {{ dias: number, preparo?: number, propria?: boolean }} conta
 * @returns {{ sai: string, chega: string, ate: string | null }} `ate`: até que hora de hoje o pedido ainda conta hoje. */
export function promessa(loja, { dias: diasCrus, preparo: preparoCru = 0, propria = false }, agora = Date.now()) {
  // O número vem da transportadora: um absurdo aqui prenderia a loja contando dia por dia.
  const ate365 = (n) => Math.min(365, Math.max(0, Math.round(Number(n)) || 0)); const dias = ate365(diasCrus); const preparo = ate365(preparoCru);
  const horario = (d) => loja.horarios.find((h) => h.dia === semana(d)); const r = loja.recesso; const parada = (d) => Boolean(r?.de && r.ate && d >= r.de && d <= r.ate);
  // Loja que não abre em dia nenhum (só na internet, sem horário marcado) conta os dias úteis.
  const semHora = !loja.horarios.some((h) => h.aberto && (propria || (h.dia > 0 && h.dia < 6)));
  const trabalha = (d) => !feriado(d) && !parada(d) && (semHora ? util(d) : Boolean(horario(d)?.aberto) && (propria || util(d)));
  const anda = (d, n, vale) => { let x = d; for (let k = 0; k < n;) { x = mais(x); if (vale(x)) k += 1; } return x; };
  const hoje = diaDaqui(agora); const ate = loja.corte || (semHora ? '' : horario(hoje)?.fecha) || '23:59'; const conta = trabalha(hoje) && horaDaqui(agora) < ate;
  const sai = anda(conta ? hoje : anda(hoje, 1, trabalha), preparo, trabalha);
  return { sai, chega: anda(sai, dias, propria ? trabalha : util), ate: conta && ate !== '23:59' ? ate : null };
}
const NOMES = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']; const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
/** "hoje", "amanhã", "sexta", "sexta, 2 de janeiro". @param {string} d */
export function diaEscrito(d, agora = Date.now()) {
  const hoje = diaDaqui(agora); const n = Math.round((Date.parse(d) - Date.parse(hoje)) / DIA); if (n === 0) return 'hoje'; if (n === 1) return 'amanhã';
  const data = `${Number(d.slice(8))} de ${MESES[Number(d.slice(5, 7)) - 1]}`; return n > 1 && n < 60 ? `${NOMES[semana(d)]}, ${data}` : data;
}
/** A frase para quem compra. @param {string} chega @param {boolean} endereco */
export const quando = (chega, endereco, agora = Date.now()) => { const d = diaEscrito(chega, agora); return endereco ? (d === 'hoje' ? 'Chega hoje' : `Chega até ${d}`) : d === 'hoje' ? 'Pronto para buscar hoje' : `Pronto para buscar ${d === 'amanhã' ? d : `a partir de ${d}`}`; };
export const horaEscrita = (h) => h.replace(/^0/, '').replace(':00', 'h').replace(':', 'h');
