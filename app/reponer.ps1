# Lo ejecuta lanzador.ps1 cada vez que se abre la app, antes de buscar versiones nuevas. Deja entera la carpeta desde
# la que Chrome carga la extensión: si falta (por ejemplo, porque se ha vaciado Descargas) o le faltan archivos, la
# vuelve a poner. Sin esa carpeta Chrome quita la extensión sin decir nada, y con ella vuelve con todos sus datos.
# Usa las rutas y las funciones de lanzador.ps1. Si algo falla aquí, la app se abre igual.

# Con dos dobles clics seguidos, el segundo espera a que el primero acabe. Si no, uno podía estar cambiando los
# archivos mientras el otro ya abría Chrome, y la extensión se quedaba sin cargar.
$cerrojo = New-Object System.Threading.Mutex($false, 'ClaudeGeminiLanzador')
$solo = $true
try { $solo = $cerrojo.WaitOne(0) } catch { $solo = $true }
if (-not $solo) {
  Log 'Ya se estaba abriendo: se espera a que termine.'
  try { [void]$cerrojo.WaitOne(120000) } catch {}
  if (App-Abierta) { $yaAbierta = $true; return }
}

# ¿Está entera? Se entiende su manifest, es el de esta app y están todos los archivos que nombra
function Sana([string]$carpeta) {
  try {
    $man = Join-Path $carpeta 'manifest.json'
    if (-not (Test-Path -LiteralPath $man)) { return $false }
    $m = Get-Content -LiteralPath $man -Raw -Encoding UTF8 | ConvertFrom-Json
    if ([string]$m.name -ne 'Claude + Gemini') { return $false }
    $nombrados = @($m.background.service_worker)
    foreach ($cs in $m.content_scripts) { $nombrados += $cs.js; $nombrados += $cs.css }
    foreach ($n in $nombrados) {
      if ($n -and -not (Test-Path -LiteralPath (Join-Path $carpeta $n))) { return $false }
    }
    return $true
  } catch { return $false }
}

# Las carpetas de la extensión que Chrome tiene apuntadas, existan o no: las que vio el lanzador la última vez y las
# que dice el perfil. Solo cuentan las que se llaman «extension», para no tocar nunca otra cosa.
$apuntadas = @()
$leidas = @()
if (Test-Path -LiteralPath $Marca) { $leidas += @(Get-Content -LiteralPath $Marca -Encoding UTF8) }
foreach ($pf in @('Default\Secure Preferences', 'Default\Preferences')) {
  $pr = Join-Path $Prof $pf
  if (-not (Test-Path -LiteralPath $pr)) { continue }
  foreach ($mt in [regex]::Matches([IO.File]::ReadAllText($pr), '"path"\s*:\s*"((?:[^"\\]|\\.)*)"')) {
    try { $leidas += [regex]::Unescape($mt.Groups[1].Value) } catch {}
  }
}
foreach ($le in $leidas) {
  if (-not $le) { continue }
  $ca = ([string]$le).Trim().TrimEnd('\')
  if (-not $ca -or -not [IO.Path]::IsPathRooted($ca)) { continue }
  if ([IO.Path]::GetFileName($ca) -ne 'extension') { continue }
  if ($ca -ne $ExtDir -and $apuntadas -notcontains $ca) { $apuntadas += $ca }
}

# La copia de la app, de donde sale todo lo demás. Si está mal, vale otra que esté entera; si no hay ninguna, se
# olvida qué versión hay para que el lanzador la descargue otra vez ahora mismo.
if (-not (Sana $ExtDir)) {
  $buena = $null
  foreach ($ca in $apuntadas) { if (-not $buena -and (Sana $ca)) { $buena = $ca } }
  if ($buena) {
    Reemplazar $ExtDir $buena
    Log "La copia de la app estaba mal: se ha rehecho desde $buena"
  } else {
    Remove-Item -LiteralPath (Join-Path $Base 'version.json') -Force -ErrorAction SilentlyContinue
    Log 'La copia de la app estaba mal: se vuelve a descargar.'
  }
}

# Y las que usa Chrome
if (Sana $ExtDir) {
  foreach ($ca in $apuntadas) {
    if (Sana $ca) { continue }
    try {
      $man = Join-Path $ca 'manifest.json'
      if (Test-Path -LiteralPath $man) {
        # Hay otra extensión distinta en ese sitio: no es nuestra y no se toca
        $otro = ''
        try { $otro = [string]((Get-Content -LiteralPath $man -Raw -Encoding UTF8 | ConvertFrom-Json).name) } catch {}
        if ($otro -and $otro -ne 'Claude + Gemini') { continue }
      }
      New-Item -ItemType Directory -Path ([IO.Path]::GetDirectoryName($ca)) -Force | Out-Null
      Reemplazar $ca $ExtDir
      Log "Faltaba la carpeta desde la que Chrome carga la extensión y se ha repuesto: $ca"
    } catch { Log ("No se ha podido reponer $ca : " + $_.Exception.Message) }
  }
}
