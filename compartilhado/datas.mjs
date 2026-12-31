const dia = (a, m, d) => new Date(a, m, d);
const domingo = (a, m, n) => dia(a, m, 1 + ((7 - dia(a, m, 1).getDay()) % 7) + 7 * (n - 1));
/** Domingo de Páscoa, pela conta de Gauss. */
export function pascoa(a) { const c = Math.floor(a / 100); const g = a % 19; const h = (c - Math.floor(c / 4) - Math.floor((8 * c + 13) / 25) + 19 * g + 15) % 30; const i = h - Math.floor(h / 28) * (1 - Math.floor(29 / (h + 1)) * Math.floor((21 - g) / 11)); const l = i - ((a + Math.floor(a / 4) + i + 2 - c + Math.floor(c / 4)) % 7); const m = 3 + Math.floor((l + 40) / 44); return dia(a, m - 1, l + 28 - 31 * Math.floor(m / 4)); }
/** A Black Friday é a sexta depois da quarta quinta-feira de novembro. */
export const blackFriday = (a) => dia(a, 10, 1 + ((4 - dia(a, 10, 1).getDay() + 7) % 7) + 22);
/** `antes`: quantos dias antes do dia a venda começa. */
const doAno = (a) => [['Dia do Consumidor', dia(a, 2, 15), 6], ['Páscoa', pascoa(a), 14], ['Dia das Mães', domingo(a, 4, 2), 14], ['Dia dos Namorados', dia(a, 5, 12), 12], ['Dia dos Pais', domingo(a, 7, 2), 12], ['Dia do Cliente', dia(a, 8, 15), 2], ['Dia das Crianças', dia(a, 9, 12), 12], ['Black Friday', blackFriday(a), 4], ['Natal', dia(a, 11, 25), 20]];
/** As próximas datas em que o brasileiro compra, da mais perto para a mais longe. */
export function proximasDatas(agora = Date.now(), quantas = 5) {
  const h = new Date(agora); const hoje = dia(h.getFullYear(), h.getMonth(), h.getDate()); return [h.getFullYear(), h.getFullYear() + 1].flatMap(doAno).filter(([, d]) => d > hoje).slice(0, quantas)
    .map(([nome, d, antes]) => ({ nome, dia: d.getTime(), faltam: Math.round((d - hoje) / 864e5), comeca: Math.max(hoje.getTime(), dia(d.getFullYear(), d.getMonth(), d.getDate() - antes).getTime()), acaba: dia(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() }));
}
