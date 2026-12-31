import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { criarApp } from './app.mjs';
import { abrirBanco } from './banco.mjs';
import { contas } from './contas.mjs';
import { varrerFotos } from './fotos.mjs';
import { atualizarLoja } from './produtos.mjs';
import { abrirTeste, encherLoja } from './teste.mjs';

const raiz = path.join(import.meta.dirname, '..');
const dist = path.join(raiz, 'dist');
if (!fs.existsSync(path.join(dist, 'index.html'))) { console.error('\n  Falta montar a loja. Rode: npm run build\n'); process.exit(1); }

const porta = Number(process.env.PORTA || process.env.PORT || 4280);
const banco = abrirBanco(process.env.DADOS || path.join(raiz, 'dados')); atualizarLoja(banco);
const TROCA = 75; let fechando = false;
/** Termina o que está no meio e sai. Com 75, quem ligou a loja troca a versão e liga de novo. */
function desligar(codigo) { if (fechando) return; fechando = true; app.locals.recorte.fechar(); for (const a of lojas()) a.app.locals.parceiros.parar(); servidor.close(async () => { for (const a of lojas()) { await a.app.locals.tarefas.desligar(); a.banco.fechar(); } process.exit(codigo); }); servidor.closeIdleConnections(); setTimeout(() => process.exit(codigo), codigo ? 8000 : 2000).unref(); }
const trocar = process.env.LOJA_PAI && process.send ? () => desligar(TROCA) : null;

// ---- a loja de teste mora numa pasta só dela. A sua fica vazia até você criar a sua conta, e nada passa de uma para a outra.
const pastaTeste = path.join(banco.pasta, 'teste'); let teste = null; let abrindo = null;
const app = criarApp(banco, { dist, raiz, trocar, testar: () => { abrindo ??= abrir().finally(() => { abrindo = null; }); return abrindo.then(() => contas(teste.banco).entrarComoDono()); } });
const lojas = () => [{ app, banco }, ...(teste ? [teste] : [])]; const agora = () => (teste ?? { app }).app;
const varrer = () => { for (const l of lojas()) varrerFotos(l.banco); };

async function abrir() {
  if (teste) return; const b = abrirTeste(pastaTeste); try { if (!b.ler('loja-de-teste')) await encherLoja(b); } catch (e) { b.fechar(); fs.rmSync(pastaTeste, { recursive: true, force: true }); throw e; }
  // O modelo que tira o fundo é o mesmo das duas lojas: quem testou não baixa de novo.
  teste = { banco: b, app: criarApp(b, { dist, raiz, trocar, recorte: app.locals.recorte, teste: { confere: app.locals.confere, sair: fecharTeste } }) }; ligar(teste.app);
}
async function fecharTeste() {
  const t = teste; if (!t) return app.locals.codigo; teste = null; t.app.locals.parceiros.parar(); await t.app.locals.tarefas.desligar();
  // Quem ainda estava com uma tela aberta termina antes de o banco fechar.
  await new Promise((k) => { setTimeout(k, 300); }); t.banco.fechar(); fs.rmSync(pastaTeste, { recursive: true, force: true }); return app.locals.codigo;
}
if (fs.existsSync(pastaTeste)) { const b = !app.locals.codigo ? null : abrirTeste(pastaTeste); const pronta = b?.ler('loja-de-teste'); b?.fechar(); if (pronta) await abrir(); else fs.rmSync(pastaTeste, { recursive: true, force: true }); }

function ligar(a) { a.locals.conferirConexoes(); a.locals.tarefas.ligar(); a.locals.parceiros.atender(); }
ligar(app); varrer(); setInterval(varrer, 864e5).unref();
const deTempoEmTempo = (ms, f) => setInterval(async () => { try { await f(agora().locals); } catch (e) { console.error(e); } }, ms).unref();
deTempoEmTempo(36e5, (l) => l.conferirConexoes()); deTempoEmTempo(5e3, (l) => l.parceiros.ouvir()); deTempoEmTempo(15e3, (l) => l.pagamentos.vigiar()); deTempoEmTempo(15e3, (l) => l.clube.vigiar()); deTempoEmTempo(3e4, (l) => l.lembretes.vigiar());
deTempoEmTempo(3e5, async (l) => { await l.envios.acompanhar().catch(console.error); await l.trocas.acompanhar(); }); deTempoEmTempo(36e5, (l) => l.versao?.vigiar()); deTempoEmTempo(36e5, (l) => l.notas.acertar());
const copiar = () => { try { app.locals.copias.hoje(); } catch (e) { console.error('Cópia do dia:', e); } }; setInterval(copiar, 36e5).unref();

const servidor = http.createServer((q, r) => agora()(q, r));
servidor.on('error', (erro) => { console.error(erro.code === 'EADDRINUSE' ? `\n  A porta ${porta} já está em uso. Rode com outra: PORTA=4281 npm start\n` : erro); process.exit(1); });
servidor.listen(porta, process.env.ENDERECO || '0.0.0.0', () => {
  process.send?.('pronta'); setTimeout(() => { copiar(); agora().locals.versao?.vigiar(); }, 5e3).unref();
  console.log(`\n  Sacolinha\n\n  Loja:   http://localhost:${porta}\n  Painel: http://localhost:${porta}/painel${app.locals.codigo ? `?codigo=${app.locals.codigo}\n\n  Abra o painel por esse link para testar ou criar a sua loja.\n  Se for num servidor, troque localhost pelo endereço dele.` : ''}\n`);
});
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => desligar(0));
