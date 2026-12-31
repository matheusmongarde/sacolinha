import { useEffect, useState } from 'react';
import { api, para } from '../util';
import { dataCurta, Ic } from './comum';

type Dados = { atual?: string; copias: { nome: string; quando: number; tamanho: number }[] };
const mega = (n: number) => `${(n / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;

/** As cópias da loja. Procurar e trocar a versão mora em Atualizações. */
export function Versao() {
  const [d, setD] = useState<Dados | null>(null); useEffect(() => { api<Dados>('GET', '/painel/versao').then(setD, () => undefined); }, []); if (!d) return null;
  return <><section className="cartao bloco ve"><h2>Cópias de segurança</h2><a className="bt forte" href="/api/painel/copia" download><Ic n="baixar" t={17} />Baixar tudo agora</a><p className="dica">Produtos, pedidos, clientes e fotos num arquivo só. As chaves das conexões não vão junto.</p>
    {d.copias.length > 0 && <ul className="ve-copias">{d.copias.map((c) => <li key={c.nome}><b>{dataCurta(c.quando)}</b><span>{mega(c.tamanho)}</span></li>)}</ul>}<p className="dica">A loja guarda sozinha uma cópia por dia, das últimas 7, na pasta dados/copias.</p></section>
    <a className="cartao ve-versao" {...para('/painel/atualizacoes')}><span><b>Versão {d.atual}</b><small>Procurar versão nova e ver o que mudou</small></span><Ic n="depois" /></a></>;
}
