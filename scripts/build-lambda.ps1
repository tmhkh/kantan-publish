# Lambda パッケージを backend/.lambda_package に作る。
$ErrorActionPreference = "Stop"
$backend = Join-Path (Split-Path -Parent $PSScriptRoot) "backend"
$package = Join-Path $backend ".lambda_package"
$python = Join-Path $backend ".venv\Scripts\python.exe"
if (Test-Path $package) { Remove-Item $package -Recurse -Force }
New-Item -ItemType Directory $package | Out-Null
& $python -m pip install -r (Join-Path $backend "requirements.txt") -t $package --platform manylinux2014_aarch64 --only-binary=:all: --python-version 3.12 --quiet --disable-pip-version-check
if ($LASTEXITCODE -ne 0) { throw "pip install に失敗しました" }
Copy-Item (Join-Path $backend "app") $package -Recurse
Get-ChildItem $package -Recurse -Directory -Filter "__pycache__" | Remove-Item -Recurse -Force
exit 0
