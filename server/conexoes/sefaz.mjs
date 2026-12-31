import { Fora } from './chamar.mjs';
import { quemAssina } from '../sefaz.mjs';

const DIA = 864e5; const data = (t) => new Date(t).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' });
export default {
  id: 'sefaz', tipo: 'nota', nome: 'Sefaz', faz: 'Nota fiscal direto na Sefaz, sem mensalidade', ajuda: 'https://www.gov.br/iti/pt-br/assuntos/certificado-digital', ajudaNome: 'O que é o certificado A1',
  campos: [
    { id: 'certificado', nome: 'Certificado A1 da empresa', dica: 'Arquivo .pfx ou .p12', segredo: true, calado: true, arquivo: '.pfx,.p12', max: 60000, formato: /^[A-Za-z0-9+/]{400,}={0,2}$/, erro: 'Isso não parece um certificado A1. Escolha o arquivo .pfx ou .p12.' },
    { id: 'senha', nome: 'Senha do certificado', dica: 'A que você criou ao baixar', segredo: true, calado: true, inteiro: true, max: 120 },
    { id: 'ambiente', nome: 'As notas são', aberto: true, escolhas: [['real', 'De verdade'], ['teste', 'De teste, sem valor']], formato: /^(real|teste)$/, erro: 'Escolha se as notas são de verdade ou de teste.' },
    { id: 'serie', nome: 'Série', dica: '1', aberto: true, opcional: true, formato: /^\d{1,3}$/, erro: 'A série vai de 0 a 889.' },
    { id: 'proximo', nome: 'Número da próxima nota', dica: '1, se nunca emitiu', aberto: true, opcional: true, formato: /^[1-9]\d{0,8}$/, erro: 'O número da próxima nota precisa ser um número maior que zero.' },
  ],
  /** Abre o certificado, confere se é da loja e pergunta à Sefaz do estado se ela está no ar. */
  async testar(s, { sefaz, loja, agora = Date.now }) {
    if (Number(s.serie ?? 1) > 889) throw new Fora('A série vai de 0 a 889.', { definitivo: true }); const teste = s.ambiente === 'teste'; const quem = quemAssina(s, loja, teste);
    if (!quem.config.cnpj) throw new Fora('Preencha primeiro o CNPJ da loja, em Dados da loja.', { definitivo: true }); if (!quem.config.siglaUF) throw new Fora('Preencha primeiro de onde você envia, em Entrega.', { definitivo: true });
    const c = await sefaz('certificado', quem); if (c.vence < agora()) throw new Fora(`Este certificado venceu em ${data(c.vence)}. Compre outro e envie aqui.`, { definitivo: true });
    if (!c.cnpj) throw new Fora('Este certificado é de pessoa física. A nota precisa do certificado da empresa.', { definitivo: true }); if (c.cnpj.slice(0, 8) !== quem.config.cnpj.slice(0, 8)) throw new Fora('Este certificado é de outra empresa. O CNPJ dele precisa ser o da loja.', { definitivo: true });
    const r = await sefaz('situacao', quem); if (String(r.cstat) !== '107') throw new Fora(r.motivo ? `A Sefaz respondeu: ${r.motivo}` : 'A Sefaz do seu estado está fora do ar agora.');
    const faltam = Math.ceil((c.vence - agora()) / DIA); return { teste, recado: faltam <= 30 ? `O certificado vence em ${data(c.vence)}. Renove antes para as notas não pararem.` : '' };
  },
};
