@echo off
cd /d "%~dp0"
python -m pip install -q -r backend\requirements.txt
python backend\main.py
pause
