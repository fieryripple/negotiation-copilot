@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在创建虚拟环境并安装依赖，第一次需要几分钟...
python -m venv .venv
if errorlevel 1 goto fail
".venv\Scripts\python.exe" -m pip install -q --disable-pip-version-check -r requirements.txt
if errorlevel 1 goto fail
echo.
echo 依赖安装完成。以后双击 同步.bat 即可。
pause
exit /b 0
:fail
echo 安装失败：请确认已安装 Python 3.10+ 并加入 PATH。
pause
exit /b 1
