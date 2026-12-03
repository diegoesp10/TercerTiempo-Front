# Construye y arranca la web de Tercer Tiempo en Docker (tercer-tiempo-web). Si la API no está en marcha y el
# repositorio del backend está junto a este, la arranca antes con su propio script y en el mismo entorno.
#   -Environment  Development (por defecto), Production, Pilot o FakeDatos: entorno de la API (ver Start-Docker.ps1 del
#                 backend).
#   -SkipBuild    reutiliza las imágenes existentes.
#   -BackendPath  carpeta del repositorio del backend (por defecto ..\backend).
#   -Red          la web escucha también en la red local (por defecto solo en este equipo), para abrirla desde el móvil
#                 conectado a la misma red, p. ej. la puerta de la taquilla.
param(
    [ValidateSet('Development', 'Production', 'Pilot', 'FakeDatos')][string]$Environment = 'Development',
    [switch]$SkipBuild,
    [string]$BackendPath = (Join-Path (Split-Path $PSScriptRoot -Parent) 'backend'),
    [switch]$Red
)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

function Invoke-Native([scriptblock]$Command, [string]$Message) {
    $ErrorActionPreference = 'Continue'
    & $Command
    if ($LASTEXITCODE -ne 0) { throw $Message }
}

$dockerOs = docker info --format '{{.OSType}}' 2>$null
if ($LASTEXITCODE -ne 0 -or $dockerOs -ne 'linux') { throw 'Docker Desktop debe estar iniciado con contenedores Linux.' }

# El contenedor de la API lleva el entorno en el nombre: tercer-tiempo-api-development, -fakedatos, -pilot o -production.
$apiRunning = docker ps --filter 'name=^tercer-tiempo-api-' --filter 'status=running' --format '{{.Names}}'
$wanted = "tercer-tiempo-api-$($Environment.ToLowerInvariant())"
if ($apiRunning -and $apiRunning -ne $wanted) {
    # No se cambia sola: con el piloto en marcha, reconstruir la web no debe tirar la API de los clubes.
    Write-Warning "La API en marcha es $apiRunning, no ${wanted}: la web hablará con esa. Para cambiarla, ejecuta el Start-Docker.ps1 del backend con -Environment $Environment."
}
if (-not $apiRunning) {
    $backendScript = Join-Path $BackendPath 'Start-Docker.ps1'
    if (Test-Path -LiteralPath $backendScript) {
        Write-Host "Arrancando la API ($Environment) desde $BackendPath" -ForegroundColor Cyan
        & $backendScript -Environment $Environment -SkipBuild:$SkipBuild
    } else {
        Write-Warning "La API no está en marcha y no se encuentra $backendScript. La web arrancará, pero /api responderá con error hasta que la API esté disponible."
    }
}

$network = docker network ls --filter 'name=^tercer-tiempo-net$' --format '{{.Name}}'
if (-not $network) { Invoke-Native { docker network create tercer-tiempo-net | Out-Null } 'No se pudo crear la red tercer-tiempo-net.' }

if (-not $SkipBuild) {
    Invoke-Native { docker compose build } 'No se pudo construir la imagen de la web.'
}
# Siempre se fija, también sin -Red: la variable se queda en la sesión de PowerShell y una ejecución anterior con -Red no
# debe dejar la web abierta a la red.
$env:TT_WEB_BIND = if ($Red) { '0.0.0.0' } else { '127.0.0.1' }
Invoke-Native { docker compose up -d --wait --wait-timeout 120 } 'La web no alcanzó un estado saludable. Consulta docker compose logs.'
$port = if ($env:TT_WEB_PORT) { $env:TT_WEB_PORT } else { '8180' }
Write-Host "Web Docker lista: http://127.0.0.1:$port (/jobs para la administración)" -ForegroundColor Green
if ($Red) {
    # Los enlaces y los QR (puerta de la taquilla, pases, invitaciones) llevan la dirección con la que se abre la web: para
    # que el móvil los abra, también en este equipo hay que entrar por la de la red.
    $addresses = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
        Where-Object { $_.IPAddress -notmatch '^(127|169\.254)\.' -and $_.InterfaceAlias -notmatch 'vEthernet|WSL|Loopback' } |
        Select-Object -ExpandProperty IPAddress
    foreach ($address in $addresses) { Write-Host "En la red local: http://${address}:$port (entra así también aquí para que los QR lleven esta dirección)" -ForegroundColor Green }
    Write-Warning 'La web queda abierta a cualquiera de esta red hasta que se vuelva a arrancar sin -Red. Sin https no hay notificaciones, ni copiar al portapapeles, ni pantalla siempre encendida en la puerta.'
}
docker compose ps
