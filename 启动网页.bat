@echo off
chcp 65001 >nul
setlocal
title 启动网页服务

cd /d "%~dp0"

:: 确保 Node.js / npm 在 PATH 中
where npm >nul 2>&1
if errorlevel 1 (
    if exist "C:\Program Files\nodejs\npm.cmd" (
        set "PATH=C:\Program Files\nodejs;%PATH%"
    )
)

where npm >nul 2>&1
if errorlevel 1 (
    echo [错误] 未找到 Node.js / npm，请确认已正确安装 Node.js。
    pause
    exit /b 1
)

:: 如果 3000 端口已经在运行，直接打开网页
netstat -ano | findstr /C:":3000 " | findstr /C:"LISTENING" >nul 2>&1
if not errorlevel 1 (
    echo 检测到服务已在运行，正在打开网页 http://localhost:3000 ...
    start "" "http://localhost:3000"
    timeout /t 2 /nobreak >nul
    exit /b 0
)

:: 如果缺少依赖则自动安装
if not exist "node_modules" (
    echo 首次运行，正在安装依赖，请稍候...
    call npm install
    if errorlevel 1 (
        echo.
        echo [错误] 依赖安装失败，请检查上方报错信息。
        pause
        exit /b 1
    )
)

echo ==================================================
echo   正在启动本地服务，启动后将自动打开浏览器...
echo   访问地址: http://localhost:3000
echo   提示: 使用期间请保持此窗口开启，关闭窗口即停止服务
echo ==================================================
echo.

call npm run dev -- --open
if errorlevel 1 (
    echo.
    echo [错误] 服务启动失败，请检查上方报错信息。
    pause
    exit /b 1
)
