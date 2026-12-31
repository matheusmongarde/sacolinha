import net from 'node:net';
/** Um servidor de e-mail em miniatura: aceita a senha "certa" e guarda o que chegou. */
export async function correioFalso() {
  const c = { cartas: [], recusar: false, fora: false };
  const srv = net.createServer((s) => {
    if (c.fora) { s.destroy(); return; } let buf = ''; let dados = null; let carta = {}; s.on('error', () => {}); s.write('220 correio\r\n');
    s.on('data', (d) => {
      buf += d.toString('utf8'); let i;
      while ((i = buf.indexOf('\r\n')) >= 0) {
        const l = buf.slice(0, i); buf = buf.slice(i + 2);
        if (dados !== null) { if (l === '.') { carta.corpo = dados; c.cartas.push(ler(carta)); dados = null; carta = {}; s.write('250 ok\r\n'); } else dados += `${l.replace(/^\.\./, '.')}\r\n`; continue; }
        const v = l.toUpperCase();
        if (v.startsWith('EHLO')) s.write('250-correio\r\n250 AUTH PLAIN\r\n');
        else if (v.startsWith('AUTH PLAIN')) s.write(Buffer.from(l.slice(11), 'base64').toString().endsWith('\0certa') ? '235 ok\r\n' : '535 nao\r\n');
        else if (v.startsWith('RCPT')) { if (c.recusar) s.write('550 nao existe\r\n'); else { carta.para = l.match(/<(.+)>/)[1]; s.write('250 ok\r\n'); } }
        else if (v === 'DATA') { dados = ''; s.write('354 vai\r\n'); } else if (v === 'QUIT') { s.end('221 tchau\r\n'); } else s.write('250 ok\r\n');
      }
    });
  });
  await new Promise((ok) => { srv.listen(0, '127.0.0.1', ok); }); c.porta = String(srv.address().port); c.fechar = () => srv.close(); return c;
}
const qp = (t) => Buffer.from(t.replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1').toString('utf8');
function ler({ para, corpo }) {
  const cab = corpo.slice(0, corpo.indexOf('\r\n\r\n')).replace(/\r\n[ \t]+/g, ' ');
  const assunto = (cab.match(/^Subject: (.*)$/m)?.[1] ?? '').replace(/\?=\s+=\?/g, '?==?').replace(/=\?UTF-8\?([QB])\?(.*?)\?=/gi, (_, m, t) => (m.toUpperCase() === 'B' ? Buffer.from(t, 'base64').toString() : qp(t.replace(/_/g, ' '))));
  const partes = corpo.split(/\r\n--[^\r\n]+/).map((p) => { const i = p.indexOf('\r\n\r\n'); const t = p.slice(i + 4); return /base64/i.test(p.slice(0, i)) ? Buffer.from(t, 'base64').toString() : qp(t); });
  return { para, assunto, de: cab.match(/^From: (.*)$/m)?.[1], tudo: partes.join('\n') };
}
