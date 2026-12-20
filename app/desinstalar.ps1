# Claude + Gemini: quita la app de este ordenador.
Add-Type -AssemblyName System.Windows.Forms
$Base = Join-Path $env:LOCALAPPDATA 'ClaudeGemini'
$Prof = Join-Path $Base 'perfil'
$titulo = 'Desinstalar Claude + Gemini'

$r = [System.Windows.Forms.MessageBox]::Show(
  "¿Quitar Claude + Gemini de este ordenador?`n`n" +
  "Se borran la app, sus iconos y su perfil: las sesiones iniciadas dentro de la app y la memoria compartida guardada en ella. " +
  "Si quieres conservar la memoria, antes ábrela y pulsa ☰ → Ajustes → Exportar copia.`n`n" +
  "Tus cuentas de Claude y Gemini y sus chats no se tocan.",
  $titulo, 'YesNo', 'Question')
if ($r -ne 'Yes') { exit }

try {
  $abierta = Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" -ErrorAction Stop |
             Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($Prof, [StringComparison]::OrdinalIgnoreCase) -ge 0 }
  if ($abierta) {
    [void][System.Windows.Forms.MessageBox]::Show('Cierra antes la ventana de Claude + Gemini y vuelve a intentarlo.', $titulo, 'OK', 'Warning')
    exit
  }
} catch {}

Set-Location -LiteralPath $env:TEMP
Remove-Item -LiteralPath (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Claude + Gemini.lnk') -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath (Join-Path ([Environment]::GetFolderPath('Programs')) 'Claude + Gemini') -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath $Base -Recurse -Force -ErrorAction SilentlyContinue

if (Test-Path -LiteralPath $Base) {
  [void][System.Windows.Forms.MessageBox]::Show("Casi todo está quitado, pero queda la carpeta:`n$Base`nPuedes borrarla a mano.", $titulo, 'OK', 'Warning')
} else {
  [void][System.Windows.Forms.MessageBox]::Show('Claude + Gemini se ha quitado de este ordenador.', $titulo, 'OK', 'Information')
}
