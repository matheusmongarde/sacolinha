#!/usr/bin/env bash
# Põe a loja na internet num servidor Ubuntu ou Debian: Node, domínio com cadeado (HTTPS) e ligar sozinha.
# Uso, dentro da pasta do projeto:  sudo bash instalar.sh
# Pode rodar de novo quando quiser: os dados da loja nunca são tocados.
set -euo pipefail

CASA=/opt/loja
NO=/opt/loja-node
SERVICO=/etc/systemd/system/loja.service
CADDY=/etc/caddy/Caddyfile
NOSSO=/etc/caddy/loja.caddy
PORTA="${PORTA:-4280}"
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

diz() { printf '\n  %s\n' "$*"; }
para() { printf '\n  %s\n\n' "$*" >&2; exit 1; }
trap 'printf "\n  Parou na linha %s. Nada dos seus dados foi mexido: corrija o que apareceu acima e rode de novo.\n\n" "$LINENO" >&2' ERR

confere() {
  [ "$(uname -s)" = Linux ] || para 'Este instalador é para servidor Linux. No seu computador, use: npm install, npm run build e npm start.'
  [ "$(id -u)" = 0 ] || para 'Rode como administrador: sudo bash instalar.sh'
  command -v apt-get >/dev/null || para 'Este instalador é para Ubuntu ou Debian. Em outro sistema, siga "Pôr na internet" no README.'
  command -v systemctl >/dev/null || para 'Este servidor não tem systemd, que é quem liga a loja sozinha.'
  [ -f "$AQUI/server/ligar.mjs" ] || para 'Rode este arquivo dentro da pasta do projeto.'
  [[ "$PORTA" =~ ^[0-9]{2,5}$ ]] || para 'A porta precisa ser um número.'
  case "$(uname -m)" in x86_64) ARQ=x64 ;; aarch64 | arm64) ARQ=arm64 ;; *) para "Não há Node pronto para este processador: $(uname -m)." ;; esac
}

pergunta_dominio() {
  local antes=''; [ -f "$NOSSO" ] && antes="$(sed -n 's/^\([a-z0-9.-]*\) {$/\1/p' "$NOSSO" | head -1)"
  DOMINIO="${DOMINIO-pergunta}"
  if [ "$DOMINIO" = pergunta ]; then
    diz 'Qual é o endereço da loja? Exemplo: minhaloja.com.br'
    printf '  Endereço%s: ' "${antes:+ [$antes]}"; read -r DOMINIO </dev/tty || para 'Não consegui ler a resposta. Rode assim: sudo DOMINIO=minhaloja.com.br bash instalar.sh'
    DOMINIO="${DOMINIO:-$antes}"
  fi
  DOMINIO="$(printf '%s' "$DOMINIO" | tr 'A-Z' 'a-z' | sed -E 's#^https?://##; s#/.*$##; s#^www\.##; s/[[:space:]]//g')"
  [[ "$DOMINIO" =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$ ]] || para "Isso não parece um endereço: \"$DOMINIO\". Escreva só o domínio, como minhaloja.com.br"
}

# O cadeado só sai se o domínio já apontar para cá.
confere_dns() {
  local la aqui ip; la="$(getent ahostsv4 "$DOMINIO" | awk '{print $1}' | sort -u || true)"; aqui=" $(hostname -I 2>/dev/null || true) "
  if [ -z "$la" ]; then diz "O endereço $DOMINIO ainda não aponta para lugar nenhum. Crie um registro A no seu domínio com o IP deste servidor. O resto já fica pronto, e o cadeado sai sozinho quando ele apontar."; return; fi
  for ip in $la; do case "$aqui" in *" $ip "*) return ;; esac; done
  diz "O endereço $DOMINIO aponta para: $(echo $la). Confira se é este servidor. Se não for, troque o registro A do domínio, e o cadeado sai sozinho."
}

poe_basico() { diz 'Atualizando a lista de programas'; export DEBIAN_FRONTEND=noninteractive; apt-get update -qq; apt-get install -y -qq curl ca-certificates tar gzip rsync gnupg >/dev/null; }

