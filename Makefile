# Game Sihir — perintah pengembangan
# Jalankan `make` atau `make help` untuk melihat daftar target.

.DEFAULT_GOAL := help
.PHONY: help install dev build preview typecheck check clean

node_modules: package.json package-lock.json
	npm install
	@touch node_modules

help: ## Tampilkan daftar perintah
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-10s\033[0m %s\n", $$1, $$2}'

install: node_modules ## Pasang dependensi (npm install)

dev: node_modules ## Jalankan server pengembangan dengan hot-reload
	npm run dev

build: node_modules ## Typecheck lalu build versi rilis ke dist/
	npm run build

preview: build ## Sajikan hasil build dari dist/
	npm run preview

typecheck: node_modules ## Periksa tipe TypeScript tanpa build
	npm run typecheck

check: build ## Alias build (build sudah termasuk typecheck), dipakai sebelum commit

clean: ## Hapus hasil build
	rm -rf dist
