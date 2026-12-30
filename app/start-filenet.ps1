# FileNet Windows Launcher (UTF-8)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$AppDir = $PSScriptRoot
$Entry = Join-Path $AppDir 'server\index.mjs'

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host '[FileNet] 未检测到 Node.js，请先安装 Node.js 20 或更高版本。' -ForegroundColor Red
    exit 1
}

if (-not (Test-Path -LiteralPath $Entry)) {
    Write-Host "[FileNet] 未找到入口文件：$Entry" -ForegroundColor Red
    exit 1
}

Write-Host '[FileNet] 检查并自动启动 Umi-OCR...' -ForegroundColor DarkCyan
& node (Join-Path $AppDir 'server\start-umi.mjs')

Write-Host '[FileNet] 正在启动服务（已开启服务端代码热重启）...' -ForegroundColor Cyan
& node --watch --watch-path=server $Entry
exit $LASTEXITCODE
