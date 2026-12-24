# Claude + Gemini: abre la app. Antes busca en GitHub si hay una versión nueva y, si la hay, la instala sola.
# Con la app ya abierta sigue mirando (vigilar.ps1) hasta que se cierra.
$ErrorActionPreference = 'Stop'

$Repo   = 'muhammad112000iprefernottosay-collab/claude-gemini-app'
$Base   = Join-Path $env:LOCALAPPDATA 'ClaudeGemini'
$ExtDir = Join-Path $Base 'extension'
$Prof   = Join-Path $Base 'perfil'
$Log    = Join-Path $Base 'registro.txt'
$Marca  = Join-Path $Base 'extension-cargada.txt'   # carpetas de la extensión que usa Chrome
$Vistas = Join-Path $Base 'instrucciones-vistas.txt'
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

# Busca en el perfil de la app las carpetas de la extensión que Chrome tiene cargadas,
# estén donde estén (la carpeta de la app, Descargas, etc.)
function Buscar-Extension {
  $encontradas = New-Object System.Collections.Generic.List[string]
  foreach ($f in @('Default\Secure Preferences', 'Default\Preferences')) {
    $p = Join-Path $Prof $f
    if (-not (Test-Path -LiteralPath $p)) { continue }
    try { $t = [IO.File]::ReadAllText($p) } catch { continue }
    foreach ($m in [regex]::Matches($t, '"path"\s*:\s*"((?:[^"\\]|\\.)*)"')) {
      try { $ruta = [regex]::Unescape($m.Groups[1].Value) } catch { continue }
      if (-not $ruta -or -not [IO.Path]::IsPathRooted($ruta)) { continue }
      try { $man = Join-Path $ruta 'manifest.json' } catch { continue }   # falla si es un disco que ya no está
      if (-not (Test-Path -LiteralPath $man)) { continue }
      try {
        $nombre = [string]((Get-Content -LiteralPath $man -Raw -Encoding UTF8 | ConvertFrom-Json).name)
        if ($nombre -eq 'Claude + Gemini' -and -not $encontradas.Contains($ruta)) { $encontradas.Add($ruta) }
      } catch {}
    }
  }
  return ,$encontradas.ToArray()
}

