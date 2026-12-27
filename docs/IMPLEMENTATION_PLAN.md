# Plano de Implementação (Sprints / Prompts SDD)

Use cada fase abaixo como um bloco único de instrução para sua IA de código (Cursor, Copilot, Windsurf, etc.).

## Fase 1 — Infraestrutura & Backend Base
- [ ] Criar `docker-compose.yml` com serviço `mongo` (MongoDB 7 + volume nomeado + healthcheck).
- [ ] Inicializar `apps/api` com TypeScript, Fastify/Express, Zod e Mongoose.
- [ ] Implementar conexão com MongoDB, validação de `.env` e error handler global.
- [ ] Implementar módulo `auth` (`register`, `login`, `me`, middleware JWT).
- **Critério de pronto:** Registro e login funcionando e persistindo usuário no MongoDB Docker.

## Fase 2 — Despensa & Gamificação Core
- [ ] Criar schemas `pantryItems` e `xpEvents` com índices.
- [ ] Implementar `GamificationService` seguindo exatamente `docs/GAMIFICATION.md`.
- [ ] Implementar CRUD de `pantry` incluindo `consume` (idempotente) e `discard`.
- [ ] Implementar `GET /dashboard/summary` com agregação do MongoDB.
- **Critério de pronto:** Consumir um item gera XP, atualiza nível/streak, desbloqueia `primeiro_resgate` e retorna no dashboard.

## Fase 3 — Integrações com APIs Públicas
- [ ] Implementar `GET /catalog/search?q=` integrando com **Open Food Facts** (com timeout e tratamento de erro).
- [ ] Criar schema `recipeCache` com índice TTL de 24h.
- [ ] Implementar `GET /recipes/suggestions` integrando com **TheMealDB**.
- **Critério de pronto:** Busca de produtos e sugestão de receitas funcionando com fallback gracioso se a API externa oscilar.

## Fase 4 — Frontend React (`apps/web`)
- [ ] Configurar Vite + React + TypeScript + Tailwind CSS + TanStack Query + React Router.
- [ ] Criar telas de Login/Cadastro e contexto de autenticação.
- [ ] Criar **Dashboard** (nível/XP, streak, economia do mês, alerta de itens em 3 dias).
- [ ] Criar **Minha Despensa** (lista com badges de cor por validade, filtros e modal de adição com busca na Open Food Facts).
- [ ] Criar **Receitas** e **Perfil/Conquistas**.
- **Critério de pronto:** Fluxo ponta a ponta funcionando no navegador com feedback visual (toast) ao ganhar XP/badge.

## Fase 5 — Polimento para o GitHub
- [ ] Escrever `README.md` com stack, print/GIF, diagrama da arquitetura e instruções de `docker compose up`.
- [ ] Adicionar script de `seed` opcional para popular itens próximos do vencimento para demonstração rápida.