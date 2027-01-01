#!/usr/bin/env bash
# 重新构建发布物：docs/ 为标准网页源，repo.json 为单文件内联源
set -e
cd "$(dirname "$0")"
python3 tools/make_source.py source -o docs
python3 tools/make_source.py source --inline repo.json
echo "已生成 docs/ 与 repo.json"
