#!/bin/bash
set -e
ROOT="/Users/wy/Desktop/智能建造/smart-construction-platform"

if [ ! -x "$ROOT/tools/bin/pdf_engine" ]; then
  echo ">>> 编译 macOS 原生 PDFKit + Vision 引擎..."
  mkdir -p "$ROOT/tools/bin"
  swiftc -O "$ROOT/tools/pdf_engine.swift" -o "$ROOT/tools/bin/pdf_engine" \
    -framework PDFKit -framework AppKit -framework Vision -framework CoreGraphics
fi

if [ ! -f "$ROOT/data/smart_construction.db" ]; then
  echo ">>> 首次运行，正在基于本地 7.9GB 资料构建 SQLite FTS5 知识库..."
  python3 "$ROOT/scripts/build_knowledge_base.py"
fi

# 自动检测并拉起本机 Ollama 离线模型服务（如已安装且未运行）
if ! curl -s --max-time 1 http://127.0.0.1:11434/api/tags >/dev/null 2>&1; then
  OLLAMA_BIN=""
  if [ -x "/Applications/Ollama.app/Contents/Resources/ollama" ]; then
    OLLAMA_BIN="/Applications/Ollama.app/Contents/Resources/ollama"
  elif command -v ollama >/dev/null 2>&1; then
    OLLAMA_BIN="$(command -v ollama)"
  fi
  if [ -n "$OLLAMA_BIN" ]; then
    echo ">>> 自动启动本机 Ollama 离线大模型服务 (127.0.0.1:11434)..."
    nohup "$OLLAMA_BIN" serve >/tmp/ollama_smartbuild.log 2>&1 &
    sleep 1
  fi
fi

echo ">>> 启动智能建造 AI 五大应用本地平台..."
PORT="${PORT:-8899}" python3 "$ROOT/server/app.py"
