// Faz o papel do modelo nos testes: metade da foto é produto. Uma foto que começa com 255 derruba o processo.
process.on('message', ({ rgb }) => { if (rgb[0] === 255) process.exit(9); const alfa = new Uint8Array(1024 * 1024); alfa.fill(255, 0, 1024 * 512); process.send({ alfa }); });
process.on('disconnect', () => process.exit(0));
