// Esqueceu a senha? Rode no computador onde a loja está: npm run nova-senha
import path from 'node:path';
import readline from 'node:readline/promises';
import { abrirBanco } from '../server/banco.mjs';
import { embaralhar } from '../server/contas.mjs';

const banco = abrirBanco(process.env.DADOS || path.join(import.meta.dirname, '..', 'dados'));
const conta = banco.um('SELECT id, email FROM contas WHERE cargo_id IS NULL ORDER BY id LIMIT 1');
if (!conta) { console.log('\n  Esta loja ainda não tem conta. Abra o painel para criar.\n'); process.exit(0); }
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const senha = await rl.question(`\n  Conta: ${conta.email}\n  Senha nova (8 letras ou mais): `); rl.close();
try {
  const s = await embaralhar(senha);
  banco.junto(() => { banco.faz('UPDATE contas SET senha = ? WHERE id = ?', s, conta.id); banco.faz('DELETE FROM sessoes WHERE conta_id = ?', conta.id); });
  console.log('\n  Senha trocada. Entre de novo no painel.\n');
} catch (e) { console.log(`\n  ${e.message}\n`); process.exitCode = 1; }
banco.fechar();
