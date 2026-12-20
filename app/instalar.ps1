# Claude + Gemini: instala la app en este ordenador (sin permisos de administrador).
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms

function Aviso([string]$texto, [string]$icono = 'Information') {
  [void][System.Windows.Forms.MessageBox]::Show($texto, 'Instalar Claude + Gemini', 'OK', $icono)
}

try {
  $Src  = Split-Path -Parent $PSScriptRoot
  $Base = Join-Path $env:LOCALAPPDATA 'ClaudeGemini'
  $Prof = Join-Path $Base 'perfil'

  if (-not (Test-Path -LiteralPath (Join-Path $Src 'extension\manifest.json'))) {
    Aviso "No encuentro los archivos de la app. Descomprime primero el zip (clic derecho → Extraer todo) y abre Instalar.cmd desde la carpeta descomprimida." 'Error'
    exit 1
  }
  if ($Src.TrimEnd('\') -ieq $Base.TrimEnd('\')) {
    Aviso 'La app ya está instalada aquí. Ábrela desde su icono.'
    exit 0
  }

  # Si la app está abierta, hay que cerrarla antes
  try {
    $abierta = Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" -ErrorAction Stop |
               Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($Prof, [StringComparison]::OrdinalIgnoreCase) -ge 0 }
    if ($abierta) { Aviso 'Cierra la ventana de Claude + Gemini y vuelve a abrir Instalar.cmd.' 'Warning'; exit 1 }
  } catch {}

  New-Item -ItemType Directory -Path $Base -Force | Out-Null
  foreach ($d in @('extension', 'app')) {
    $dst = Join-Path $Base $d
    if (Test-Path -LiteralPath $dst) { Remove-Item -LiteralPath $dst -Recurse -Force }
    Copy-Item -LiteralPath (Join-Path $Src $d) -Destination $dst -Recurse -Force
  }
  Copy-Item -LiteralPath (Join-Path $Src 'version.json') -Destination (Join-Path $Base 'version.json') -Force
  Get-ChildItem -LiteralPath (Join-Path $Base 'extension'), (Join-Path $Base 'app') -Recurse -File |
    Unblock-File -ErrorAction SilentlyContinue

  # Accesos directos: escritorio y menú Inicio
  $sh = New-Object -ComObject WScript.Shell
  $vbs = Join-Path $Base 'app\lanzador.vbs'
  $ico = Join-Path $Base 'app\icono.ico'
  function Acceso([string]$ruta) {
    $l = $sh.CreateShortcut($ruta)
    $l.TargetPath = Join-Path $env:WINDIR 'System32\wscript.exe'
    $l.Arguments = '"' + $vbs + '"'
    $l.WorkingDirectory = Join-Path $Base 'app'
    $l.IconLocation = "$ico,0"
    $l.Description = 'Tu Claude y tu Gemini en una sola ventana'
    $l.Save()
  }
  Acceso (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Claude + Gemini.lnk')
  $menu = Join-Path ([Environment]::GetFolderPath('Programs')) 'Claude + Gemini'
  New-Item -ItemType Directory -Path $menu -Force | Out-Null
  Acceso (Join-Path $menu 'Claude + Gemini.lnk')
  $u = $sh.CreateShortcut((Join-Path $menu 'Desinstalar Claude + Gemini.lnk'))
  $u.TargetPath = Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
  $u.Arguments = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + (Join-Path $Base 'app\desinstalar.ps1') + '"'
  $u.IconLocation = "$ico,0"
  $u.Save()

  Aviso ("Listo: Claude + Gemini está instalada.`n`n" +
    "Tienes el icono en el escritorio y en el menú Inicio (si quieres, clic derecho → Anclar a la barra de tareas).`n`n" +
    "Ahora se abre por primera vez y te explica el único paso que hay que hacer a mano.")
  Start-Process -FilePath (Join-Path $env:WINDIR 'System32\wscript.exe') -ArgumentList ('"' + $vbs + '"')
} catch {
  Aviso ("No se ha podido instalar:`n" + $_.Exception.Message) 'Error'
  exit 1
}