# Quem assina a nota fiscal é o PHP. Só a linha de comando: nenhum site deste servidor muda.
poe_php() {
  if php -r 'exit(PHP_VERSION_ID >= 80100 && !array_diff(["curl", "dom", "gd", "mbstring", "openssl", "simplexml", "soap", "zlib"], array_map("strtolower", get_loaded_extensions())) ? 0 : 1);' 2>/dev/null; then return; fi
  diz 'Instalando o PHP, que assina a nota fiscal'; apt-get install -y -qq --no-install-recommends php-cli php-curl php-gd php-mbstring php-soap php-xml >/dev/null || diz 'O PHP não instalou. A loja funciona sem ele, só não emite nota fiscal.'
  apt-get install -y -qq openssl-provider-legacy >/dev/null 2>&1 || true # certificado A1 em formato antigo; só existe separado nos sistemas mais novos
}

# Montar a loja pede memória. Servidor pequeno ganha um espaço no disco para não travar no meio.
poe_folga() {
  local tem troca; tem="$(awk '/^MemTotal/{print int($2/1024)}' /proc/meminfo)"; troca="$(awk '/^SwapTotal/{print int($2/1024)}' /proc/meminfo)"
  if [ $((tem + troca)) -ge 1800 ] || [ -e /swapfile ]; then return; fi
  diz "Este servidor tem ${tem} MB de memória. Separando 2 GB do disco para ajudar"
  if { fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048 status=none; } && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile; then grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >>/etc/fstab; else rm -f /swapfile; diz 'Não deu para separar. Seguindo sem isso.'; fi
}

# O Node da loja mora na pasta dela: não mexe no Node que outro site deste servidor usa.
poe_node() {
  local base=https://nodejs.org/dist/latest-v24.x meio linha nome; meio="$(mktemp -d)"; curl -fsSL "$base/SHASUMS256.txt" -o "$meio/somas"
  linha="$(grep -E "  node-v24\.[0-9.]+-linux-$ARQ\.tar\.gz$" "$meio/somas")"; nome="${linha##* }"
  # Só o administrador mexe no Node que ele mesmo roda. Quem instalou por uma versão antiga acerta aqui.
  if [ -d "$NO" ]; then chown -R root:root "$NO"; chmod -R go-w "$NO"; fi
  if [ -x "$NO/bin/node" ] && [ "node-$("$NO/bin/node" -v)-linux-$ARQ.tar.gz" = "$nome" ]; then rm -rf "$meio"; return; fi
  diz 'Instalando o Node'; curl -fsSL "$base/$nome" -o "$meio/$nome"; (cd "$meio" && printf '%s\n' "$linha" | sha256sum -c - >/dev/null) || para 'O Node chegou estragado. Rode de novo.'
  mkdir "$meio/no"; tar -xzf "$meio/$nome" -C "$meio/no" --strip-components=1 --no-same-owner; rm -rf "$NO"; mv "$meio/no" "$NO"; chmod 755 "$NO"; rm -rf "$meio"
}

poe_loja() {
  id loja >/dev/null 2>&1 || useradd --system --home-dir "$CASA" --shell /usr/sbin/nologin loja
  mkdir -p "$CASA"; if [ "$AQUI" != "$CASA" ]; then
    diz "Copiando a loja para $CASA"; systemctl stop loja 2>/dev/null || true
    rsync -a --exclude /dados --exclude /node_modules --exclude /dist --exclude .git --exclude .env --exclude .atualizacao --exclude .php --exclude /instalar.sh "$AQUI/" "$CASA/"; rm -f "$CASA/instalar.sh" # a loja pode escrever na pasta dela; este arquivo roda como administrador, então não mora lá
    if [ ! -e "$CASA/dados" ] && [ -f "$AQUI/dados/loja.sqlite" ]; then diz 'Levando junto os dados que já estavam nesta pasta'; rsync -a "$AQUI/dados" "$CASA/"; fi
  fi
  mkdir -p "$CASA/dados" "$CASA/.cache"; chown -R loja:loja "$CASA"; chmod 750 "$CASA"; chmod 700 "$CASA/dados"
  diz 'Montando a loja. Leva uns minutos'
  runuser -u loja -- env -i HOME="$CASA" PATH="$NO/bin:/usr/bin:/bin" npm_config_cache="$CASA/.cache" ONNXRUNTIME_NODE_INSTALL=skip bash -c "cd '$CASA' && npm ci --include=dev --no-audit --no-fund --loglevel=error && npm run build --silent"
}

