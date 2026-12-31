/** Uma Sefaz de mentira com a memória da de verdade: autoriza uma vez por número, recusa, demora, cai e perde a resposta no caminho. */
export function sefazFalsa() {
  const f = { notas: new Map(), chamadas: [], certificado: { cnpj: '11222333000181', vence: Date.UTC(2099, 0) }, recusa: null, cai: null, demora: 0, puladas: [], cartas: new Map() }; let n = 0; const fora = () => Object.assign(new Error('A Sefaz do seu estado não respondeu.'), { definitivo: false });
  const ler = (x) => (x.falta-- > 0 ? { cstat: '105', motivo: 'Em processamento' } : { cstat: x.cancelada ? '101' : '100', motivo: 'Autorizado', protocolo: `1${x.numero}`, ...(x.cancelada ? {} : { xml: `<nfeProc>${x.chave}</nfeProc>` }) });
  f.sefaz = async (acao, d) => {
    f.chamadas.push([acao, d]); if (f.cai === 'antes' && !['montar', 'danfe'].includes(acao)) throw fora(); let r;
    if (acao === 'certificado') return { nome: 'Passo', ...f.certificado }; if (acao === 'situacao') return { cstat: '107', motivo: 'Em operação' }; if (['danfe', 'carta-pdf'].includes(acao)) return { pdf: Buffer.from('%PDF-1.4 nota').toString('base64') };
    if (acao === 'montar') { if (f.recusa === 'esquema') return { cstat: '', motivo: 'CEP inválido.', recusada: true }; const e = Object.fromEntries(d.etiquetas); return { chave: String(n += 1).padStart(44, '3'), xml: JSON.stringify({ chave: String(n).padStart(44, '3'), numero: e.ide.nNF, serie: e.ide.serie, amb: e.ide.tpAmb, e: d.etiquetas }) }; }
    if (acao === 'enviar') {
      const x = JSON.parse(d.xml); if (f.notas.has(x.chave)) return { cstat: '204', motivo: 'Duplicidade' }; if ([...f.notas.values()].some((y) => y.numero === x.numero && y.serie === x.serie && y.amb === x.amb)) return { cstat: '539', motivo: 'Duplicidade com outra chave' };
      if (f.recusa) return { cstat: String(f.recusa), motivo: 'Rejeicao' }; f.notas.set(x.chave, { ...x, falta: f.demora }); r = ler(f.notas.get(x.chave));
    } else if (acao === 'consultar') r = f.notas.has(d.chave) ? ler(f.notas.get(d.chave)) : { cstat: '217', motivo: 'Não consta' };
    else if (acao === 'cancelar') { const x = f.notas.get(d.chave); if (x.cancelada) return { cstat: '573', motivo: 'Duplicidade de evento' }; x.cancelada = true; r = { cstat: '135', motivo: 'ok', evento: '<procEvento>cancela</procEvento>', xml: `${d.xml}<cancelada/>` }; }
    else if (acao === 'carta') { const k = `${d.chave}-${d.vez}`; if (f.cartas.has(k)) return { cstat: '573', motivo: 'Duplicidade de evento' }; f.cartas.set(k, d.texto); r = { cstat: '135', motivo: 'ok', evento: '<procEvento>carta</procEvento>' }; }
    else if (acao === 'inutilizar') { f.puladas.push([d.serie, d.numero, d.ano]); r = { cstat: '102', motivo: 'ok', xml: '<procInut/>' }; }
    if (f.cai === 'depois') { f.cai = null; throw fora(); } return r;
  };
  return f;
}
export const CERTIFICADO = { certificado: 'A'.repeat(800), senha: 'segredo do certificado', ambiente: 'real' };
