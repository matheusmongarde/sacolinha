import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const le = (a) => fs.readFileSync(new URL(`../src/${a}`, import.meta.url), 'utf8');
test('a página da conta existe para qualquer visitante, com ou sem e-mail conectado', () => {
  const l = le('loja/Loja.tsx'); assert.match(l, /else if \(area\) meio = <Conta/); assert.doesNotMatch(l, /'\/conta' && loja\.conta/);
  for (const a of ['loja/Barra.tsx', 'loja/Rodape.tsx']) assert.doesNotMatch(le(a), /loja\.conta && <a/);
});
test('a galeria de e-mails fica fora da lista de avisos, que muda de coluna com o ZapFlow ligado', () => {
  const a = le('painel/Avisos.tsx'); const lista = a.slice(a.indexOf('className="av-esq"'), a.indexOf('className="av-dir"')); assert.ok(lista.length > 100); assert.doesNotMatch(lista, /<Modelos/); assert.match(a, /todos && <Modelos/);
});
