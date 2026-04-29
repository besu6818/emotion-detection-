@echo off
REM Facial Emotion App - Setup Virtual Environment
REM Run this first time only!

cd /d "c:\Projects\Facial_Emotion_Project"

echo Creating virtual environment...
python -m venv venv

echo Activating venv...
call venv\Scripts\activate.bat

echo Upgrading pip...
python -m pip install --upgrade pip

echo Installing dependencies...
pip install -r backend\requirements.txt

REM Install additional deps if needed (tkinter usually built-in)
pip install opencv-python pillow numpy

echo.
echo ✅ Setup complete!
echo.
echo To run: venv\Scripts\activate.bat && python app.py
echo.
pause

