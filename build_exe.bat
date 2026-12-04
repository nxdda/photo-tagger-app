@echo off
echo ============================================================
echo   Building PMD Photo Reviewer ^& Tagging Studio (.exe)
echo ============================================================
echo.

py build_exe.py
if %ERRORLEVEL% NEQ 0 (
  echo.
  echo Build FAILED!
  pause
  exit /b 1
)

echo.
pause
