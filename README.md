# <img src="public/sacolinha.svg" width="44" alt=""> Sacolinha

Uma loja virtual sua, no seu computador ou no seu servidor. Você escolhe o tipo (calçados, suplementos, móveis, sexy shop, doces, brinquedos...), ela já nasce montada, e aí é colocar as suas fotos e vender.

## Instalar

**No Windows:** baixe em Code, Download ZIP, extraia a pasta e abra o `abrir-no-windows.bat` com dois cliques. Ele baixa o que faltar, até o Node, monta a loja e abre o painel no navegador. Se aparecer "O Windows protegeu o computador", clique em Mais informações e Executar assim mesmo. Para usar outro dia, abra o mesmo arquivo.

**No Mac, no Linux ou pelo terminal:**

Precisa do [Node](https://nodejs.org) 22.13 ou mais novo. Na pasta do projeto:

```
npm install
npm run build
npm start
```

O terminal mostra o link do painel com um código. Abra por ele: sem o código, ninguém vira dono no seu lugar.

## Testar antes de usar

Na primeira tela, aperte **Testar a loja antes de usar**. Em poucos segundos você entra numa loja inteira funcionando: uns mil pedidos, clientes, trocas, clube, campanhas, notas, avaliações e uma equipe conversando. Tudo é inventado, e nenhum e-mail ou telefone dali existe.

Pode mexer em tudo. Compre pela loja, no celular também, e veja o pedido cair no painel: o pagamento, o frete e a nota são de demonstração, e nada é cobrado. Em Produtos, Tirar fundo, já tem fotos prontas para experimentar.

Quando quiser a sua, aperte **Criar a minha**, no alto do painel. A loja de teste é apagada e a sua começa limpa.

## Tirar fundo

Roda no computador onde a loja está. A foto não vai para nenhum site e não tem mensalidade. Na primeira vez a loja baixa o modelo (uns 200 MB) e guarda em `dados/modelos`.

| Memória | O que roda | Tempo por foto |
| --- | --- | --- |
| 12 GB ou mais | O modelo forte, que acerta alça, pelo e fundo bagunçado. Usa até 6 GB enquanto trabalha | uns 20 segundos |
| De 2 a 12 GB | O modelo leve. Usa cerca de 1 GB | uns 2 segundos |
| Menos que isso | Só pela cor do fundo: peça um fundo liso | na hora |

A memória é devolvida um minuto e meio depois da última foto. Para escolher na mão: `RECORTE=forte`, `RECORTE=leve` ou `RECORTE=nao` antes do `npm start`.

Num servidor Linux, instale com `ONNXRUNTIME_NODE_INSTALL=skip npm install`: assim ele não baixa o pacote de placa de vídeo, que a loja não usa.

## O que já faz

Toda loja nova já nasce cheia, com produtos de exemplo do tipo escolhido. Dá para apagar todos de uma vez quando os seus estiverem prontos.

**A loja**
- Página inteira: produtos em destaque, novidades, coleções, cartão grande, produto de perto, mais vendidos e rodapé
- As cores do ambiente saem da foto de cada produto
- Favoritos, guardados no aparelho do cliente, e barra de atalhos no celular
- Busca, página de cada coleção, sacola, cupom e página do pedido para o cliente acompanhar
- 12 tipos de loja já montados: calçados, suplementos, móveis, sexy shop, eletrônicos, doces, relógios, brinquedos, roupas, beleza, pet e outro

**O painel**
- Hoje: tudo que está esperando você, em ordem de urgência, e as vendas do período
- Pedidos num caminho só: falta pagar, separar, embalar, enviar, a caminho e trocas, cada passo com quantos tem e quantos atrasaram
- Ficha de cada cliente com tudo que já comprou, trocou e avaliou, o que está pendente e o que mais leva
- Venda feita fora do site, lançada à mão, com o mesmo estoque e o mesmo caminho
- Busca que acha pedido, cliente, produto e tela (⌘K ou Ctrl K)
- Produtos com fotos, cor, tamanho, preço, custo e estoque por opção.
- Cadastro ao vivo: solte a foto do produto e veja o fundo sumir, a cor da loja nascer da foto e a página se montar. Tem fotos de teste para experimentar sem ter nenhuma
- Tirar fundo: solte até 20 fotos e o produto sai recortado, mesmo com fundo bagunçado. Dá para corrigir com o pincel, baixar em PNG ou já criar o produto. A fila continua enquanto você usa o painel e volta de onde estava se a página recarregar
- Estoque com previsão de quando acaba e pedido de compra pronto para copiar
- Coleções, cupons e planilhas para baixar
- Página da loja com prévia: clique numa parte e troque o texto, a foto, as cores ou esconda
- Horários, pedido mínimo, limite por dia, entregas, pagamento, trocas e privacidade
- Claro e escuro, no computador e no celular

**Pagamento:** conecte o Mercado Pago ou a Stripe em Configurações, Conexões. O Pix confirma sozinho, o cartão parcela pelo Mercado Pago e o dinheiro volta em um botão, inteiro ou em parte. Também dá para aceitar pagar ao receber.

Sem conexão nenhuma, abra a loja com o painel logado: aparece um pagamento de demonstração que só você vê.

**E-mail:** conecte o e-mail da loja em Configurações, Conexões (no Gmail, com uma senha de app; também dá para usar o Resend, com a chave da API). A loja passa a avisar o cliente a cada passo do pedido, e você, quando entra um pedido novo. Em Avisos dá para desligar cada um, pôr uma frase sua e ver como chega.

**Área do cliente:** a pessoa entra com um código que chega por e-mail, sem senha. Lá ela acompanha os pedidos, compra de novo e guarda os endereços. Só aparece com o e-mail conectado; antes disso, só você vê, com o painel logado.

**WhatsApp com o ZapFlow (em breve):** a versão do ZapFlow que conversa com a loja ainda vai sair. O [ZapFlow](https://github.com/matheusmongarde/zapflow) é grátis e de código aberto. Nele, em Configurações, API e chaves, crie uma chave do tipo Loja online e cole em Configurações, Conexões da loja. Cada compra vira cliente e pedido lá, os dois andam juntos e os avisos do pedido saem pelo seu WhatsApp. Cancelar e devolver dinheiro continuam só na loja.

**E-mail e lista com o PomboFlow (em breve):** a versão do PomboFlow que conversa com a loja ainda vai sair. O [PomboFlow](https://github.com/matheusmongarde/pomboflow) também é grátis e de código aberto. Nele, em IA e API, crie uma chave com permissão total e cole na loja. Os e-mails saem por ele e quem compra entra na sua lista com as etiquetas `loja`, `cliente`, `comprou de novo`, `novidades` e `clube`. Os dois usam a porta 4280: no mesmo computador, ligue o PomboFlow com `PORT=4281 npm start`.

**Google Shopping e Instagram:** o catálogo fica em `/catalogo.xml`, sempre com o preço e o estoque de agora. Copie o endereço em Conexões e cole no Merchant Center ou no Gerenciador de Vendas.

**Google Analytics e pixels:** cole o código de cada um em Conexões. Nada é carregado antes de a pessoa aceitar, e eles rodam numa moldura separada, sem enxergar o endereço do pedido nem da conta.

**Frete:** conecte o Melhor Envio em Configurações, Conexões, e diga de onde você envia em Entrega. O cliente escreve o CEP no produto e vê preço e prazo dos Correios e das transportadoras. Suas entregas próprias continuam valendo, e cada uma pode atender só alguns CEPs.

**Frete grátis:** crie quantas regras quiser, por valor, estado, produto ou primeira compra, com limite de quanto a loja paga. Antes de salvar, a tela mostra quanto a regra teria custado nas suas vendas dos últimos 90 dias.

**Equipe e cargos:** chame quem trabalha com você e diga, parte por parte, se a pessoa não vê, só vê ou mexe. Valores, lucro, contato do cliente e devolução de dinheiro têm permissão separada. Já vêm quatro cargos prontos (Atendimento, Separação, Financeiro e Catálogo), e "Ver como" mostra o painel pelos olhos de cada um. O pedido guarda quem fez cada passo.

**Como você prepara:** em Configurações, Pedidos, escolha se a loja separa, embala e envia em três passos, em dois ou de uma vez.

**Quando algo dá errado:** faltou produto na hora de separar? Devolva o dinheiro, dê crédito, mande outro no lugar ou espere chegar, e a mensagem para o cliente sai pronta. Pacote travou ou voltou? Marque o motivo e ele vai para o topo.

**Etiquetas:** em Pedidos, Enviar, compre e imprima as etiquetas de vários pedidos de uma vez, com a lista do que pegar no estoque. A etiqueta sai do saldo da sua carteira no Melhor Envio.

**Rastreio no mapa:** o cliente vê as cidades por onde o pacote passou, o último lugar e o que falta. A postagem e a entrega entram sozinhas pelo Melhor Envio, e você escreve os outros passos à mão. Se o pacote travar, marque o motivo e o pedido sobe para o topo da fila.

**Trocas e devoluções:** o cliente pede na página do pedido, com foto quando é defeito, e escolhe outro tamanho ou cor, o dinheiro de volta ou crédito na loja. Você aprova, manda a etiqueta de volta dos Correios pelo Melhor Envio (ou combina outro jeito), confere o que chegou e termina em um botão. O estoque, o dinheiro e o pedido novo se acertam sozinhos.

**Clube:** uma assinatura por mês com o nome e o preço que você escolher. Quem entra paga menos nos produtos, ganha frete grátis nas regras que você definir e pode comprar lançamentos antes de todo mundo. A pessoa pula um ou dois meses, troca o cartão e cancela sozinha, e nos primeiros 7 dias recebe a mensalidade de volta. O benefício só vale pelo mês pago. No painel, a tela mostra quanto o clube traria e custaria com as suas vendas dos últimos 90 dias. Precisa do Mercado Pago ou da Stripe, e do e-mail conectado. Sem isso, você vê tudo em demonstração.

**Crédito na loja:** vale um código, serve com ou sem conta e pode ter um bônus para quem prefere crédito em vez de dinheiro. O que sobra fica para a próxima compra.

**Dia da entrega:** o cliente vê "Chega até sexta, 2 de janeiro" no produto, no fechamento e no pedido. A conta usa o prazo da entrega, os dias que cada produto pede para ficar pronto, a hora em que a loja fecha, os feriados nacionais e o seu recesso. Em Pedidos, quem precisa sair primeiro aparece no topo.

**Compre junto:** monte conjuntos de 2 a 5 produtos com desconto em porcentagem ou em reais. O desconto aparece na página de cada produto e entra sozinho na sacola. O painel sugere pares que seus clientes já compraram juntos.

**Campanhas:** escolha o dia e a hora de começar e de terminar. Os preços, a faixa com contagem e as cores mudam sozinhos e voltam ao normal no fim. Você vê a loja vestida de campanha antes de todo mundo.

**Privacidade:** o texto é escrito pela loja, só com o que está ligado nela, e você pode trocar pelo seu.

**Sacola esquecida:** quem escreve o e-mail e sai sem comprar recebe um lembrete com a sacola montada, e outro no dia seguinte, com cupom se você quiser. A pessoa para de receber em um clique. O painel mostra quanto voltou.

**Avise-me quando chegar:** no tamanho ou na cor que acabou, o cliente deixa o e-mail. Quando o estoque volta, a loja avisa sozinha, na ordem de quem pediu. No Estoque você vê quantas pessoas esperam cada um.

**Avaliações com foto:** depois que o pedido chega, a loja pergunta o que a pessoa achou. Só quem comprou avalia. Você publica, responde ou tira, e pode dar um crédito para quem manda foto, qualquer que seja a nota.

**Lucro por venda:** cada pedido mostra o que sobrou depois do custo, da taxa do pagamento, da entrega, da embalagem e do imposto. Quando falta um custo, ela diz qual. Nas Análises, dá para ver para onde foi o dinheiro.

**Arte para post:** a imagem do feed e a do story saem prontas, com a foto, a letra e as cores da sua loja, e o texto com o link do produto.

**Cancelar sozinho:** antes de o pedido sair, o cliente cancela pela página dele e o dinheiro volta. Dá para desligar.

**Nota fiscal:** a loja emite direto na Sefaz do seu estado, com o [nfephp](https://github.com/nfephp-org), sem mensalidade e sem empresa no meio. Você precisa do certificado digital A1 da empresa (arquivo .pfx ou .p12), da inscrição estadual e da empresa liberada para emitir NF-e. Envie o certificado em Configurações, Conexões, e preencha a parte fiscal com o seu contador.

A nota sai quando o pedido é pago, quando ele sai ou só quando você mandar. A loja também faz a nota da devolução, o cancelamento, a carta de correção, o PDF e um arquivo por mês com todos os XMLs para o contador. Se a Sefaz cair, a nota espera e sai depois, sem duplicar. Atende Simples Nacional e MEI. Já emitia em outro programa? Use outra série ou diga o número da próxima nota.

Quem assina a nota é o PHP (8.1 ou mais novo), que precisa estar no computador da loja. No servidor, o `instalar.sh` já põe. No Mac, o jeito mais rápido é o PHP pronto num arquivo só: baixe em [static-php.dev](https://dl.static-php.dev/static-php-cli/common/) o `cli-macos` do seu processador (`aarch64` nos Macs com chip Apple, `x86_64` nos Intel), abra o `.tar.gz` e ponha o arquivo `php` numa pasta `.php` dentro da loja. `brew install php` também serve. No Ubuntu: `sudo apt install php-cli php-curl php-gd php-mbstring php-soap php-xml`. No Windows, baixe em [windows.php.net](https://windows.php.net/download), ligue `curl`, `gd`, `mbstring`, `openssl` e `soap` no `php.ini` e ponha a pasta inteira do PHP com o nome `.php` dentro da loja. Sem o PHP, o resto da loja funciona normalmente.

A loja só manda a nota depois de conferir que é mesmo a Sefaz do outro lado. Se aparecer que ela não conseguiu confirmar, o seu estado pode ter trocado de autoridade: `fiscal/LEIA.md` mostra como juntar a nova.

O certificado está num formato antigo e não abriu? Converta e envie o novo. O arquivo `meio.pem` guarda a sua chave sem senha: apague no fim.

```
openssl pkcs12 -legacy -in antigo.pfx -out meio.pem -nodes
openssl pkcs12 -export -in meio.pem -out novo.pfx
rm meio.pem
```

Sem conexão nenhuma, o dono logado vê fretes de demonstração e consegue simular o pacote andando.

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

## Obrigado

A ideia inicial veio de [@pedrinhooo044](https://x.com/pedrinhooo044), no X.

As fotos de exemplo e as letras têm os autores em [CREDITOS.md](CREDITOS.md).
