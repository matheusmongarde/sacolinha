const ESPERA = [10, 60, 300, 1800, 7200, 21600, 86400]; // segundos até tentar de novo

/** O que não pode se perder se a internet cair: fica no banco e tenta de novo.
 *  `unica` impede a mesma tarefa de entrar duas vezes; quem executa recebe o id para usar como chave de repetição lá fora. */
export function criarTarefas(banco, { agora = Date.now } = {}) {
  const fazem = new Map(); let rodando = null; let relogio = null;
  // Caiu no meio de uma tarefa: ela volta para a fila.
  banco.faz("UPDATE tarefas SET estado = 'espera' WHERE estado = 'fazendo'");

  const uma = async () => {
    const t = banco.junto(() => {
      const x = banco.um("SELECT * FROM tarefas WHERE estado = 'espera' AND quando <= ? ORDER BY quando, id LIMIT 1", agora());
      if (x) banco.faz("UPDATE tarefas SET estado = 'fazendo', vezes = vezes + 1 WHERE id = ?", x.id);
      return x;
    });
    if (!t) return false;
    try {
      const f = fazem.get(t.tipo); if (!f) throw new Error(`Ninguém sabe fazer "${t.tipo}".`);
      await f(JSON.parse(t.dados), { id: t.id, vez: t.vezes + 1 });
      banco.faz("UPDATE tarefas SET estado = 'feita', erro = '', terminou = ? WHERE id = ?", agora(), t.id);
    } catch (e) {
      const erro = String(e?.message || e).slice(0, 300); const espera = ESPERA[t.vezes];
      if (e?.definitivo || espera === undefined) banco.faz("UPDATE tarefas SET estado = 'falhou', erro = ?, terminou = ? WHERE id = ?", erro, agora(), t.id);
      else banco.faz("UPDATE tarefas SET estado = 'espera', erro = ?, quando = ? WHERE id = ?", erro, agora() + espera * 1000, t.id);
    }
    return true;
  };
  const rodar = () => { rodando ??= (async () => { try { while (await uma()); } finally { rodando = null; } })(); return rodando; };

  return {
    ensinar(tipo, f) { fazem.set(tipo, f); },
    /** Pode ser chamada dentro de banco.junto: se o pedido não gravar, a tarefa também não. */
    por(tipo, dados, { unica = null, em = 0 } = {}) {
      const r = banco.faz('INSERT INTO tarefas (tipo, dados, unica, quando, criada_em) VALUES (?,?,?,?,?) ON CONFLICT (unica) DO NOTHING', tipo, JSON.stringify(dados), unica, agora() + em, agora());
      return r.changes ? Number(r.lastInsertRowid) : null;
    },
    rodar,
    problemas: () => banco.todos("SELECT id, tipo, erro, vezes, terminou FROM tarefas WHERE estado = 'falhou' ORDER BY id DESC LIMIT 50"),
    deNovo: (id) => Boolean(banco.faz("UPDATE tarefas SET estado = 'espera', vezes = 0, quando = ? WHERE id = ? AND estado = 'falhou'", agora(), id).changes),
    ligar() { relogio = setInterval(() => rodar().catch(console.error), 5000); relogio.unref(); rodar().catch(console.error); },
    async desligar() { clearInterval(relogio); await rodando; },
  };
}
