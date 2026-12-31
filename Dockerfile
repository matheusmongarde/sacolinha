FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates tar php-cli php-curl php-gd php-mbstring php-soap php-xml && rm -rf /var/lib/apt/lists/*
WORKDIR /loja
COPY --chown=node:node . .
RUN mkdir -p dados && chown node:node /loja dados
USER node
RUN npm ci --include=dev --no-audit --no-fund && npm run build
ENV PORTA=4280 ENDERECO=0.0.0.0
VOLUME /loja/dados
EXPOSE 4280
CMD ["node", "server/ligar.mjs"]
