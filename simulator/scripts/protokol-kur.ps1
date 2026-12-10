# DEMO: Bu bilgisayarda "kampus-simulator://" bağlantı türünü tanımlar. Güvenlik
# panelindeki "Simülatörü başlat" düğmesi bu bağlantıyı açar; tarayıcı her seferinde
# onay ister, ardından Windows simulator-baslat.ps1 betiğini çalıştırır.
# Yalnızca geçerli kullanıcı için (HKCU) yazılır; yönetici izni gerekmez.
# Kaldırmak için: npm --prefix simulator run protokol:kaldir
$ErrorActionPreference = 'Stop'
$launcher = Join-Path $PSScriptRoot 'simulator-baslat.ps1'
if (-not (Test-Path $launcher)) { throw "Başlatıcı bulunamadı: $launcher" }

$key = 'HKCU:\Software\Classes\kampus-simulator'
New-Item -Path $key -Force | Out-Null
Set-ItemProperty -Path $key -Name '(default)' -Value 'URL:Kampüs Simülatörü (Demo)'
New-ItemProperty -Path $key -Name 'URL Protocol' -Value '' -PropertyType String -Force | Out-Null
New-Item -Path "$key\shell\open\command" -Force | Out-Null
# Bağlantı adresi (%1) komuta BİLEREK verilmez: dışarıdan gelen hiçbir değer çalıştırılmaz.
$command = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$launcher`""
Set-ItemProperty -Path "$key\shell\open\command" -Name '(default)' -Value $command

Write-Host "Tamam: 'kampus-simulator://' bağlantısı bu kullanıcı için tanımlandı."
Write-Host "Başlatıcı: $launcher"
Write-Host "Depo klasörü taşınırsa bu komutu yeniden çalıştırın."
