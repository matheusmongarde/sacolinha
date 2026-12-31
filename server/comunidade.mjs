import { Aviso } from './erro.mjs';

/** Quem fez a loja, no GitHub, e o ranking semanal de projetos. As duas leituras são públicas e nada da loja vai junto. */
const DONO = 'matheusmongarde'; const SITE = 'https://mamaevireidev.com.br'; const NOMES = { zapflow: 'ZapFlow', pomboflow: 'PomboFlow' };
const bonito = (n) => NOMES[n] ?? n.replaceAll('-', ' ').replace(/^./, (x) => x.toUpperCase());
const TIPOS = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' }; const LOGO = /^[\w-]{1,80}\.(webp|png|jpe?g)$/; const PESO = 1024 * 1024;

export function criarComunidade(banco, { buscar = fetch, agora = Date.now, repo = null }) {
  const pede = (url, accept) => buscar(url, { headers: { accept, 'user-agent': 'loja' }, redirect: 'error', signal: AbortSignal.timeout(8e3) });
  /** Guarda por um tempo, junta quem pede ao mesmo tempo e, se a leitura falhar, fica com a última que deu certo. */
  const guarda = (vale, f) => { const g = new Map(); return (k = '') => { const x = g.get(k) ?? { em: -Infinity, dado: null, indo: null }; g.set(k, x); if (x.indo) return x.indo; if (agora() - x.em < (x.falhou ? Math.min(vale, 6e4) : vale)) return Promise.resolve(x.dado); x.indo = f(k).then((d) => { x.dado = d; x.falhou = false; }, () => { x.falhou = true; }).then(() => { x.em = agora(); x.indo = null; if (g.size > 60) g.delete(g.keys().next().value); return x.dado; }); return x.indo; }; };

  // Sem chave, o GitHub deixa 60 leituras por hora: uma a cada 5 minutos traz todos os projetos de uma vez.
  const doGithub = guarda(5 * 6e4, async () => {
    const r = await pede(`https://api.github.com/users/${DONO}/repos?per_page=100&type=owner`, 'application/vnd.github+json'); if (!r.ok) throw new Error(`GitHub ${r.status}`); const l = await r.json(); if (!Array.isArray(l)) throw new Error('GitHub');
    const projetos = l.filter((p) => !p.fork && !p.private && p.name !== DONO).map((p) => ({ id: String(p.full_name).toLowerCase(), nome: bonito(String(p.name)), estrelas: Number(p.stargazers_count) || 0, copias: Number(p.forks_count) || 0, url: `https://github.com/${DONO}/${encodeURIComponent(p.name)}` })).sort((a, b) => b.estrelas - a.estrelas);
    const eu = projetos.find((p) => p.id === repo?.toLowerCase()); const soma = (k) => projetos.reduce((s, p) => s + p[k], 0);
    const d = { daLoja: Boolean(eu), total: eu ? eu.estrelas : soma('estrelas'), copias: eu ? eu.copias : soma('copias'), url: eu?.url ?? `https://github.com/${DONO}`, projetos: projetos.filter((p) => p !== eu && p.estrelas > 0).slice(0, 5).map(({ nome, estrelas, url }) => ({ nome, estrelas, url })) }; banco.guardar('estrelas', d); return d;
  });

  const projeto = (c) => { if (!c?.slug || !c.name) return null; const logo = String(c.logo_url ?? '').startsWith(`${SITE}/midia/`) ? String(c.logo_url).slice(`${SITE}/midia/`.length) : ''; return { posicao: Number(c.posicao) || 0, nome: String(c.name).split(/[:|–—]\s|\s-\s/)[0].trim().slice(0, 60), descricao: String(c.description ?? '').slice(0, 180), pontos: Number(c.score) || 0, logo: LOGO.test(logo) ? logo : null, url: `${SITE}/p/${encodeURIComponent(c.slug)}`, variacao: c.variacao === 'novo' || typeof c.variacao === 'number' ? c.variacao : null }; };
  const doRanking = guarda(6e4, async (n) => {
    const r = await pede(`${SITE}/api/ranking?escopo=semana&pagina=${n}`, 'application/json'); if (!r.ok) throw new Error(`Ranking ${r.status}`); const d = await r.json(); const lista = (x) => (Array.isArray(x) ? x : []).map(projeto).filter(Boolean);
    const fecha = Date.parse(d.fechaEm); return { fecha: Number.isFinite(fecha) ? fecha : null, total: Number(d.totalProdutos) || 0, pagina: Number(d.pagina) || 1, paginas: Number(d.totalPaginas) || 1, podio: lista(d.podio).slice(0, 3), itens: lista(d.itens).slice(0, 50) };
  });

  const logos = new Map(); let peso = 0;
  return {
    estrelas: async () => (await doGithub()) ?? banco.ler('estrelas'),
    async ranking(pagina) { const d = await doRanking(Math.min(500, Math.max(1, Math.trunc(Number(pagina)) || 1))); if (!d) throw new Aviso('O ranking não respondeu agora. Eu tento de novo em um minuto.', 502); return d; },
    /** A imagem passa pela loja: o navegador da equipe não fala com site de fora. */
    async logo(nome) {
      const tipo = TIPOS[LOGO.exec(nome)?.[1]]; if (!tipo) throw new Aviso('Essa imagem não existe.', 404); const g = logos.get(nome); if (g) return g;
      const r = await pede(`${SITE}/midia/${nome}`, tipo).catch(() => null); if (!r?.ok || !String(r.headers.get('content-type')).startsWith('image/') || Number(r.headers.get('content-length')) > PESO) throw new Aviso('Essa imagem não abriu.', 404);
      const partes = []; let n = 0; for await (const b of r.body) { n += b.length; if (n > PESO) throw new Aviso('Essa imagem não abriu.', 404); partes.push(b); }
      const x = { tipo, corpo: Buffer.concat(partes) }; logos.set(nome, x); peso += n; while (peso > 24 * PESO) { const [k, v] = logos.entries().next().value; logos.delete(k); peso -= v.corpo.length; } return x;
    },
  };
}
