/** Erro de um serviço de fora, com um texto que o dono entende. `definitivo`: tentar de novo não adianta. */
export class Fora extends Error {
  constructor(texto, { status = 0, definitivo = false, corpo = null } = {}) { super(texto); this.status = status; this.definitivo = definitivo; this.corpo = corpo; }
}
/** Uma chamada para fora: com prazo, sem seguir desvio (a chave não pode ir parar em outro endereço) e sem repetir a chave no erro. */
export async function chamar(nome, url, { metodo = 'GET', cab = {}, corpo, prazo = 12000, buscar = fetch } = {}) {
  let r; let texto;
  try { r = await buscar(url, { method: metodo, headers: cab, body: corpo, redirect: 'error', signal: AbortSignal.timeout(prazo) }); texto = await r.text(); } catch { throw new Fora(`${nome} não respondeu. Tente de novo daqui a pouco.`); }
  let j = null; try { j = texto ? JSON.parse(texto) : null; } catch { /* resposta que não é JSON */ }
  if (r.ok) return j;
  if (r.status === 401 || r.status === 403) throw new Fora(`${nome} não aceitou essa chave.`, { status: r.status, definitivo: true, corpo: j });
  throw new Fora(r.status === 429 ? `${nome} pediu para esperar um pouco.` : r.status >= 500 ? `${nome} está fora do ar agora.` : `${nome} recusou o pedido (erro ${r.status}).`, { status: r.status, definitivo: r.status < 500 && r.status !== 429 && r.status !== 408, corpo: j });
}