poe_servico() {
  cat >"$SERVICO" <<FIM
[Unit]
Description=Loja virtual
After=network-online.target
Wants=network-online.target

[Service]
User=loja
WorkingDirectory=$CASA
Environment=PATH=$NO/bin:/usr/bin:/bin HOME=$CASA npm_config_cache=$CASA/.cache
Environment=PORTA=$PORTA ENDERECO=127.0.0.1
ExecStart=$NO/bin/node server/ligar.mjs
Restart=always
RestartSec=3
TimeoutStopSec=15
NoNewPrivileges=yes
PrivateTmp=yes
ProtectSystem=strict
ProtectHome=yes
ReadWritePaths=$CASA

[Install]
WantedBy=multi-user.target
FIM
  systemctl daemon-reload; systemctl enable loja >/dev/null 2>&1; systemctl restart loja
  local i; for i in $(seq 1 40); do curl -fs -o /dev/null "http://127.0.0.1:$PORTA/" && return; sleep 1; done
  journalctl -u loja -n 30 --no-pager || true; para 'A loja não abriu. O motivo está logo acima.'
}

quem_na_80() { ss -ltnpH '( sport = :80 or sport = :443 )' 2>/dev/null | sed -n 's/.*users:(("\([^"]*\)".*/\1/p' | sort -u | grep -v '^caddy$' | head -1 || true; }

poe_dominio() {
  local outro www=''; outro="$(quem_na_80)"
  if [ -n "$outro" ]; then
    diz "O $outro já cuida dos sites deste servidor, então não vou mexer nele. A loja está ligada em 127.0.0.1:$PORTA."
    diz "Aponte $DOMINIO para ela. O que colocar no Nginx está no README, em \"Pôr na internet\"."; return
  fi
  if ! command -v caddy >/dev/null; then
    diz 'Instalando o Caddy, que cuida do cadeado'; apt-get install -y -qq debian-keyring debian-archive-keyring apt-transport-https >/dev/null
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' >/etc/apt/sources.list.d/caddy-stable.list
    chmod o+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list; apt-get update -qq; apt-get install -y -qq caddy >/dev/null
  fi
  getent ahostsv4 "www.$DOMINIO" >/dev/null && www=1
  { printf '%s {\n\tencode zstd gzip\n\treverse_proxy 127.0.0.1:%s\n}\n' "$DOMINIO" "$PORTA"; [ -z "$www" ] || printf 'www.%s {\n\tredir https://%s{uri} permanent\n}\n' "$DOMINIO" "$DOMINIO"; } >"$NOSSO"
  touch "$CADDY"; grep -qxF "import $NOSSO" "$CADDY" || { cp "$CADDY" "$CADDY.antes-da-loja"; printf '\nimport %s\n' "$NOSSO" >>"$CADDY"; }
  caddy validate --config "$CADDY" --adapter caddyfile >/dev/null 2>&1 || para "O Caddy não aceitou a configuração. Confira $CADDY (a de antes está em $CADDY.antes-da-loja)."
  systemctl enable caddy >/dev/null 2>&1; systemctl reload-or-restart caddy
  if command -v ufw >/dev/null && ufw status | grep -q '^Status: active'; then ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; fi
}

termina() {
  local codigo; codigo="$(journalctl -u loja -n 60 --no-pager -o cat | sed -n 's/.*painel?codigo=\([^[:space:]]*\).*/\1/p' | tail -1)"
  diz 'Pronto. A loja liga sozinha se o servidor reiniciar.'; printf '\n  Loja:   https://%s\n  Painel: https://%s/painel%s\n' "$DOMINIO" "$DOMINIO" "${codigo:+?codigo=$codigo}"
  [ -z "$codigo" ] || printf '\n  Abra o painel por esse link para criar a sua loja: o código prova que ela é sua.\n'
  printf '\n  Ver o que ela está fazendo:  sudo journalctl -u loja -f\n  Esqueceu a senha:            sudo -u loja %s/bin/node %s/scripts/nova-senha.mjs\n\n' "$NO" "$CASA"
}

principal() { confere; pergunta_dominio; poe_basico; confere_dns; poe_folga; poe_php; poe_node; poe_loja; poe_servico; poe_dominio; termina; }
[ "${1:-}" = --so-funcoes ] || principal
