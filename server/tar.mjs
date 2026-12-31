import path from 'node:path';
/** No Windows vale o tar que vem com ele: o do Git, quando aparece antes, lê "C:" como o nome de outro computador. */
export const TAR = process.platform === 'win32' ? path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
