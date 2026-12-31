import assert from 'node:assert/strict'; import fs from 'node:fs'; import test from 'node:test';
import { podeIr } from '../server/cargos.mjs'; import { criarComunidade } from '../server/comunidade.mjs';

const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s }); const REPOS = [{ name: 'garimpo', full_name: 'matheusmongarde/garimpo', stargazers_count: 5, forks_count: 2 }, { name: 'pega-oferta', full_name: 'matheusmongarde/pega-oferta', stargazers_count: 9, forks_count: 1 }, { name: 'copia', full_name: 'matheusmongarde/copia', fork: true, stargazers_count: 900 }];
const cria = (responde, mais = {}) => { const g = new Map(); const idas = []; let hora = 1e6; const banco = { ler: (k) => g.get(k) ?? null, guardar: (k, v) => g.set(k, v) }; const c = criarComunidade(banco, { agora: () => hora, buscar: async (u, o) => { idas.push([u, o]); return responde(u, o); }, ...mais }); return { c, idas, anda: (ms) => { hora += ms; } }; };
const cru = (n, mais = {}) => ({ posicao: n, slug: `p-${n}`, name: `Projeto ${n} - o melhor`, description: 'x', score: 100 - n, logo_url: `https://mamaevireidev.com.br/midia/a-${n}.webp`, variacao: 0, ...mais });

test('estrelas: soma os projetos e, quando a loja tiver repositório, mostra as dela', async () => {
  const a = await cria(() => json(REPOS)).c.estrelas(); assert.deepEqual([a.daLoja, a.total, a.copias, a.projetos.map((p) => p.nome)], [false, 14, 3, ['Pega oferta', 'Garimpo']]);
  const b = await cria(() => json(REPOS), { repo: 'MatheusMongarde/Garimpo' }).c.estrelas(); assert.deepEqual([b.daLoja, b.total, b.url, b.projetos.length], [true, 5, 'https://github.com/matheusmongarde/garimpo', 1]);
});
test('estrelas: uma leitura a cada 5 minutos, por mais gente que olhe, e o último número fica se o GitHub cair', async () => {
  let cai = false; const x = cria(() => { if (cai) throw new Error('sem rede'); return json(REPOS); }); await Promise.all(Array.from({ length: 20 }, () => x.c.estrelas())); await x.c.estrelas(); assert.equal(x.idas.length, 1);
  cai = true; x.anda(6 * 6e4); assert.equal((await x.c.estrelas()).total, 14); await x.c.estrelas(); assert.equal(x.idas.length, 2, 'falhou: espera antes de insistir'); const nada = cria(() => json({ message: 'limite' }, 403)); assert.equal(await nada.c.estrelas(), null);
});
test('o que sai da loja não diz de quem ela é', async () => { const x = cria((u) => (u.includes('github') ? json(REPOS) : json({ podio: [], itens: [] }))); await x.c.estrelas(); await x.c.ranking(1); for (const [u, o] of x.idas) { assert.deepEqual(Object.keys(o.headers).sort(), ['accept', 'user-agent']); assert.equal(o.headers['user-agent'], 'loja'); assert.equal(o.redirect, 'error'); assert.match(u, /^https:\/\/(api\.github\.com|mamaevireidev\.com\.br)\//); } });
test('ranking: limpa o que vem de fora, respeita a página e diz quando não respondeu', async () => {
  const x = cria(() => json({ fechaEm: '2027-01-04T03:00:00.000Z', totalProdutos: 40, totalPaginas: 3, podio: [cru(1), cru(2), cru(3), cru(4)], itens: [cru(5, { logo_url: 'https://mau.com/x.webp' }), cru(6, { logo_url: 'https://mamaevireidev.com.br/midia/../segredo.webp', slug: '../../sair' }), cru(7, { logo_url: 'https://mamaevireidev.com.br/midia/x.svg', variacao: '<b>' }), { name: 'sem endereço' }, null] })); const r = await x.c.ranking('2');
  assert.match(x.idas[0][0], /pagina=2$/); assert.equal(r.podio.length, 3); assert.equal(r.podio[0].nome, 'Projeto 1'); assert.equal(r.podio[0].logo, 'a-1.webp'); assert.deepEqual(r.itens.map((p) => p.logo), [null, null, null]); assert.equal(r.itens[1].url, 'https://mamaevireidev.com.br/p/..%2F..%2Fsair'); assert.equal(r.itens[2].variacao, null);
  for (const p of ['-1', 'abc', '1e99', '1&escopo=tudo', undefined]) await x.c.ranking(p); assert.deepEqual([...new Set(x.idas.map(([u]) => u.split('pagina=')[1]))].sort(), ['1', '2', '500']); await assert.rejects(() => cria(() => json({}, 500)).c.ranking(1), { status: 502 });
});
test('imagem do ranking: só imagem, só do site e de tamanho normal', async () => {
  const img = (n, t = 'image/webp') => () => new Response(new Uint8Array(n), { headers: { 'content-type': t } }); const x = cria(img(10)); assert.deepEqual([(await x.c.logo('a.webp')).tipo, (await x.c.logo('a.webp')).corpo.length, x.idas.length], ['image/webp', 10, 1]);
  for (const n of ['../api/x.webp', 'a.svg', 'a.webp?x=1', 'a.html', 'http://mau.com/a.webp', '', 'constructor']) await assert.rejects(() => x.c.logo(n), { status: 404 }); assert.equal(x.idas.length, 1); await assert.rejects(() => cria(img(10, 'text/html')).c.logo('a.webp'), { status: 404 }); await assert.rejects(() => cria(img(2 * 1024 * 1024)).c.logo('a.webp'), { status: 404 });
});
test('todo cargo vê o ranking e as atualizações, mas só o dono troca a versão', () => {
  const c = { areas: {}, extras: [] }; for (const u of ['/estrelas', '/ranking', '/ranking/logo/a.webp']) assert.ok(podeIr(c, 'GET', u), u); for (const [m, u] of [['GET', '/estrelas-x'], ['GET', '/notas/ranking'], ['GET', '/clientes/ranking'], ['POST', '/ranking'], ['POST', '/versao/atualizar'], ['POST', '/versao/procurar'], ['GET', '/versao']]) assert.ok(!podeIr(c, m, u), `${m} ${u}`);
});
test('a lista do que mudou começa pela versão que está instalada', () => { const ler = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8')); assert.equal(ler('../compartilhado/novidades.json')[0].versao, ler('../package.json').version); });
