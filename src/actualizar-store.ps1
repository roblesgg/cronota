# Cronota 2.19.2 — «Cerrar y actualizar» desde la Microsoft Store.
#
# Lo lanza Cronota al cerrarse (ver cerrarYActualizar en main.js) a través del Explorador, para que
# corra FUERA del paquete de Cronota: un proceso hijo normal hereda el paquete y Windows lo mataría
# al instalar la versión nueva, sin dar tiempo a volver a abrirla.
#
# 1. Espera a que Cronota termine de cerrarse.
# 2. Pide la actualización a la propia Store (AppInstallManager, lo mismo que usa la Store por
#    dentro). winget no sirve: su catálogo da la versión de Cronota como «Unknown» y siempre
#    contesta «no hay actualización» (0x8A15002B).
# 3. Al terminar, vuelve a abrir Cronota. Si algo falla, abre la ficha de la Store como antes.
#
# Deja un registro en %TEMP%\cronota-actualizar.log. Con -Prueba no instala ni abre nada.
param([int]$Esperar = 0, [string]$Abrir = '', [string]$Producto = '9NXSJVW6BXQF', [switch]$Prueba)

$log = Join-Path $env:TEMP 'cronota-actualizar.log'
function Apuntar($t) { try { "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $t" | Out-File -Append -Encoding utf8 $log } catch {} }
function AbrirStore {
  Apuntar 'Abro la ficha de la Store'
  if (-not $Prueba) { Start-Process "ms-windows-store://pdp/?productid=$Producto" }
}
function AbrirCronota {
  Apuntar 'Vuelvo a abrir Cronota'
  if (-not $Prueba -and $Abrir) { Start-Process explorer.exe $Abrir }
}

try {
  # ¿Corre fuera del paquete? (si no, la instalación lo cerraría a medias: queda apuntado)
  Add-Type @"
using System; using System.Runtime.InteropServices; using System.Text;
public static class CronotaPaquete {
  [DllImport("kernel32.dll", CharSet=CharSet.Unicode)] static extern int GetCurrentPackageFullName(ref uint len, StringBuilder sb);
  public static string Actual() { uint n = 256; var sb = new StringBuilder(256); return GetCurrentPackageFullName(ref n, sb) == 0 ? sb.ToString() : ""; }
}
"@
  $paq = [CronotaPaquete]::Actual()
  Apuntar ("Empiezo (" + $(if ($paq) { "DENTRO del paquete $paq" } else { 'fuera del paquete' }) + ")")

  # 1. Esperar a que Cronota se haya cerrado del todo (máx. 20 s)
  $hasta = (Get-Date).AddSeconds(20)
  while ((Get-Date) -lt $hasta) {
    $vivos = @(Get-Process -Name 'imputa.me' -ErrorAction SilentlyContinue | Where-Object { $_.Path -like '*WindowsApps*' })
    if ($Esperar) { $vivos += @(Get-Process -Id $Esperar -ErrorAction SilentlyContinue) }
    if (-not $vivos.Count) { break }
    Start-Sleep -Milliseconds 500
  }

  # 2. Pedir la actualización a la Store
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
  $null = [Windows.ApplicationModel.Store.Preview.InstallControl.AppInstallManager, Windows.ApplicationModel.Store.Preview, ContentType = WindowsRuntime]
  $tItem = [Windows.ApplicationModel.Store.Preview.InstallControl.AppInstallItem]
  $m = New-Object Windows.ApplicationModel.Store.Preview.InstallControl.AppInstallManager
  $op = $null
  if (-not $Prueba) {
    try {
      $opc = New-Object Windows.ApplicationModel.Store.Preview.InstallControl.AppUpdateOptions
      $opc.AutomaticallyDownloadAndInstallUpdateIfFound = $true
      $op = $m.SearchForUpdatesAsync($Producto, '', '', '', $opc)
    } catch { Apuntar ('Sin AppUpdateOptions: ' + $_.Exception.Message) }
  }
  if (-not $op) { $op = $m.SearchForUpdatesAsync($Producto, '') }
  $task = $asTask.MakeGenericMethod($tItem).Invoke($null, @($op)); $null = $task.Wait(60000)
  $item = $task.Result
  if (-not $item) { Apuntar 'La Store dice que no hay actualizacion'; if (-not $Prueba) { AbrirStore }; exit 0 }
  Apuntar ('Actualizacion encontrada: ' + $item.PackageFamilyName)
  if ($Prueba) { exit 0 }

  # 3. Esperar a que se instale (máx. 10 min) y volver a abrir Cronota
  $hasta = (Get-Date).AddMinutes(10); $ultimo = ''; $quieto = Get-Date
  while ((Get-Date) -lt $hasta) {
    $st = $item.GetCurrentStatus()
    $estado = [string]$st.InstallState
    if ($estado -ne $ultimo) { Apuntar ("Estado: $estado " + [math]::Round($st.PercentComplete) + '%'); $ultimo = $estado; $quieto = Get-Date }
    if ($estado -eq 'Completed') { Start-Sleep -Seconds 1; AbrirCronota; exit 0 }
    if ($estado -in 'Error', 'Canceled') { Apuntar ('Error: ' + $st.ErrorCode); AbrirStore; exit 1 }
    # En cola o en pausa más de 30 s sin moverse: que lo termine la Store a la vista
    if (($estado -in @('Pending', 'ReadyToDownload', 'Paused', 'PausedLowBattery', 'PausedWiFiRecommended', 'PausedWiFiRequired')) -and ((Get-Date) - $quieto).TotalSeconds -gt 30) {
      Apuntar "Parado en $estado"; AbrirStore; exit 1
    }
    Start-Sleep -Milliseconds 700
  }
  Apuntar 'Tarda demasiado'; AbrirStore; exit 1
} catch {
  Apuntar ('Fallo: ' + $_.Exception.Message)
  AbrirStore; exit 1
}
