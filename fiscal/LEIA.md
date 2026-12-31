# Nota fiscal

A loja fala direto com a Sefaz usando o [nfephp](https://github.com/nfephp-org), que é gratuito e de código aberto. `nota.php` é a ponte entre ele e a loja.

Os pacotes ficam em `vendor`, sem alteração no código. Só saíram as partes que a loja não usa (outros documentos e versões antigas do leiaute).

| Pacote | Versão | Licença |
| --- | --- | --- |
| nfephp-org/sped-nfe | 5.2.14 | MIT, LGPL ou GPL |
| nfephp-org/sped-common | 5.1.19 | MIT, LGPL ou GPL |
| nfephp-org/sped-da | 1.2.1 | MIT, LGPL ou GPL |
| nfephp-org/sped-gtin | 1.1.2 | MIT, LGPL ou GPL |
| justinrainbow/json-schema | 5.3.4 | MIT |
| psr/log | 3.0.2 | MIT |
| tecnickcom/tc-lib-barcode | 1.18.5 | LGPL 3 |
| tecnickcom/tc-lib-color | 1.14.39 | LGPL 3 |

`cadeado.php` faz o nfephp conferir o certificado do servidor da Sefaz antes de mandar a nota. As autoridades aceitas são as que vêm no Node e as de `raizes.pem`: as raízes da ICP-Brasil que ainda valem, do pacote oficial do ITI, e a Root YR, da Let's Encrypt. Um estado trocou de autoridade e a nota não sai? Junte a raiz nova, em formato PEM, no fim de `raizes.pem`.

O leiaute em uso é o `PL_010i`. Quando a Receita mudar, atualize os pacotes e a constante `ESQUEMA` em `nota.php`.
