@echo off
setlocal
set "AFTERFX=%AE_EXE%"
if not defined AFTERFX set "AFTERFX=%ProgramFiles%\Adobe\Adobe After Effects 2024\Support Files\AfterFX.exe"
if not exist "%AFTERFX%" set "AFTERFX=%ProgramFiles%\Adobe\Adobe After Effects 2025\Support Files\AfterFX.exe"
if not exist "%AFTERFX%" set "AFTERFX=%ProgramFiles%\Adobe\Adobe After Effects 2023\Support Files\AfterFX.exe"
if not exist "%AFTERFX%" (
  echo After Effects not found. Set AE_EXE to the AfterFX.exe path.
  exit /b 1
)
"%AFTERFX%" -r "%~dp0ae-selftest.jsx"
