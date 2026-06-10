@echo off
echo =============================================
echo  J.A.R.V.I.S - Instalar modulos Python
echo =============================================
echo.
echo Instalando Whisper (STT) + Qwen3-TTS...
echo.
pip install -r "%~dp0python-backend\requirements.txt"
echo.
echo Si quieres usar GPU, instala:
echo   pip install torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cu118
echo.
echo Hecho!
pause
