import type { Endereco } from '../modelo';

export const SEM_ENDERECO: Endereco = { cep: '', rua: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '' };
/** Os campos de endereço. O CEP preenche o resto; sem o serviço, a pessoa escreve. */
export function CamposEndereco({ end, muda, parte = 'tudo', exige = true }: { exige?: boolean; end: Endereco; muda: (f: (e: Endereco) => Endereco) => void; parte?: 'tudo' | 'cep' | 'resto' }) {
  const cep = async (t: string) => {
    const n = t.replace(/\D/g, '').slice(0, 8); muda((e) => ({ ...e, cep: n.replace(/^(\d{5})(\d)/, '$1-$2') })); if (n.length !== 8) return;
    try { const d = await (await fetch(`https://viacep.com.br/ws/${n}/json/`)).json(); if (!d.erro) muda((e) => (e.cep.replace('-', '') === n ? { ...e, rua: d.logradouro || e.rua, bairro: d.bairro || e.bairro, cidade: d.localidade || e.cidade, uf: d.uf || e.uf } : e)); } catch { /* segue na mão */ }
  };
  const campo = (k: keyof Endereco, nome: string, extra: object = {}, cls = '') => <label className={cls}>{nome}<input value={end[k]} onChange={(e) => { const v = e.target.value; muda((x) => ({ ...x, [k]: v })); }} required {...extra} /></label>;
  const oCep = <label className={parte === 'cep' ? 'p3' : 'p2'}>{parte === 'cep' ? 'CEP para entregar em casa' : 'CEP'}<input value={end.cep} onChange={(e) => cep(e.target.value)} required={exige} inputMode="numeric" autoComplete="postal-code" placeholder="00000-000" /></label>; if (parte === 'cep') return <div className="campos endereco">{oCep}</div>;
  return <div className="campos endereco">{parte === 'tudo' && oCep}{campo('rua', 'Rua', { autoComplete: 'address-line1' }, parte === 'resto' ? 'p6' : 'p4')}{campo('numero', 'Número', {}, 'p2')}{campo('complemento', 'Complemento', { required: false, placeholder: 'Se tiver' }, 'p4')}{campo('bairro', 'Bairro', {}, 'p3')}{campo('cidade', 'Cidade', { autoComplete: 'address-level2' }, 'p2')}{campo('uf', 'UF', { maxLength: 2 }, 'p1')}</div>;
}
export const cepBonito = (c: string) => c.replace(/\D/g, '').replace(/^(\d{5})(\d{3})$/, '$1-$2');
export const linhaDe = (e: Endereco) => `${e.rua}, ${e.numero}${e.complemento ? `, ${e.complemento}` : ''}`;
