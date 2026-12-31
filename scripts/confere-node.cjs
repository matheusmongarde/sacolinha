// A loja usa o SQLite que já vem dentro do Node, e ele só existe a partir do 22.13.
var p = process.versions.node.split('.').map(Number);
if (p[0] < 22 || (p[0] === 22 && p[1] < 13)) {
  console.error('\n  O Node ' + process.versions.node + ' é antigo para esta loja.\n  Baixe a versão LTS em https://nodejs.org, abra o terminal de novo e repita o comando.\n');
  process.exit(1);
}
