// Roda numa moldura separada, só depois que a pessoa aceitou. Quem mede enxerga este endereço, montado pela loja,
// e nunca o da página do pedido ou da conta, que tem coisa só do cliente.
(() => {
  // Quem mede vem do que a loja conectou, escrito pelo servidor. Se viesse do endereço, um link trocaria o código da loja pelo de outra pessoa.
  if (window.parent === window) return; const { ga, fb, tt } = document.currentScript.dataset;
  const q = new URLSearchParams(window.location.search); const deFora = q.get('de') || ''; const w = window;
  const traz = (src) => { const s = document.createElement('script'); s.async = true; s.src = src; document.head.appendChild(s); };
  if (ga) { w.dataLayer = w.dataLayer || []; w.gtag = function gtag() { w.dataLayer.push(arguments); }; w.gtag('js', new Date()); w.gtag('config', ga, { send_page_view: false, page_referrer: deFora }); traz(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga)}`); }
  if (fb) {
    const n = function fbq() { if (n.callMethod) n.callMethod.apply(n, arguments); else n.queue.push(arguments); }; w.fbq = n; w._fbq = n; n.push = n; n.loaded = true; n.version = '2.0'; n.queue = []; n.disablePushState = true;
    traz('https://connect.facebook.net/en_US/fbevents.js'); w.fbq('set', 'autoConfig', false, fb); w.fbq('init', fb);
  }
  if (tt) {
    w.TiktokAnalyticsObject = 'ttq'; const t = w.ttq = w.ttq || []; t.methods = ['page', 'track', 'identify', 'instances', 'debug', 'on', 'off', 'once', 'ready', 'alias', 'group', 'enableCookie', 'disableCookie', 'holdConsent', 'revokeConsent', 'grantConsent'];
    t.setAndDefer = (o, m) => { o[m] = function adia() { o.push([m].concat(Array.prototype.slice.call(arguments, 0))); }; }; t.methods.forEach((m) => t.setAndDefer(t, m)); t.instance = (id) => { const e = t._i[id] || []; t.methods.forEach((m) => t.setAndDefer(e, m)); return e; };
    const u = 'https://analytics.tiktok.com/i18n/pixel/events.js'; t._i = {}; t._i[tt] = []; t._i[tt]._u = u; t._t = {}; t._t[tt] = +new Date(); t._o = {}; t._o[tt] = {}; traz(`${u}?sdkid=${encodeURIComponent(tt)}&lib=ttq`);
  }
  const FB = { produto: 'ViewContent', sacola: 'AddToCart', fechar: 'InitiateCheckout', compra: 'Purchase' }; const GA = { produto: 'view_item', sacola: 'add_to_cart', fechar: 'begin_checkout', compra: 'purchase' }; const TT = { produto: 'ViewContent', sacola: 'AddToCart', fechar: 'InitiateCheckout', compra: 'CompletePayment' };
  // A chegada leva junto de qual anúncio a pessoa veio; as páginas seguintes, não.
  const anuncio = new URLSearchParams([...q].filter(([k]) => /^utm_|clid$|braid$/.test(k))).toString(); let primeira = true;
  window.addEventListener('message', (e) => {
    if (e.origin !== window.location.origin || e.source !== window.parent || !e.data || !e.data.medir) return; const { oque, pagina, titulo, itens = [], valor = 0, pedido } = e.data.medir;
    const url = window.location.origin + pagina + (primeira && anuncio ? `${pagina.includes('?') ? '&' : '?'}${anuncio}` : ''); primeira = false; q.set('pagina', pagina); window.history.replaceState(null, '', `/medir?${q}`); const total = valor / 100; const onde = { page_location: url, page_title: titulo };
    if (oque === 'pagina') { if (ga) w.gtag('event', 'page_view', onde); if (fb) w.fbq('track', 'PageView'); if (tt) w.ttq.page(); return; }
    if (ga) w.gtag('event', GA[oque], { ...onde, currency: 'BRL', value: total, ...(pedido ? { transaction_id: pedido } : {}), items: itens.map((i) => ({ item_id: i.id, item_name: i.nome, item_variant: i.opcao || undefined, price: i.preco / 100, quantity: i.quantidade })) });
    if (fb) w.fbq('track', FB[oque], { currency: 'BRL', value: total, content_type: 'product', content_ids: itens.map((i) => i.id), contents: itens.map((i) => ({ id: i.id, quantity: i.quantidade })) }, pedido ? { eventID: `pedido-${pedido}` } : undefined);
    if (tt) w.ttq.track(TT[oque], { currency: 'BRL', value: total, contents: itens.map((i) => ({ content_id: i.id, content_type: 'product', content_name: i.nome, quantity: i.quantidade, price: i.preco / 100 })) }, pedido ? { event_id: `pedido-${pedido}` } : undefined);
  });
  window.parent.postMessage({ medidor: true }, window.location.origin);
})();
