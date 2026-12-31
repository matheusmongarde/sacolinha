# Usado pelo "abrir-no-windows.bat": prepara o que faltar neste computador e abre a loja.
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
$loja = Split-Path $PSScriptRoot -Parent
if ($env:PORTA) { $porta = $env:PORTA } else { $porta = '4280' }

function Diz($t) { Write-Host "`n  $t" }
function Serve($node) { try { $v = [version]((& $node -p 'process.versions.node') | Select-Object -First 1); return ($v -ge [version]'22.13') } catch { return $false } }

# O Node do computador, se servir. Senão, um só para a loja, sem mexer no resto e sem pedir senha.
function PegaNode {
  $c = Get-Command node -ErrorAction SilentlyContinue
  if ($c -and (Serve $c.Source)) { return (Split-Path $c.Source -Parent) }
  $casa = Join-Path $env:LOCALAPPDATA 'sacolinha'
  if (Test-Path $casa) { foreach ($d in Get-ChildItem $casa -Directory -Filter 'node-*') { if (Serve (Join-Path $d.FullName 'node.exe')) { return $d.FullName } } }
  Diz 'Baixando o Node, que faz a loja funcionar...'
  if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64' -or $env:PROCESSOR_ARCHITEW6432 -eq 'ARM64') { $tipo = 'arm64' } else { $tipo = 'x64' }
  $site = 'https://nodejs.org/dist/latest-v24.x'; New-Item -ItemType Directory -Force $casa | Out-Null
  $lista = (Invoke-WebRequest "$site/SHASUMS256.txt" -UseBasicParsing).Content; if ($lista -is [byte[]]) { $lista = [Text.Encoding]::ASCII.GetString($lista) }
  $m = [regex]::Match($lista, "([0-9a-f]{64})\s+(node-v[\d.]+-win-$tipo)\.zip"); if (-not $m.Success) { throw 'Não achei o Node para este computador. Baixe em https://nodejs.org e abra este arquivo de novo.' }
  $nome = $m.Groups[2].Value; $zip = Join-Path $casa "$nome.zip"
  Invoke-WebRequest "$site/$nome.zip" -OutFile $zip -UseBasicParsing
  if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $m.Groups[1].Value) { Remove-Item $zip; throw 'O Node não baixou inteiro. Abra este arquivo de novo.' }
  Expand-Archive $zip $casa -Force; Remove-Item $zip
  return (Join-Path $casa $nome)
}

# O tira-fundo usa uma peça da Microsoft que um Windows recém-instalado pode não ter. Sem ela, só o tira-fundo não funciona.
function PegaPeca {
  $sistema = Join-Path $env:SystemRoot 'System32'
  if ((Test-Path (Join-Path $sistema 'msvcp140.dll')) -and (Test-Path (Join-Path $sistema 'vcruntime140_1.dll'))) { return }
  Diz 'Instalando uma peça da Microsoft para o tira-fundo. Se o Windows perguntar, aperte Sim.'
  if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { $tipo = 'arm64' } else { $tipo = 'x64' }
  try {
    $exe = Join-Path $env:TEMP "vc_redist.$tipo.exe"; Invoke-WebRequest "https://aka.ms/vs/17/release/vc_redist.$tipo.exe" -OutFile $exe -UseBasicParsing
    if ((Get-AuthenticodeSignature $exe).SignerCertificate.Subject -notmatch 'O=Microsoft Corporation') { throw 'arquivo sem a assinatura da Microsoft' }
    $p = Start-Process $exe -ArgumentList '/install', '/passive', '/norestart' -Wait -PassThru; if ($p.ExitCode -notin 0, 1638, 3010) { throw "código $($p.ExitCode)" }
  } catch { Diz "Não deu para instalar ($($_.Exception.Message)). A loja abre mesmo assim, só o tira-fundo pode não funcionar." }
}

function Roda($oque) { & cmd /c "npm $oque"; if ($LASTEXITCODE -ne 0) { throw "Parou em: npm $oque. Confira a internet e abra este arquivo de novo." } }
function JaAberta { try { $r = Invoke-WebRequest "http://localhost:$porta/api/eu" -UseBasicParsing -TimeoutSec 3; return ($r.Content -match '"porEmail"') } catch { return $false } }

if ($env:SO_FUNCOES) { return }
try {
  Set-Location $loja
  if (JaAberta) { Start-Process "http://localhost:$porta/painel"; Diz 'A loja já estava aberta.'; exit 0 }
  $env:Path = "$(PegaNode);$env:Path"; PegaPeca
  $novo = -not (Test-Path 'node_modules\.package-lock.json')
  if ($novo) { Diz 'Baixando as partes da loja...'; Roda 'install --no-audit --no-fund' }
  if ($novo -or -not (Test-Path 'dist\index.html')) { Diz 'Montando a loja...'; Roda 'run build' }
  Diz 'Abrindo. Deixe esta janela aberta enquanto usa a loja.'
  $aberto = $false
  & node server/ligar.mjs | ForEach-Object { Write-Host $_; if (-not $aberto -and $_ -match 'Painel:\s+(http\S+)') { $aberto = $true; Start-Process $Matches[1] } }
  exit $LASTEXITCODE
} catch { Write-Host "`n  $($_.Exception.Message)`n" -ForegroundColor Red; exit 1 }
