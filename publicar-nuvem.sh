#!/usr/bin/env bash
set -euo pipefail

cd /home/starley/.gemini/antigravity/scratch/financas-familia

echo "1. Validando build..."
npm run build

echo "2. Atualizando serviço local..."
systemctl --user restart swr-financas.service || true

echo "3. Enviando para a nuvem (GitHub Pages)..."
git add -A
if ! git diff --cached --quiet; then
  DATE_BR=$(date +"%d/%m/%Y %H:%M")
  git commit -m "Atualizacao SWR Financas ($DATE_BR)"
fi
git push origin main

echo ""
echo "✅ SWR Finanças publicado!"
echo "🌐 Web na nuvem: https://lobopmw.github.io/swr-financas/"
echo "💻 Local:        http://localhost:5173/"