# Cambia el contenido de una carpeta por el de otra. Si algo falla, deja la de antes.
function Reemplazar([string]$destino, [string]$origen) {
  $destino = $destino.TrimEnd('\')
  $padre = Split-Path -Parent $destino
  $hoja  = Split-Path -Leaf $destino
  $nueva = Join-Path $padre ($hoja + '.nueva')
  $vieja = Join-Path $padre ($hoja + '.vieja')
  if (Test-Path -LiteralPath $nueva) { Remove-Item -LiteralPath $nueva -Recurse -Force }
  if (Test-Path -LiteralPath $vieja) { Remove-Item -LiteralPath $vieja -Recurse -Force }
  Copy-Item -LiteralPath $origen -Destination $nueva -Recurse -Force
  if (Test-Path -LiteralPath $destino) { Rename-Item -LiteralPath $destino -NewName ($hoja + '.vieja') }
  try {
    Rename-Item -LiteralPath $nueva -NewName $hoja
  } catch {
    if ((Test-Path -LiteralPath $vieja) -and -not (Test-Path -LiteralPath $destino)) { Rename-Item -LiteralPath $vieja -NewName $hoja }
    throw
  }
  Get-ChildItem -LiteralPath $destino -Recurse -File -ErrorAction SilentlyContinue | Unblock-File -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $vieja -Recurse -Force -ErrorAction SilentlyContinue
}

# Con la app abierta puede que Windows no deje cambiar la carpeta entera de golpe. Entonces, archivo a archivo, y el
# manifest el último: la extensión no se recarga hasta que lo ve cambiado.
function Copiar-Encima([string]$destino, [string]$origen) {
  foreach ($cosa in @(Get-ChildItem -LiteralPath $origen)) {
    if ($cosa.Name -ne 'manifest.json') { Copy-Item -LiteralPath $cosa.FullName -Destination $destino -Recurse -Force }
  }
  Copy-Item -LiteralPath (Join-Path $origen 'manifest.json') -Destination $destino -Force
}

# $enMarcha: lo llama vigilar.ps1 con la app abierta. Entonces devuelve $false si había versión nueva y no se ha podido poner
function Actualizar([string[]]$carpetas, [bool]$enMarcha) {
  if (-not $enMarcha -and (App-Abierta)) { Log 'La app ya está abierta: no se actualiza ahora.'; return }
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
  } catch {}
  try {
    $remota = Invoke-RestMethod -Uri ("https://raw.githubusercontent.com/$Repo/main/version.json?t=" + [DateTime]::Now.Ticks) -TimeoutSec 8 -UseBasicParsing
  } catch {
    if (-not $enMarcha) { Log ('No se ha podido consultar GitHub: ' + $_.Exception.Message) }   # si no, una línea cada 10 minutos
    return
  }
  $vr = [string]$remota.version
  if (-not $vr) { return }
  $vl = Version-Local
  if ((Comparar $vr $vl) -le 0) { return }

  if ($enMarcha) { Log "Actualizando de $vl a $vr, con la app abierta" } else { Log "Actualizando de $vl a $vr" }
  $fallos = 0
  $tmp = Join-Path $env:TEMP ('claude-gemini-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tmp -Force | Out-Null
  try {
    $zip = Join-Path $tmp 'app.zip'
    Invoke-WebRequest -Uri "https://codeload.github.com/$Repo/zip/refs/heads/main" -OutFile $zip -TimeoutSec 90 -UseBasicParsing
    Expand-Archive -LiteralPath $zip -DestinationPath $tmp -Force
    $src = Get-ChildItem -LiteralPath $tmp -Directory |
           Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'extension\manifest.json') } |
           Select-Object -First 1
    if (-not $src) { throw 'La descarga no tiene la carpeta extension.' }
    $srcExt = Join-Path $src.FullName 'extension'

    # La copia de la app y cada carpeta que Chrome tenga cargada
    $destinos = New-Object System.Collections.Generic.List[string]
    $destinos.Add($ExtDir)
    foreach ($c in $carpetas) { if ($c -and -not ($destinos -contains $c.TrimEnd('\'))) { $destinos.Add($c.TrimEnd('\')) } }
    foreach ($d in $destinos) {
      $hecho = $false
      try { Reemplazar $d $srcExt; $hecho = $true; Log "Extensión actualizada en $d" }
      catch { Log ("No se ha podido actualizar $d : " + $_.Exception.Message) }
      if (-not $hecho -and $enMarcha) {
        try { Copiar-Encima $d $srcExt; $hecho = $true; Log "Extensión actualizada archivo a archivo en $d" }
        catch { Log ("Tampoco archivo a archivo en $d : " + $_.Exception.Message) }
      }
      if (-not $hecho) { $fallos++ }
    }

    $srcApp = Join-Path $src.FullName 'app'
    if (Test-Path -LiteralPath $srcApp) {
      Get-ChildItem -LiteralPath $srcApp -File | ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $Base 'app') -Force }
      Get-ChildItem -LiteralPath (Join-Path $Base 'app') -File -ErrorAction SilentlyContinue | Unblock-File -ErrorAction SilentlyContinue
    }
    # Solo se marca la versión como instalada si todo ha ido bien; si no, se reintenta la próxima vez
    if ($fallos -eq 0) {
      Copy-Item -LiteralPath (Join-Path $src.FullName 'version.json') -Destination (Join-Path $Base 'version.json') -Force
      Log "Actualizada a la versión $vr"
    }
  } catch {
    $fallos++
    Log ('Error al actualizar: ' + $_.Exception.Message)
  } finally {
    Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
  }
  if ($enMarcha) { return ($fallos -eq 0) }
}

function Version-Extension([string]$carpeta) {
  try { return [string]((Get-Content -LiteralPath (Join-Path $carpeta 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version) }
  catch { return '' }
}

# Si Chrome usa otra carpeta (p. ej. Descargas) y está más atrasada que la de la app, la pone al día
function Sincronizar([string[]]$carpetas) {
  if (-not $carpetas -or (App-Abierta)) { return }
  $va = Version-Extension $ExtDir
  if (-not $va) { return }
  foreach ($c in $carpetas) {
    if (-not $c -or ($c.TrimEnd('\') -ieq $ExtDir.TrimEnd('\'))) { continue }
    $vc = Version-Extension $c
    if ($vc -and (Comparar $va $vc) -gt 0) {
      try { Reemplazar $c $ExtDir; Log "Extensión puesta al día en $c ($vc -> $va)" }
      catch { Log ("No se ha podido poner al día $c : " + $_.Exception.Message) }
    }
  }
}

function Leer-Marca {
  if (-not (Test-Path -LiteralPath $Marca)) { return $null }
  try { return ,@(Get-Content -LiteralPath $Marca -Encoding UTF8 | Where-Object { $_ -and (Test-Path -LiteralPath (Join-Path $_ 'manifest.json')) }) }
  catch { return ,@() }
}

function Abrir-App([string]$chrome, [string]$perfilArg) {
  # Modo app: ventana propia, sin pestañas, sin barra de direcciones y sin barra de Chrome
  Start-Process -FilePath $chrome -ArgumentList @($perfilArg, "--app=$Inicio", '--start-maximized', '--no-first-run', '--no-default-browser-check')
}

try {
  New-Item -ItemType Directory -Path $Base -Force | Out-Null
  $chrome = Buscar-Chrome
  if (-not $chrome) {
    Aviso "Para usar la app necesitas Google Chrome. Ahora se abre la página para descargarlo. Cuando lo tengas, vuelve a abrir la app." 'Warning'
    Start-Process 'https://www.google.com/chrome/'
    exit
  }
  $perfilArg = '--user-data-dir="' + $Prof + '"'

  # Lo primero, que la carpeta de la extensión esté entera. Va en otro archivo y protegido: si falla, la app se abre igual
  $yaAbierta = $false
  try { . (Join-Path $PSScriptRoot 'reponer.ps1') } catch { Log ('No se ha podido revisar la carpeta de la extensión: ' + $_.Exception.Message) }
  if ($yaAbierta) { exit }

  # ¿Dónde tiene Chrome cargada la extensión?
  $carpetas = Buscar-Extension
  $cargada = $carpetas.Count -gt 0
  if ($cargada) {
    try { Set-Content -LiteralPath $Marca -Value $carpetas -Encoding UTF8 } catch {}
  } else {
    $guardadas = Leer-Marca
    if ($null -ne $guardadas) { $cargada = $true; $carpetas = $guardadas }
  }

  Actualizar $carpetas
  Sincronizar $carpetas

  if (-not (Test-Path -LiteralPath (Join-Path $ExtDir 'manifest.json'))) {
    Aviso 'Falta una parte de la app. Vuelve a instalarla con Instalar.cmd.' 'Error'
    exit
  }

  if ($cargada) {
    # Y otra vez justo antes de abrir Chrome, por si algo se ha quedado a medias al actualizar
    try { . (Join-Path $PSScriptRoot 'reponer.ps1') } catch { Log ('No se ha podido revisar la carpeta de la extensión: ' + $_.Exception.Message) }
    Abrir-App $chrome $perfilArg
    # Mientras la app esté abierta, este programa se queda mirando si sale una versión nueva y la pone sin cerrarla
    try { . (Join-Path $PSScriptRoot 'vigilar.ps1') } catch { Log ('No se puede actualizar con la app abierta: ' + $_.Exception.Message) }
    exit
  }

  # No se encuentra la extensión. Si ya se enseñaron los pasos, se pregunta en vez de repetirlos.
  if (Test-Path -LiteralPath $Vistas) {
    $r = [System.Windows.Forms.MessageBox]::Show(
      "¿Ya has activado la extensión en Chrome?`n`nSí: se abre la app y no se vuelve a preguntar.`nNo: se abre la página de extensiones para hacerlo.",
      'Claude + Gemini', 'YesNo', 'Question')
    if ($r -eq [System.Windows.Forms.DialogResult]::Yes) {
      try { Set-Content -LiteralPath $Marca -Value '' -Encoding UTF8 } catch {}
      Log 'El usuario confirma que la extensión está cargada.'
      Abrir-App $chrome $perfilArg
      exit
    }
  }

  Log 'Primera vez: hay que activar la extensión.'
  try { Set-Clipboard -Value $ExtDir } catch {}
  try { Set-Content -LiteralPath $Vistas -Value (Get-Date).ToString('s') -Encoding UTF8 } catch {}
  Aviso ("Primera vez (solo se hace una vez):`n`n" +
    "1. Se abre una ventana de Chrome con la página de extensiones.`n" +
    "2. Activa «Modo de desarrollador», arriba a la derecha.`n" +
    "3. Pulsa «Cargar descomprimida».`n" +
    "4. Elige la carpeta «extension». Puedes pegar esta ruta (ya está copiada) o usar la carpeta «extension» de donde descomprimiste el zip:`n$ExtDir`n" +
    "5. En las otras pestañas, inicia sesión en Claude y en Gemini.`n" +
    "6. Cierra esa ventana y vuelve a abrir la app desde su icono. Ya se abrirá como app, sin pestañas.")
  Start-Process -FilePath $chrome -ArgumentList @($perfilArg, '--no-first-run', '--no-default-browser-check',
    'chrome://extensions', 'https://claude.ai/login', 'https://gemini.google.com/app')
} catch {
  Log ('Error: ' + $_.Exception.Message)
  Aviso ("No se ha podido abrir la app:`n" + $_.Exception.Message + "`n`nHay más detalles en $Log") 'Error'
}
