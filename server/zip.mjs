import { crc32, deflateRawSync } from 'node:zlib';

/** Um .zip na memória: lista de [nome, conteúdo]. */
export function compactar(lista) {
  const partes = []; const indice = []; let onde = 0;
  for (const [nome, conteudo] of lista) {
    const n = Buffer.from(nome); const cru = Buffer.from(conteudo); const d = deflateRawSync(cru); const c = Buffer.alloc(26); c.writeUInt16LE(20, 0); c.writeUInt16LE(0x800, 2); c.writeUInt16LE(8, 4); c.writeUInt16LE(33, 8); c.writeUInt32LE(crc32(cru), 10); c.writeUInt32LE(d.length, 14); c.writeUInt32LE(cru.length, 18); c.writeUInt16LE(n.length, 22);
    partes.push(Buffer.from('PK\x03\x04', 'latin1'), c, n, d); const fim = Buffer.alloc(14); fim.writeUInt32LE(onde, 10); indice.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), c, fim, n); onde += 30 + n.length + d.length;
  }
  const i = Buffer.concat(indice); const f = Buffer.alloc(22); f.write('PK\x05\x06', 'latin1'); f.writeUInt16LE(lista.length, 8); f.writeUInt16LE(lista.length, 10); f.writeUInt32LE(i.length, 12); f.writeUInt32LE(onde, 16); return Buffer.concat([...partes, i, f]);
}
