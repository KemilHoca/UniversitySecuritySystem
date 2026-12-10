# DEMO: "kampus-simulator://" bağlantısıyla (Güvenlik paneli → Simülatörü başlat) çağrılır.
# Bağlantının içeriği (adres, parametre) BİLEREK kullanılmaz; betik her zaman yalnızca
# bulut simülatörünü başlatır ve 127.0.0.1:5181 sayfasını açar. Başka komut çalıştırmaz.
$ErrorActionPreference = 'Stop'
$simRoot = Split-Path -Parent $PSScriptRoot
$port = 5181
$url = "http://127.0.0.1:$port"

function Test-SimulatorPort {
  $client = New-Object System.Net.Sockets.TcpClient
  try { $client.Connect('127.0.0.1', $port); return $true } catch { return $false } finally { $client.Dispose() }
}

function Show-Message([string]$text) {
  Add-Type -AssemblyName PresentationFramework
  [System.Windows.MessageBox]::Show($text, 'Kampüs Simülatörü (Demo)') | Out-Null
}

if (-not (Test-SimulatorPort)) {
  if (-not (Test-Path (Join-Path $simRoot '.env.bulut'))) {
    Show-Message "Bulut simülatörü kurulmamış.`n`nÖnce bir kez şunu çalıştırın:`nnpm --prefix simulator run kurulum:bulut -- --onay"
    exit 1
  }
  if (-not (Test-Path (Join-Path $simRoot 'node_modules'))) {
    Show-Message "Simülatör bağımlılıkları kurulmamış.`n`nÖnce bir kez şunu çalıştırın:`nnpm --prefix simulator install"
    exit 1
  }
  # Simülatör küçültülmüş bir konsol penceresinde çalışır; durdurmak için o pencere kapatılır.
  Start-Process -FilePath 'cmd.exe' -ArgumentList '/k', 'title Kampus Simulatoru (bulut) - pencereyi kapatmak simulatoru durdurur && npm run start:bulut' `
    -WorkingDirectory $simRoot -WindowStyle Minimized
  $ready = $false
  for ($i = 0; $i -lt 60 -and -not $ready; $i++) {
    Start-Sleep -Milliseconds 500
    $ready = Test-SimulatorPort
  }
  if (-not $ready) {
    Show-Message "Simülatör 30 saniye içinde başlamadı. Görev çubuğundaki 'Kampüs Simülatörü' penceresindeki hatayı kontrol edin."
    exit 1
  }
}

Start-Process $url
