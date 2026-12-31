import fs from 'node:fs';
import path from 'node:path';

/** Toda rota do painel, lida do próprio servidor: rota nova sem permissão pensada aparece no teste sozinha. */
export const REGRAS_TESTE = () => [...fs.readFileSync(path.join(import.meta.dirname, '../server/app.mjs'), 'utf8').matchAll(/painel\.(get|post|put|delete)\('([^']+)'/g)].map((m) => [m[1].toUpperCase(), m[2].replace(':arquivo', '1.pdf').replace(':mes', '2026-01.zip').replace(':parte', 'geral')]).filter(([, u]) => u !== '/pedidos/:numero/:acao');
