# Bet Manager Lite

Versão simplificada do projeto original do Manus, preservando o layout principal e removendo backend, tRPC, Drizzle e MySQL.

## Stack
- React + Vite
- Tailwind CSS
- Supabase
- Vercel

## Rodando localmente
1. Copie `.env.example` para `.env`
2. Preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`
3. Rode `npm install`
4. Rode `npm run dev`

## Banco no Supabase
Abra o SQL Editor e execute o conteúdo de `supabase_schema.sql`.

## Deploy
Suba o projeto no Vercel e configure as variáveis:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

## O que mudou
- backend removido
- autenticação removida
- persistência via Supabase
- dashboard, apostas, casas, movimentações, relatórios e configurações funcionando no frontend
