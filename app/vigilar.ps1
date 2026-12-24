# Lo ejecuta lanzador.ps1 cuando ya ha abierto la app. Mientras esté abierta mira cada 10 minutos si hay una versión
# nueva y, si la hay, cambia los archivos. La extensión lo nota y se recarga sola en un momento en que no moleste
# (mirarDisco en extension/background.js). Al cerrar la app, termina. Usa las rutas y las funciones de lanzador.ps1.
$cada = 600
$trasFallo = 3600

# Se suelta el turno que cogió reponer.ps1. Si no, otro doble clic en el icono se quedaría esperando a este programa
try { while ($true) { $cerrojo.ReleaseMutex() } } catch {}

# Basta con que vigile uno, aunque se abran varias ventanas
$guardia = New-Object System.Threading.Mutex($false, 'ClaudeGeminiVigila')
$meToca = $true
try { $meToca = $guardia.WaitOne(0) } catch { $meToca = $true }

if ($meToca) { Start-Sleep -Seconds 60 }
while ($meToca -and (App-Abierta)) {
  $espera = $cada
  # Con el turno cogido, para no cambiar los archivos a la vez que otro lanzador
  $turno = $true
  try { $turno = $cerrojo.WaitOne(0) } catch { $turno = $true }
  if ($turno) {
    try { if ((Actualizar $carpetas $true) -eq $false) { $espera = $trasFallo } }
    catch { $espera = $trasFallo; Log ('Error al actualizar con la app abierta: ' + $_.Exception.Message) }
    try { $cerrojo.ReleaseMutex() } catch {}
  }
  Start-Sleep -Seconds $espera
}
