@echo off
echo =============================================
echo  J.A.R.V.I.S Desktop - Inicio rapido
echo =============================================
echo.
echo [1/2] Instalando dependencias Node.js...
cd /d "%~dp0"
call npm install
echo.
echo [2/2] Iniciando J.A.R.V.I.S...
echo.
echo   Chat: OpenRouter (Gemma 4)
echo   Voz:  Navegador (Win + Python Whisper si instalado)
echo.
npx electron .
pause
