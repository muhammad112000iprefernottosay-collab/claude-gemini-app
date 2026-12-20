# Claude + Gemini: abre la app. Antes busca en GitHub si hay una versión nueva y, si la hay, la instala sola.
$ErrorActionPreference = 'Stop'

$Repo   = 'muhammad112000iprefernottosay-collab/claude-gemini-app'
$Base   = Join-Path $env:LOCALAPPDATA 'ClaudeGemini'
$ExtDir = Join-Path $Base 'extension'
$Prof   = Join-Path $Base 'perfil'
$Log    = Join-Path $Base 'registro.txt'
$Inicio = 'https://claude.ai/new'

Add-Type -AssemblyName System.Windows.Forms

function Log([string]$m) {
  try { Add-Content -Path $Log -Value ('{0:yyyy-MM-dd HH:mm:ss}  {1}' -f (Get-Date), $m) -Encoding UTF8 } catch {}
}
function Aviso([string]$texto, [string]$icono = 'Information') {
  [void][System.Windows.Forms.MessageBox]::Show($texto, 'Claude + Gemini', 'OK', $icono)
}

function Buscar-Chrome {
  $rutas = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
  )
  foreach ($r in $rutas) { if ($r -and (Test-Path -LiteralPath $r)) { return $r } }
  foreach ($k in @('HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe',
                   'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe')) {
    try {
      $v = (Get-ItemProperty -Path $k -ErrorAction Stop).'(default)'
      if ($v -and (Test-Path -LiteralPath $v)) { return $v }
    } catch {}
  }
  return $null
}

function Version-Local {
  try { return [string]((Get-Content -LiteralPath (Join-Path $Base 'version.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version) }
  catch { return '0' }
}

function Comparar([string]$a, [string]$b) {
  $pa = $a.Split('.'); $pb = $b.Split('.')
  $n = [Math]::Max($pa.Count, $pb.Count)
  for ($i = 0; $i -lt $n; $i++) {
    $x = 0; $y = 0
    if ($i -lt $pa.Count) { [void][int]::TryParse($pa[$i], [ref]$x) }
    if ($i -lt $pb.Count) { [void][int]::TryParse($pb[$i], [ref]$y) }
    if ($x -gt $y) { return 1 }
    if ($x -lt $y) { return -1 }
  }
  return 0
}

# ¿Está ya abierta la app? (Chrome con el perfil de la app)
function App-Abierta {
  try {
    $p = Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" -ErrorAction Stop |
         Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($Prof, [StringComparison]::OrdinalIgnoreCase) -ge 0 }
    return [bool]$p
  } catch { return $false }
}

function Actualizar {
  if (App-Abierta) { Log 'La app ya está abierta: no se actualiza ahora.'; return }
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
  } catch {}
  try {
    $remota = Invoke-RestMethod -Uri ("https://raw.githubusercontent.com/$Repo/main/version.json?t=" + [DateTime]::Now.Ticks) -TimeoutSec 8 -UseBasicParsing
  } catch { Log ('No se ha podido consultar GitHub: ' + $_.Exception.Message); return }
  $vr = [string]$remota.version
  if (-not $vr) { return }
  $vl = Version-Local
  if ((Comparar $vr $vl) -le 0) { return }

  Log "Actualizando de $vl a $vr"
  $tmp = Join-Path $env:TEMP ('claude-gemini-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tmp -Force | Out-Null
  $vieja = Join-Path $Base 'extension.vieja'
  $nueva = Join-Path $Base 'extension.nueva'
  try {
    $zip = Join-Path $tmp 'app.zip'
    Invoke-WebRequest -Uri "https://codeload.github.com/$Repo/zip/refs/heads/main" -OutFile $zip -TimeoutSec 90 -UseBasicParsing
    Expand-Archive -LiteralPath $zip -DestinationPath $tmp -Force
    $src = Get-ChildItem -LiteralPath $tmp -Directory |
           Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'extension\manifest.json') } |
           Select-Object -First 1
    if (-not $src) { throw 'La descarga no tiene la carpeta extension.' }

    if (Test-Path -LiteralPath $nueva) { Remove-Item -LiteralPath $nueva -Recurse -Force }
    Copy-Item -LiteralPath (Join-Path $src.FullName 'extension') -Destination $nueva -Recurse -Force
    if (Test-Path -LiteralPath $vieja) { Remove-Item -LiteralPath $vieja -Recurse -Force }
    if (Test-Path -LiteralPath $ExtDir) { Rename-Item -LiteralPath $ExtDir -NewName 'extension.vieja' }
    Rename-Item -LiteralPath $nueva -NewName 'extension'

    $srcApp = Join-Path $src.FullName 'app'
    if (Test-Path -LiteralPath $srcApp) {
      Get-ChildItem -LiteralPath $srcApp -File | ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $Base 'app') -Force }
    }
    Copy-Item -LiteralPath (Join-Path $src.FullName 'version.json') -Destination (Join-Path $Base 'version.json') -Force
    Get-ChildItem -LiteralPath $ExtDir, (Join-Path $Base 'app') -Recurse -File -ErrorAction SilentlyContinue |
      Unblock-File -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $vieja -Recurse -Force -ErrorAction SilentlyContinue
    Log "Actualizada a la versión $vr"
  } catch {
    Log ('Error al actualizar: ' + $_.Exception.Message)
    if (-not (Test-Path -LiteralPath (Join-Path $ExtDir 'manifest.json')) -and (Test-Path -LiteralPath $vieja)) {
      if (Test-Path -LiteralPath $ExtDir) { Remove-Item -LiteralPath $ExtDir -Recurse -Force -ErrorAction SilentlyContinue }
      Rename-Item -LiteralPath $vieja -NewName 'extension'
      Log 'Se ha recuperado la versión anterior.'
    }
  } finally {
    Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
  }
}

