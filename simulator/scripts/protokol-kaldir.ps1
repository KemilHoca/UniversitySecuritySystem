# DEMO: protokol-kur.ps1 ile eklenen "kampus-simulator://" bağlantı türünü kaldırır.
$ErrorActionPreference = 'Stop'
$key = 'HKCU:\Software\Classes\kampus-simulator'
if (Test-Path $key) {
  Remove-Item -Path $key -Recurse -Force
  Write-Host "Kaldırıldı: 'kampus-simulator://' bağlantısı."
} else {
  Write-Host "Zaten tanımlı değil."
}
