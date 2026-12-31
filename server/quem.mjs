import { AsyncLocalStorage } from 'node:async_hooks';

/** Quem está mexendo agora. Serve para o pedido guardar o nome de quem separou, embalou, enviou. */
const agora = new AsyncLocalStorage();
export const comoQuem = (nome, f) => agora.run(nome, f);
export const quemMexe = () => agora.getStore() ?? '';
