/** Os que só precisam de um número público, colado uma vez. Não dá para testar daqui: quem confirma é o painel de cada um. */
const guardar = async () => ({ recado: '' });
/** Aceita a etiqueta inteira, do jeito que o site mostra, ou só o código dela. */
const verifica = { id: 'verificacao', nome: 'Código para confirmar que o site é seu', dica: 'Se ele pedir uma etiqueta HTML', aberto: true, inteiro: true, opcional: true, max: 300, formato: /^(<meta [^>]*content=["'][\w=-]{10,120}["'][^>]*>|[\w=-]{10,120})$/, erro: 'Copie a etiqueta HTML inteira que o site mostra.' };
export const soCodigo = (v = '') => v.match(/content=["']([\w=-]+)["']/)?.[1] ?? (/^[\w=-]+$/.test(v) ? v : '');

export const google = { id: 'google', tipo: 'vitrine', nome: 'Google Shopping', faz: 'Mostra os produtos na busca do Google', campos: [verifica], testar: guardar };
export const instagram = { id: 'instagram', tipo: 'vitrine', nome: 'Instagram e Facebook', faz: 'Leva os produtos para a loja do Instagram', campos: [{ ...verifica }], testar: guardar };
export const analytics = { id: 'analytics', tipo: 'medir', nome: 'Google Analytics', faz: 'Mostra de onde vem quem visita', campos: [{ id: 'codigo', nome: 'ID da métrica', dica: 'G-XXXXXXXXXX', aberto: true, formato: /^G-[A-Z0-9]{6,14}$/i, erro: 'O ID da métrica começa com G-.' }], testar: guardar };
export const meta = { id: 'meta', tipo: 'medir', nome: 'Pixel da Meta', faz: 'Mede os anúncios do Instagram e do Facebook', campos: [{ id: 'codigo', nome: 'ID do pixel', dica: 'Só números', aberto: true, formato: /^\d{10,20}$/, erro: 'O ID do pixel tem só números.' }], testar: guardar };
export const tiktok = { id: 'tiktok', tipo: 'medir', nome: 'Pixel do TikTok', faz: 'Mede os anúncios do TikTok', campos: [{ id: 'codigo', nome: 'ID do pixel', dica: 'Letras e números', aberto: true, formato: /^[A-Z0-9]{15,30}$/i, erro: 'O ID do pixel do TikTok tem só letras e números.' }], testar: guardar };
