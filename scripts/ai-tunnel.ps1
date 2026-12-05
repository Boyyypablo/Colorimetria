# Túnel HTTPS (Cloudflare) para o proxy autenticado do Ollama local.
# Pré-requisito: Ollama rodando + proxy local aberto (npm run ai:server).
#
# Modo rápido (URL temporária trycloudflare.com):
#   npm run ai:tunnel
#
# Modo fixo (domínio próprio via Cloudflare Zero Trust):
#   defina CLOUDFLARE_AI_TUNNEL_TOKEN no .env e rode npm run ai:tunnel

$ErrorActionPreference = "Stop"

function Find-Cloudflared {
  $cmd = Get-Command cloudflared -ErrorAction SilentlyContinue
  if ($cmd -and $cmd.Source) { return $cmd.Source }

  $candidates = @(
    "${env:ProgramFiles(x86)}\cloudflared\cloudflared.exe",
    "$env:ProgramFiles\cloudflared\cloudflared.exe",
    "$env:LOCALAPPDATA\Microsoft\WinGet\Links\cloudflared.exe",
    "$env:LOCALAPPDATA\Programs\cloudflared\cloudflared.exe"
  )
  foreach ($c in $candidates) {
    if ($c -and (Test-Path -LiteralPath $c)) { return $c }
  }

  $wingetPkgs = Join-Path $env:LOCALAPPDATA "Microsoft\WinGet\Packages"
  if (Test-Path $wingetPkgs) {
    $found = Get-ChildItem -Path $wingetPkgs -Filter "cloudflared.exe" -Recurse -ErrorAction SilentlyContinue |
      Select-Object -First 1 -ExpandProperty FullName
    if ($found) { return $found }
  }
  return $null
}

function Read-DotEnvValue([string]$filePath, [string]$key) {
  if (-not (Test-Path -LiteralPath $filePath)) { return "" }
  foreach ($line in (Get-Content -LiteralPath $filePath)) {
    $trimmed = $line.Trim()
    if (-not $trimmed -or $trimmed.StartsWith("#")) { continue }
    if ($trimmed -match "^$key=(.*)$") {
      return $Matches[1].Trim().Trim('"').Trim("'")
    }
  }
  return ""
}

$bin = Find-Cloudflared
if (-not $bin) {
  Write-Host "cloudflared nao encontrado."
  Write-Host "Instale com: winget install --id Cloudflare.cloudflared -e"
  Write-Host "Depois feche e reabra o terminal e rode: npm run ai:tunnel"
  exit 1
}

$port = $env:AI_PROXY_PORT
if (-not $port) { $port = Read-DotEnvValue ".env.local" "AI_PROXY_PORT" }
if (-not $port) { $port = Read-DotEnvValue ".env" "AI_PROXY_PORT" }
if (-not $port) { $port = "11435" }

$tunnelToken = $env:CLOUDFLARE_AI_TUNNEL_TOKEN
if (-not $tunnelToken) { $tunnelToken = Read-DotEnvValue ".env.local" "CLOUDFLARE_AI_TUNNEL_TOKEN" }
if (-not $tunnelToken) { $tunnelToken = Read-DotEnvValue ".env" "CLOUDFLARE_AI_TUNNEL_TOKEN" }

Write-Host "Usando: $bin"

if ($tunnelToken) {
  Write-Host "Iniciando Cloudflare Tunnel nomeado (dominio fixo)..."
  & $bin tunnel run --token $tunnelToken
} else {
  $target = "http://127.0.0.1:$port"
  Write-Host "Abrindo tunel HTTPS para o proxy autenticado em $target ..."
  Write-Host "Copie a URL https://....trycloudflare.com abaixo e use em CONSULTANT_CHAT_AI_BASE_URL com /v1 no final."
  Write-Host ""
  & $bin tunnel --url $target
}
