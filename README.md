<div align="center">

<img src="public/sacolinha.svg" width="84" alt="">

# Sacolinha

**A loja virtual inteira: vitrine, pagamento, entrega, clube e painel. Sua, no seu computador ou no seu servidor.**

Solte a foto do celular, o fundo some e o produto está à venda. Grátis, de código aberto e sem mensalidade.

[![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-22c55e?style=flat-square)](LICENSE)
[![Node 22.13+](https://img.shields.io/badge/node-22.13%2B-3b82f6?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org)
[![React 19](https://img.shields.io/badge/react-19-4f46e5?style=flat-square&logo=react&logoColor=white)](https://react.dev)
[![SQLite](https://img.shields.io/badge/banco-SQLite-0f80cc?style=flat-square&logo=sqlite&logoColor=white)](#seus-dados)
[![Testes](https://img.shields.io/badge/testes-257-f0654a?style=flat-square)](testes)

<br>

<a href="#instalar"><img src="https://img.shields.io/badge/Instalar-15171c?style=for-the-badge" alt="Instalar" height="44"></a>
&nbsp;
<a href="#testar-antes-de-usar"><img src="https://img.shields.io/badge/Testar%20com%20uma%20loja%20cheia-f0654a?style=for-the-badge" alt="Testar com uma loja cheia" height="44"></a>
&nbsp;
<a href="#vídeo"><img src="https://img.shields.io/badge/Ver%20o%20v%C3%ADdeo-ff0033?style=for-the-badge&logo=youtube&logoColor=white" alt="Ver o vídeo" height="44"></a>

<br><br>

<img src=".github/imagens/capa.jpg" alt="A loja no computador, o painel no modo escuro e a loja no celular" width="100%">

</div>

## A foto entra, a loja se monta

<img src=".github/imagens/cadastro.gif" alt="A foto de um urso de pelúcia entra no cadastro, o fundo some e a cor da loja muda para combinar com ele" width="100%">

Foto do celular, em cima da mesa mesmo. O fundo sai no seu computador, sem mandar a foto para nenhum site, e a cor da página nasce do produto. Na animação acima, a espera foi cortada: [veja o tempo de verdade](#tirar-fundo).

<!-- VIDEO:INICIO -->
## Vídeo

<a href="https://youtu.be/T35ZBU4kiEo"><img src=".github/imagens/video.jpg" alt="Assistir no YouTube: Sacolinha, o sistema grátis pra criar sua loja virtual" width="100%"></a>

São 20 minutos, da instalação até a loja por dentro. Vá direto ao que interessa:

[Baixar e instalar](https://youtu.be/T35ZBU4kiEo?t=85) · [Loja de teste](https://youtu.be/T35ZBU4kiEo?t=225) · [Painel](https://youtu.be/T35ZBU4kiEo?t=249) · [Produto sem fundo](https://youtu.be/T35ZBU4kiEo?t=315) · [Página da loja](https://youtu.be/T35ZBU4kiEo?t=474) · [Conexões](https://youtu.be/T35ZBU4kiEo?t=580) · [Segurança](https://youtu.be/T35ZBU4kiEo?t=864)
<!-- VIDEO:FIM -->

## Instalar

### Windows

1. [**Baixe o projeto**](https://github.com/matheusmongarde/sacolinha/archive/refs/heads/main.zip) e extraia a pasta. Não abra de dentro do ZIP.
2. Dê dois cliques em `abrir-no-windows.bat`.
3. O painel abre sozinho no navegador.

Ele baixa o que faltar, até o Node, e monta a loja. Na primeira vez leva alguns minutos. Se aparecer "O Windows protegeu o computador", clique em **Mais informações** e **Executar assim mesmo**. Para usar outro dia, abra o mesmo arquivo.

### Mac e Linux

Precisa do [Node](https://nodejs.org) 22.13 ou mais novo.

```bash
git clone https://github.com/matheusmongarde/sacolinha.git
cd sacolinha
npm install
npm run build
npm start
```

O terminal mostra o link do painel com um código. Abra por ele: sem o código, ninguém vira dono no seu lugar.

> Quer vender para valer? Veja [Pôr na internet](#pôr-na-internet).

## Testar antes de usar

Na primeira tela, aperte **Testar a loja antes de usar**. Em poucos segundos você entra numa loja inteira funcionando: uns mil pedidos, clientes, trocas, clube, campanhas, notas, avaliações e uma equipe conversando. Tudo é inventado, e nenhum e-mail ou telefone dali existe.

Pode mexer em tudo. Compre pela loja, no celular também, e veja o pedido cair no painel: o pagamento, o frete e a nota são de demonstração, e nada é cobrado. Em Produtos, Tirar fundo, já tem fotos prontas para experimentar.

Quando quiser a sua, aperte **Criar a minha**, no alto do painel. A loja de teste é apagada e a sua começa limpa.

## Telas

<img src=".github/imagens/claro-escuro.jpg" alt="O painel Hoje, metade claro e metade escuro" width="100%">

| Pedidos | Dinheiro |
| --- | --- |
| <img src=".github/imagens/pedidos.jpg" alt="Pedidos: o caminho de cada um, de falta pagar até trocas"> | <img src=".github/imagens/dinheiro.jpg" alt="Dinheiro: quanto vendeu, quanto sobrou e onde dá para ganhar mais"> |
| **Clientes** | **Clube** |
| <img src=".github/imagens/clientes.jpg" alt="Clientes: quem já deveria ter voltado e a mensagem pronta"> | <img src=".github/imagens/clube.jpg" alt="Clube: mensalidades, benefícios e quem participa"> |
| **Tirar fundo** | **Página da loja** |
| <img src=".github/imagens/fundo.jpg" alt="Tirar fundo: uma fila de fotos sendo recortadas"> | <img src=".github/imagens/pagina.jpg" alt="Página da loja: edição com a prévia do lado"> |
| **Promoções** | **Produto na loja** |
| <img src=".github/imagens/promocoes.jpg" alt="Promoções: cupons e quanto cada um vendeu"> | <img src=".github/imagens/produto.jpg" alt="Página do produto, com parcelas, Pix e frete"> |

<img src=".github/imagens/celular.jpg" alt="Três celulares: a página do produto, a abertura da loja e o painel" width="100%">

As pessoas e as vendas das imagens são inventadas.

## O que já faz

São 12 tipos de loja prontos: calçados, suplementos, móveis, sexy shop, eletrônicos, doces, relógios, brinquedos, roupas, beleza, pet e outro. Ela já nasce cheia, com produtos de exemplo do tipo escolhido, e dá para apagar todos de uma vez.

<details open>
<summary><b>Vender</b></summary>

- **Loja:** destaques, coleções, busca, favoritos, sacola, cupom e atalhos no celular. As cores saem da foto de cada produto.
- **Pagamento:** conecte o Mercado Pago ou a Stripe em Configurações, Conexões. O Pix confirma sozinho, o cartão parcela pelo Mercado Pago e o dinheiro volta em um botão, inteiro ou em parte. Também dá para aceitar pagar ao receber.
- **Clube:** uma assinatura por mês com o nome e o preço que você escolher. Quem entra paga menos nos produtos, ganha frete grátis nas regras que você definir e pode comprar lançamentos antes de todo mundo. A pessoa pula um ou dois meses, troca o cartão e cancela sozinha, e nos primeiros 7 dias recebe a mensalidade de volta. O benefício só vale pelo mês pago. No painel, a tela mostra quanto o clube traria e custaria com as suas vendas dos últimos 90 dias. Precisa do Mercado Pago ou da Stripe, e do e-mail conectado. Sem isso, você vê tudo em demonstração.
- **Campanhas:** escolha o dia e a hora de começar e de terminar. Os preços, a faixa com contagem e as cores mudam sozinhos e voltam ao normal no fim. Você vê a loja vestida de campanha antes de todo mundo.
- **Compre junto:** monte conjuntos de 2 a 5 produtos com desconto em porcentagem ou em reais. O desconto aparece na página de cada produto e entra sozinho na sacola. O painel sugere pares que seus clientes já compraram juntos.
- **Crédito na loja:** vale um código, serve com ou sem conta e pode ter um bônus para quem prefere crédito em vez de dinheiro. O que sobra fica para a próxima compra.
- **Sacola esquecida:** quem escreve o e-mail e sai sem comprar recebe um lembrete com a sacola montada, e outro no dia seguinte, com cupom se você quiser. A pessoa para de receber em um clique. O painel mostra quanto voltou.
- **Avise-me quando chegar:** no tamanho ou na cor que acabou, o cliente deixa o e-mail. Quando o estoque volta, a loja avisa sozinha, na ordem de quem pediu. No Estoque você vê quantas pessoas esperam cada um.
- **Avaliações com foto:** depois que o pedido chega, a loja pergunta o que a pessoa achou. Só quem comprou avalia. Você publica, responde ou tira, e pode dar um crédito para quem manda foto, qualquer que seja a nota.
- **Arte para post:** a imagem do feed e a do story saem prontas, com a foto, a letra e as cores da sua loja, e o texto com o link do produto.
</details>

<details>
<summary><b>Entregar</b></summary>

<img src=".github/imagens/mapa.jpg" alt="Página do pedido: o mapa do Brasil com a cidade onde o pacote está" width="100%">

- **Rastreio no mapa:** o cliente vê as cidades por onde o pacote passou, o último lugar e o que falta. A postagem e a entrega entram sozinhas pelo Melhor Envio, e você escreve os outros passos à mão. Se o pacote travar, marque o motivo e o pedido sobe para o topo da fila.
- **Frete:** conecte o Melhor Envio em Configurações, Conexões, e diga de onde você envia em Entrega. O cliente escreve o CEP no produto e vê preço e prazo dos Correios e das transportadoras. Suas entregas próprias continuam valendo, e cada uma pode atender só alguns CEPs.
- **Frete grátis:** crie quantas regras quiser, por valor, estado, produto ou primeira compra, com limite de quanto a loja paga. Antes de salvar, a tela mostra quanto a regra teria custado nas suas vendas dos últimos 90 dias.
- **Dia da entrega:** o cliente vê "Chega até sexta, 2 de janeiro" no produto, no fechamento e no pedido. A conta usa o prazo da entrega, os dias que cada produto pede para ficar pronto, a hora em que a loja fecha, os feriados nacionais e o seu recesso. Em Pedidos, quem precisa sair primeiro aparece no topo.
- **Etiquetas:** em Pedidos, Enviar, compre e imprima as etiquetas de vários pedidos de uma vez, com a lista do que pegar no estoque. A etiqueta sai do saldo da sua carteira no Melhor Envio.
- **Como você prepara:** em Configurações, Pedidos, escolha se a loja separa, embala e envia em três passos, em dois ou de uma vez.
- **Quando algo dá errado:** faltou produto na hora de separar? Devolva o dinheiro, dê crédito, mande outro no lugar ou espere chegar, e a mensagem para o cliente sai pronta. Pacote travou ou voltou? Marque o motivo e ele vai para o topo.
- **Trocas e devoluções:** o cliente pede na página do pedido, com foto quando é defeito, e escolhe outro tamanho ou cor, o dinheiro de volta ou crédito na loja. Você aprova, manda a etiqueta de volta dos Correios pelo Melhor Envio (ou combina outro jeito), confere o que chegou e termina em um botão. O estoque, o dinheiro e o pedido novo se acertam sozinhos.
- **Cancelar sozinho:** antes de o pedido sair, o cliente cancela pela página dele e o dinheiro volta. Dá para desligar.
</details>

<details>
<summary><b>Cuidar do negócio</b></summary>

- **Hoje:** tudo que está esperando você, em ordem de urgência, e as vendas do período.
- **Pedidos:** um caminho só, de falta pagar até trocas, com quantos tem e quantos atrasaram em cada passo. Venda feita fora do site entra à mão, no mesmo estoque.
- **Estoque:** previsão de quando acaba e pedido de compra pronto para copiar.
- **Clientes:** o que cada um já comprou, trocou e avaliou, e quem já deveria ter voltado.
- **Lucro por venda:** cada pedido mostra o que sobrou depois do custo, da taxa do pagamento, da entrega, da embalagem e do imposto. Quando falta um custo, ela diz qual. Nas Análises, dá para ver para onde foi o dinheiro.
- **Equipe e cargos:** chame quem trabalha com você e diga, parte por parte, se a pessoa não vê, só vê ou mexe. Valores, lucro, contato do cliente e devolução de dinheiro têm permissão separada. Já vêm quatro cargos prontos (Atendimento, Separação, Financeiro e Catálogo), e "Ver como" mostra o painel pelos olhos de cada um. O pedido guarda quem fez cada passo.
- **Conversas, calendário e mural:** a equipe se fala e se organiza dentro do painel.
- **Área do cliente:** a pessoa entra com um código que chega por e-mail, sem senha. Lá ela acompanha os pedidos, compra de novo e guarda os endereços. Só aparece com o e-mail conectado; antes disso, só você vê, com o painel logado.
- **Privacidade:** o texto é escrito pela loja, só com o que está ligado nela, e você pode trocar pelo seu.
</details>

<details>
<summary><b>Nota fiscal, direto na Sefaz</b></summary>

A loja emite direto na Sefaz do seu estado, com o [nfephp](https://github.com/nfephp-org), sem mensalidade e sem empresa no meio. Você precisa do certificado digital A1 da empresa (arquivo .pfx ou .p12), da inscrição estadual e da empresa liberada para emitir NF-e. Envie o certificado em Configurações, Conexões, e preencha a parte fiscal com o seu contador.

A nota sai quando o pedido é pago, quando ele sai ou só quando você mandar. A loja também faz a nota da devolução, o cancelamento, a carta de correção, o PDF e um arquivo por mês com todos os XMLs para o contador. Se a Sefaz cair, a nota espera e sai depois, sem duplicar. Atende Simples Nacional e MEI. Já emitia em outro programa? Use outra série ou diga o número da próxima nota.

Quem assina a nota é o PHP (8.1 ou mais novo), que precisa estar no computador da loja. No servidor, o `instalar.sh` já põe. No Mac, o jeito mais rápido é o PHP pronto num arquivo só: baixe em [static-php.dev](https://dl.static-php.dev/static-php-cli/common/) o `cli-macos` do seu processador (`aarch64` nos Macs com chip Apple, `x86_64` nos Intel), abra o `.tar.gz` e ponha o arquivo `php` numa pasta `.php` dentro da loja. `brew install php` também serve. No Ubuntu: `sudo apt install php-cli php-curl php-gd php-mbstring php-soap php-xml`. No Windows, baixe em [windows.php.net](https://windows.php.net/download), ligue `curl`, `gd`, `mbstring`, `openssl` e `soap` no `php.ini` e ponha a pasta inteira do PHP com o nome `.php` dentro da loja. Sem o PHP, o resto da loja funciona normalmente.

A loja só manda a nota depois de conferir que é mesmo a Sefaz do outro lado. Se aparecer que ela não conseguiu confirmar, o seu estado pode ter trocado de autoridade: `fiscal/LEIA.md` mostra como juntar a nova.

O certificado está num formato antigo e não abriu? Converta e envie o novo. O arquivo `meio.pem` guarda a sua chave sem senha: apague no fim.

```
openssl pkcs12 -legacy -in antigo.pfx -out meio.pem -nodes
openssl pkcs12 -export -in meio.pem -out novo.pfx
rm meio.pem
```
</details>

## Tirar fundo

Roda no computador onde a loja está. A foto não vai para nenhum site e não tem mensalidade. Na primeira vez a loja baixa o modelo (uns 200 MB) e guarda em `dados/modelos`.

| Memória | O que roda | Tempo por foto |
| --- | --- | --- |
| 12 GB ou mais | O modelo forte, que acerta alça, pelo e fundo bagunçado. Usa até 6 GB enquanto trabalha | uns 20 segundos |
| De 2 a 12 GB | O modelo leve. Usa cerca de 1 GB | uns 2 segundos |
| Menos que isso | Só pela cor do fundo: peça um fundo liso | na hora |

A memória é devolvida um minuto e meio depois da última foto. Para escolher na mão: `RECORTE=forte`, `RECORTE=leve` ou `RECORTE=nao` antes do `npm start`.

Num servidor Linux, instale com `ONNXRUNTIME_NODE_INSTALL=skip npm install`: assim ele não baixa o pacote de placa de vídeo, que a loja não usa.

## Conexões

Nenhuma é obrigatória. Sem conexão, você logado vê tudo em demonstração: pagamento, frete e até o pacote andando no mapa.

| Conexão | Para quê |
| --- | --- |
| Mercado Pago | Pix e cartão parcelado |
| Stripe | Cartão, até de fora do Brasil |
| Melhor Envio | Preço, prazo, etiqueta e rastreio dos Correios e das transportadoras |
| Sefaz | Nota fiscal, sem mensalidade |
| Gmail, outro e-mail ou Resend | Avisar o cliente a cada passo do pedido |
| Google Shopping e Instagram | Seus produtos na busca e na loja deles, com preço e estoque de agora |
| Google Analytics, Meta e TikTok | Medir, só com quem aceitou |
| [ZapFlow](https://github.com/matheusmongarde/zapflow) **(em breve)** | Cliente e pedido dentro do seu WhatsApp |
| [PomboFlow](https://github.com/matheusmongarde/pomboflow) **(em breve)** | E-mails da loja e lista de quem comprou |

O passo a passo de cada uma está no painel, em **Configurações, Conexões**. ZapFlow e PomboFlow já podem ser usados sozinhos; a versão deles que conversa com a loja ainda vai sair.

> As chaves ficam cifradas no seu computador. As taxas de pagamento e o frete são cobrados por cada empresa, direto na sua conta.

## Pôr na internet

Você precisa de um servidor com Ubuntu ou Debian (2 GB de memória é o ideal) e de um domínio apontando para ele. Coloque a pasta do projeto no servidor e, dentro dela:

```
sudo bash instalar.sh
```

Ele pergunta o domínio, instala o Node e o Caddy, põe o cadeado (HTTPS), liga a loja e deixa ela ligar sozinha quando o servidor reiniciar. No fim, mostra o link do painel. Dá para rodar de novo quando quiser, sem perder nada.

Se o servidor já tem Nginx, ele não mexe nos seus sites: liga a loja e você aponta o domínio para a porta 4280, com isto:

```
proxy_pass http://127.0.0.1:4280;
proxy_set_header Host $host;
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
proxy_set_header X-Forwarded-Proto $scheme;
client_max_body_size 12m;
proxy_read_timeout 200s;
```

Prefere Docker? Vem com tudo dentro, até o PHP da nota:

```
docker build -t loja .
docker run -d --name loja --restart unless-stopped -p 127.0.0.1:4280:4280 -e PROXY=uniquelocal -v loja-dados:/loja/dados loja
```

Assim a loja só abre neste servidor, e quem mostra ela na internet é o Nginx ou o Caddy, com cadeado: aponte para a porta 4280, como acima. Não tire o `127.0.0.1`: sem ele, a porta fica aberta sem cadeado, e senha e CPF viajam à mostra. `PROXY` diz de quem a loja aceita o endereço de quem compra; use só com alguém na frente dela.

O código para criar a sua conta aparece em `docker logs loja`. Para atualizar, baixe o projeto novo e repita os dois comandos, depois de `docker rm -f loja`.

Para trocar a porta: `PORTA=8080 npm start`, ou `sudo PORTA=8080 bash instalar.sh` no servidor.

## Atualizar

No menu, em Atualizações. A loja procura versão nova uma vez por dia. Você lê o que mudou e aperta um botão: ela baixa e monta a versão nova sem parar de vender, troca em alguns segundos e, se a nova não abrir no seu computador, volta sozinha para a de antes.

Mexeu no código? A atualização põe os arquivos novos no lugar. Os de antes ficam em `.atualizacao/anterior`.

A versão vem do repositório escrito em `repository`, no `package.json` (`github:dono/nome`). Se você fez um fork, troque pelo seu: cada versão publicada em Releases, com o mesmo número do `package.json`, aparece no painel.

## Seus dados

Tudo fica na pasta `dados`: produtos, pedidos, clientes e fotos. Ela nunca vai para o Git.

A loja guarda sozinha uma cópia do banco por dia, das últimas 7, em `dados/copias`. Em Configurações, Cópias de segurança, dá para baixar tudo num arquivo, com as fotos. Guarde fora do servidor.

Para voltar uma cópia: pare a loja, apague `loja.sqlite`, `loja.sqlite-wal` e `loja.sqlite-shm` da pasta `dados`, abra o arquivo baixado dentro dela e ligue de novo. As chaves das conexões não vão na cópia: em outro computador, conecte de novo.

Esqueceu a senha? `npm run nova-senha`

## Por dentro

| Pasta | O que tem |
| --- | --- |
| `src/loja` | A loja que o cliente vê |
| `src/painel` | O painel do dono e da equipe |
| `server` | A API, o banco, os pagamentos, o frete e o tira-fundo |
| `server/conexoes` | Uma conexão por arquivo |
| `compartilhado` | O que a loja e o servidor usam igual, como prazo e tipos de loja |
| `fiscal` | A nota fiscal, em PHP |
| `testes` | 257 testes, incluindo um invasor atacando o fechamento da compra |

React 19 e Vite na tela, Express 5 e o SQLite do próprio Node atrás. Não precisa instalar banco de dados.

| Ajuste | Para quê |
| --- | --- |
| `PORTA` | Trocar a porta 4280 |
| `DADOS` | Guardar os dados em outra pasta |
| `RECORTE` | Escolher o tira-fundo: `forte`, `leve` ou `nao` |
| `PROXY` | Dizer quem fica na frente da loja, no servidor |

```bash
npm run dev     # a tela, atualizando enquanto você mexe (com o npm start ligado em outro terminal)
npm test        # os testes
```

## Bugs e PRs

**Este projeto é de vocês.** Baixe, modifique, adapte para o seu cliente, venda. Foi para isso que ele foi aberto.

**Achou um bug?** Abra uma [issue](../../issues) contando o que aconteceu e como repetir. Issue é só para bug.

**Quer algo diferente?** Faça um fork e deixe do seu jeito. Não aceitamos Pull Requests.

## Quem fez

[X @mongarde](https://x.com/mongarde) · [Instagram @mongarde_](https://instagram.com/mongarde_) · [YouTube @mongarde](https://www.youtube.com/@mongarde) · [outros projetos grátis](https://deidegraca.com.br)

A ideia inicial veio de [@pedrinhooo044](https://x.com/pedrinhooo044), no X.

As fotos de exemplo e as letras têm os autores em [CREDITOS.md](CREDITOS.md).

Licença [MIT](LICENSE).
