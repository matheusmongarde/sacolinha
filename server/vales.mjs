import crypto from 'node:crypto';
import { Aviso } from './erro.mjs';

const LETRAS = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
const VALE = /^VALE[2-9A-HJKMNP-TV-Z]{12}$/;
export const valeLimpo = (v) => { const c = String(v ?? '').toUpperCase().replace(/[^0-9A-Z]/g, ''); return VALE.test(c) ? c : null; };
export const valeBonito = (c) => c.replace(/(.{4})(?=.)/g, '$1-');

/** O crédito da loja é um vale com código: quem tem o código usa, com ou sem conta. O saldo é sempre o valor menos os usos que valem. */
export const saldoDe = (banco, v) => v.valor - banco.um('SELECT COALESCE(SUM(valor), 0) AS n FROM vale_usos WHERE vale_id = ? AND vale = 1', v.id).n;
export function criarVale(banco, { email = '', valor, motivo = '', teste = 0, pedido = null, porque = '' }) {
  const codigo = `VALE${Array.from({ length: 12 }, () => LETRAS[crypto.randomInt(LETRAS.length)]).join('')}`;
  const id = Number(banco.faz('INSERT INTO vales (codigo, email, valor, motivo, teste, criado_em, pedido_id, porque) VALUES (?,?,?,?,?,?,?,?)', codigo, email, valor, motivo, teste ? 1 : 0, Date.now(), pedido, porque).lastInsertRowid); return { id, codigo };
}
/** `dono`: vale de demonstração só serve para o dono. */
export function abrirVale(banco, digitado, dono = false) {
  const c = valeLimpo(digitado); const v = c && banco.um('SELECT * FROM vales WHERE codigo = ?', c); if (!v || (v.teste && !dono)) throw new Aviso('Não achei esse crédito. Confira o código.', 404);
  const saldo = saldoDe(banco, v); if (saldo <= 0) throw new Aviso('Esse crédito já foi usado.', 409); return { ...v, saldo };
}
export const gastarVale = (banco, id, pedido, valor) => banco.faz('INSERT INTO vale_usos (vale_id, pedido_id, valor) VALUES (?,?,?)', id, pedido, valor);
/** Quanto deste pedido já foi devolvido como crédito, por produto que faltou. */
export const jaDeuCredito = (banco, pedido) => banco.um("SELECT COALESCE(SUM(valor), 0) AS n FROM vales WHERE pedido_id = ? AND porque = 'falta'", pedido).n;
/** Desfaz o crédito que nasceu deste pedido. O que ainda não foi gasto some; devolve quanto já foi. */
export function recolherVales(banco, pedido, porque) {
  let gasto = 0; for (const v of banco.todos('SELECT * FROM vales WHERE pedido_id = ? AND porque = ?', pedido, porque)) { const usado = v.valor - saldoDe(banco, v); gasto += usado; banco.faz('UPDATE vales SET valor = ? WHERE id = ?', usado, v.id); } return gasto;
}
export const valesDe = (banco, email) => banco.todos('SELECT * FROM vales WHERE email = ? ORDER BY id DESC', email).map((v) => ({ codigo: valeBonito(v.codigo), saldo: saldoDe(banco, v) })).filter((v) => v.saldo > 0);
