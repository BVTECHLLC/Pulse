@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set "PYTHONUTF8=1"
set "PY=python"
where python >nul 2>nul || set "PY=py -3.12"
%PY% -m venv .desktop-venv || exit /b 1
".desktop-venv\Scripts\python.exe" -m pip install --only-binary=:all: -r requirements-windows.txt || exit /b 1
".desktop-venv\Scripts\python.exe" -m unittest test_bvtech_signature || exit /b 1
".desktop-venv\Scripts\python.exe" build_windows.py || exit /b 1
echo Verified: "%~dp0dist\verified\BVTech-CommandCenter.exe"
