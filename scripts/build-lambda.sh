#!/usr/bin/env bash
# Lambda パッケージを backend/.lambda_package に作る。
set -euo pipefail
backend="$(cd "$(dirname "$0")/../backend" && pwd)"
package="$backend/.lambda_package"
rm -rf "$package"
mkdir -p "$package"
python -m pip install -r "$backend/requirements.txt" -t "$package" \
  --platform manylinux2014_aarch64 --only-binary=:all: --python-version 3.12 \
  --quiet --disable-pip-version-check
cp -r "$backend/app" "$package/"
find "$package" -type d -name __pycache__ -prune -exec rm -rf {} +