# ¿Está cargada la extensión en el perfil de la app?
function Extension-Cargada {
  $aguja = $ExtDir.Replace('\', '\\')
  foreach ($f in @('Default\Secure Preferences', 'Default\Preferences')) {
    $p = Join-Path $Prof $f
    if (Test-Path -LiteralPath $p) {
      try {
        $t = [IO.File]::ReadAllText($p)
        if ($t.IndexOf($aguja, [StringComparison]::OrdinalIgnoreCase) -ge 0) { return $true }
      } catch {}
    }
  }
  return $false
}

try {
  New-Item -ItemType Directory -Path $Base -Force | Out-Null
  $chrome = Buscar-Chrome
  if (-not $chrome) {
    Aviso "Para usar la app necesitas Google Chrome. Ahora se abre la página para descargarlo. Cuando lo tengas, vuelve a abrir la app." 'Warning'
    Start-Process 'https://www.google.com/chrome/'
    exit
  }

  Actualizar

  if (-not (Test-Path -LiteralPath (Join-Path $ExtDir 'manifest.json'))) {
    Aviso 'Falta una parte de la app. Vuelve a instalarla con Instalar.cmd.' 'Error'
    exit
  }

  $perfilArg = '--user-data-dir="' + $Prof + '"'

  if (-not (Extension-Cargada)) {
    Log 'Primera vez: hay que activar la extensión.'
    try { Set-Clipboard -Value $ExtDir } catch {}
    Aviso ("Primera vez (solo se hace una vez):`n`n" +
      "1. Se abre una ventana de Chrome con la página de extensiones.`n" +
      "2. Activa «Modo de desarrollador», arriba a la derecha.`n" +
      "3. Pulsa «Cargar descomprimida».`n" +
      "4. En la ventana para elegir carpeta, haz clic en la barra de arriba, pega con Ctrl+V (la ruta ya está copiada), pulsa Enter y luego «Seleccionar carpeta».`n" +
      "5. En las otras pestañas, inicia sesión en Claude y en Gemini.`n" +
      "6. Cierra esa ventana y vuelve a abrir la app desde su icono.`n`n" +
      "Si la página de extensiones no aparece, escribe chrome://extensions en la barra de direcciones.`n" +
      "La ruta que hay que pegar es:`n$ExtDir")
    Start-Process -FilePath $chrome -ArgumentList @($perfilArg, '--no-first-run', '--no-default-browser-check',
      'chrome://extensions', 'https://claude.ai/login', 'https://gemini.google.com/app')
    exit
  }

  Start-Process -FilePath $chrome -ArgumentList @($perfilArg, "--app=$Inicio", '--no-first-run', '--no-default-browser-check')
} catch {
  Log ('Error: ' + $_.Exception.Message)
  Aviso ("No se ha podido abrir la app:`n" + $_.Exception.Message + "`n`nHay más detalles en $Log") 'Error'
}
