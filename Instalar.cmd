@echo off
rem Instala Claude + Gemini en este ordenador.
if not exist "%~dp0app\instalar.ps1" (
  echo.
  echo  Descomprime primero el zip ^(clic derecho - Extraer todo^) y abre
  echo  Instalar.cmd desde la carpeta descomprimida.
  echo.
  pause
  exit /b 1
)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0app\instalar.ps1"
