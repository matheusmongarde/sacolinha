import crypto from 'node:crypto';
import { DIA, somaMeses } from '../../compartilhado/clube.mjs';

/** Pagamento de mentira para o dono ver a loja funcionando sem chave nenhuma. Só aparece para quem está logado no painel. */
export default {
  id: 'demonstracao', tipo: 'pagamento', nome: 'Demonstração', escondida: true, meios: { pix: 'direto', cartao: 'direto' },
  cobrar: async (s, c) => ({ externo: crypto.randomUUID(), estado: 'aberto', valor: c.valor, referencia: c.referencia, devolvido: 0, copia: c.meio === 'pix' ? `DEMONSTRACAO.${c.referencia}` : null, teste: c.teste !== false, recado: '' }),
  consultar: async (s, p) => ({ externo: p.externo, estado: p.dados.simulado ?? p.estado, valor: p.valor, referencia: p.referencia, devolvido: p.dados.devolvido ?? 0, teste: Boolean(p.teste), recado: p.dados.simulado === 'recusado' ? 'O banco não aprovou. Tente outro cartão ou pague no Pix.' : '' }),
  cancelar: async (s, p) => ({ simulado: p.dados.simulado ?? 'cancelado' }),
  devolver: async (s, p, { valor }) => ({ devolvido: valor === null ? p.valor : (p.dados.devolvido ?? 0) + valor }),
  clube: {
    como: 'direto',
    abrir: async (s, c) => ({ externo: c.referencia, referencia: c.referencia, estado: 'aberta', sim: { estado: 'aberta', proxima: null, cobrancas: [] } }),
    consultar: async (s, a) => ({ externo: a.externo, referencia: a.codigo, ...a.dados.sim }),
    pausar: async (s, a) => ({ sim: { ...a.dados.sim, estado: 'pausada' } }), voltar: async (s, a) => ({ sim: { ...a.dados.sim, estado: 'ativa' } }),
    cancelar: async (s, a, { ja }) => ({ sim: ja ? { ...a.dados.sim, estado: 'cancelada' } : { ...a.dados.sim, cancela: true } }), desfazer: async (s, a) => ({ sim: { ...a.dados.sim, cancela: false } }),
    cartao: async () => ({}), devolver: async (s, a, x) => ({ sim: { ...a.dados.sim, cobrancas: a.dados.sim.cobrancas.map((c) => (c.externo === x.externo ? { ...c, estado: 'devolvida' } : c)) } }),
    /** O dono aperta e o tempo passa: pagar, recusar ou chegar o mês seguinte. */
    andar(sim, oque, { valor, agora }) {
      if (oque === 'recusar') return { ...sim, estado: sim.cobrancas.length ? 'ativa' : 'cancelada', recado: 'O banco não aprovou.', cobrancas: sim.cobrancas.length ? [{ externo: crypto.randomUUID(), valor, estado: 'falhou', em: agora, ate: agora, recado: 'O cartão não tem limite para esta compra.' }, ...sim.cobrancas] : [] };
      if (sim.cancela || sim.estado === 'cancelada') return { ...sim, estado: 'cancelada', cobrancas: sim.cobrancas.map((c) => ({ ...c, ate: Math.min(c.ate, agora - DIA) })) };
      if (sim.estado === 'pausada') return { ...sim, estado: 'ativa', proxima: somaMeses(sim.proxima), cobrancas: sim.cobrancas };
      const ate = somaMeses(Math.max(agora, sim.proxima ?? 0)); return { ...sim, estado: 'ativa', proxima: ate, cobrancas: [{ externo: crypto.randomUUID(), valor, estado: 'paga', em: agora, ate }, ...sim.cobrancas] };
    },
  },
};
