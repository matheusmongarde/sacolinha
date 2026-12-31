import fs from 'node:fs';
import path from 'node:path';
import { UFS } from '../compartilhado/frete.mjs';

let mapa; const ler = () => (mapa ??= JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'cidades.json'), 'utf8')));
const limpa = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['-]/g, ' ').replace(/\s+/g, ' ').trim();
const ESTADOS = { acre: 'AC', alagoas: 'AL', amapa: 'AP', amazonas: 'AM', bahia: 'BA', ceara: 'CE', 'distrito federal': 'DF', 'espirito santo': 'ES', goias: 'GO', maranhao: 'MA', 'mato grosso': 'MT', 'mato grosso do sul': 'MS', 'minas gerais': 'MG', para: 'PA', paraiba: 'PB', parana: 'PR', pernambuco: 'PE', piaui: 'PI', 'rio de janeiro': 'RJ', 'rio grande do norte': 'RN', 'rio grande do sul': 'RS', rondonia: 'RO', roraima: 'RR', 'santa catarina': 'SC', 'sao paulo': 'SP', sergipe: 'SE', tocantins: 'TO' };
let codigos; const lerCodigos = () => (codigos ??= JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'ibge.json'), 'utf8')));
export const ufDe = (s) => { const x = String(s ?? '').trim().toUpperCase(); return UFS.includes(x) ? x : ESTADOS[limpa(s)] ?? ''; };
/** Onde fica a cidade: [latitude, longitude] do meio do município, segundo o IBGE. */
export function ondeFica(cidade, uf) { const n = limpa(cidade); const u = ufDe(uf); if (!n) return null; if (u) return ler()[u]?.[n] ?? null; const l = UFS.flatMap((x) => (ler()[x]?.[n] ? [ler()[x][n]] : [])); return l.length === 1 ? l[0] : null; }
/** O código do município no IBGE, que a nota fiscal exige. */
export const codigoIbge = (cidade, uf) => lerCodigos()[ufDe(uf)]?.[limpa(cidade)] ?? null;
