# 🥗 SalvaDespensa

Aplicação web full-stack gamificada para controle de despensa e combate ao desperdício de alimentos. Cadastre produtos manualmente ou via **Open Food Facts**, acompanhe datas de validade, descubra receitas reais com o que está perto de vencer (**TheMealDB**) e ganhe **XP**, níveis, *streaks* e conquistas ao resgatar alimentos antes de estragarem.

---

## ✨ Principais Funcionalidades

- **Autenticação JWT:** cadastro, login e sessão autenticada por usuário.
- **Gestão de Despensa (`pantryItems`):** CRUD completo com alertas visuais por data de validade civil (`YYYY-MM-DD`).
- **Busca de Produtos:** integração proxy com a API pública do **Open Food Facts** com timeout e fallback gracioso.
- **Sugestão de Receitas:** cruzamento automático dos ingredientes próximos do vencimento com a **TheMealDB** (dicionário PT→EN + cache com TTL de 24h no MongoDB).
- **Motor de Gamificação:** cálculo determinístico de XP (`+50` crítico, `+25` atento, `+10` antecipado), níveis, *streak* de dias sem desperdício, economia estimada (R$), *badges* e trilha de auditoria em `xpEvents`.
- **Dashboard:** métricas agregadas diretamente via MongoDB Aggregation Pipeline.

---

## 🛠️ Stack Tecnológica

| Camada | Tecnologias |
| :--- | :--- |
| **Backend (`apps/api`)** | Node.js, TypeScript, Fastify 5, Zod, Mongoose, JWT, bcryptjs, Vitest |
| **Frontend (`apps/web`)** | React, TypeScript, Vite, Tailwind CSS, TanStack Query, React Router, Lucide Icons *(em implementação na Fase 4)* |
| **Banco de Dados** | MongoDB 7 via Docker Compose (volume nomeado + healthcheck) |
| **APIs Públicas** | [Open Food Facts](https://world.openfoodfacts.org/) & [TheMealDB](https://www.themealdb.com/) |

---

## 🏗️ Arquitetura

```mermaid
flowchart LR
  Web["Frontend (apps/web)<br/>React + Vite + Tailwind"] -->|HTTP / JWT| API["Backend (apps/api)<br/>Fastify + TypeScript + Zod"]
  API -->|Mongoose| Mongo[("MongoDB 7<br/>Docker Compose")]
  API -->|Proxy busca produtos| OFF["Open Food Facts API"]
  API -->|Receitas + Cache 24h| MealDB["TheMealDB API"]
```

### Estrutura do Projeto

```text
salva-despensa/
├── apps/
│   ├── api/
│   │   ├── src/
│   │   │   ├── config/        # validação de .env e conexão MongoDB
│   │   │   ├── lib/           # AppError, helpers JWT
│   │   │   ├── middlewares/   # autenticação JWT e error handler global
│   │   │   ├── modules/
│   │   │   │   ├── auth/         # schema users, serviço, rotas e testes
│   │   │   │   ├── pantry/       # schema pantryItems, CRUD, consume/discard e testes
│   │   │   │   ├── catalog/      # proxy Open Food Facts com timeout e fallback
│   │   │   │   ├── recipes/      # integração TheMealDB, dicionário PT→EN e recipeCache (TTL 24h)
│   │   │   │   ├── gamification/ # schema xpEvents, regras XP/streak/badges e perfil
│   │   │   │   └── dashboard/    # agregação MongoDB para resumo e itens urgentes
│   │   │   ├── app.ts         # factory do servidor Fastify
│   │   │   └── server.ts      # entrypoint HTTP
│   │   └── package.json
│   └── web/                   # Frontend React (Fase 4)
├── docs/                      # Especificações SDD do projeto
├── docker-compose.yml         # MongoDB 7 com persistência e healthcheck
└── package.json               # Monorepo com npm workspaces
```

---

## 📋 Checklist de Implementação

Acompanhamento baseado no plano em [`docs/IMPLEMENTATION_PLAN.md`](./docs/IMPLEMENTATION_PLAN.md):

### ✅ Fase 1 — Infraestrutura & Backend Base
- [x] Criar `docker-compose.yml` com serviço `mongo` (MongoDB 7 + volume nomeado + healthcheck)
- [x] Inicializar `apps/api` com TypeScript, Fastify, Zod e Mongoose
- [x] Implementar conexão com MongoDB, validação de `.env` e error handler global estruturado
- [x] Implementar módulo `auth` (`POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` e middleware JWT)
- [x] Testes automatizados unitários e de integração validados contra MongoDB Docker

### ✅ Fase 2 — Despensa & Gamificação Core
- [x] Criar schemas `pantryItems` e `xpEvents` com índices
- [x] Implementar `GamificationService` seguindo `docs/GAMIFICATION.md`
- [x] Implementar CRUD de `pantry` (incluindo edição `PATCH /pantry/:id`, `consume` idempotente e `discard`)
- [x] Implementar `GET /api/dashboard/summary` com agregação do MongoDB e `GET /api/gamification/profile`
- [x] Testes unitários e de integração da Fase 2

### ✅ Fase 3 — Integrações com APIs Públicas
- [x] Implementar `GET /api/catalog/search?q=` integrando com **Open Food Facts** (com timeout de 5s e tratamento de erro)
- [x] Criar schema `recipeCache` com índice TTL de 24h
- [x] Implementar dicionário interno PT→EN e `GET /api/recipes/suggestions` + detalhes da receita via **TheMealDB**
- [x] Testes automatizados das integrações e fallbacks

### ⬜ Fase 4 — Frontend React (`apps/web`)
- [ ] Configurar Vite + React + TypeScript + Tailwind CSS + TanStack Query + React Router
- [ ] Criar telas de Login/Cadastro e contexto de autenticação
- [ ] Criar **Dashboard** (nível/XP, streak, economia estimada, alerta de itens em 3 dias)
- [ ] Criar **Minha Despensa** (lista com badges por validade, filtros, edição e modal com busca Open Food Facts)
- [ ] Criar **Receitas** (com modal de detalhes) e **Perfil/Conquistas** com feedback visual (toast) de XP/badges

### ⬜ Fase 5 — Polimento para o GitHub
- [ ] Atualizar `README.md` final com prints/GIF da interface funcionando
- [ ] Adicionar script de `seed` opcional para popular itens próximos do vencimento para demonstração rápida

---

## 🚀 Como Rodar Localmente

### Pré-requisitos
- **Node.js** 20+ e **npm**
- **Docker** e **Docker Compose**

### 1. Subir o MongoDB via Docker Compose
```bash
docker compose up -d
```
Verifique se o container está saudável (`healthy`):
```bash
docker compose ps
```

### 2. Configurar variáveis de ambiente da API
Copie o arquivo de exemplo caso ainda não tenha criado `apps/api/.env`:
```bash
cp apps/api/.env.example apps/api/.env
```

### 3. Instalar dependências
```bash
npm install
```

### 4. Executar a API em modo desenvolvimento
```bash
npm run dev:api
```
A API estará disponível em `http://localhost:3333/api` (healthcheck em `GET /api/health`).

### 5. Rodar os testes e checagens
```bash
# Typecheck e build
npm run typecheck:api
npm run build:api

# Todos os testes (unitários + integração com MongoDB)
npm run test:api

# Apenas testes unitários (sem precisar do MongoDB)
npm run test:api:unit
```

---

## 🔌 Endpoints Disponíveis Atualmente

Base URL local: `http://localhost:3333/api`

| Método | Rota | Auth | Descrição |
| :--- | :--- | :---: | :--- |
| `GET` | `/health` | Pública | Status da API e conexão com o MongoDB |
| `POST` | `/auth/register` | Pública | Cadastro de usuário e emissão de JWT (`201` / `409`) |
| `POST` | `/auth/login` | Pública | Autenticação por e-mail/senha (`200` / `401`) |
| `GET` | `/auth/me` | Bearer JWT | Dados públicos do usuário autenticado (`200` / `401`) |
| `GET` | `/pantry` | Bearer JWT | Lista itens da despensa (`status`, `category`, `sort`) |
| `POST` | `/pantry` | Bearer JWT | Cadastra novo item na despensa (`201`) |
| `PATCH` | `/pantry/:id` | Bearer JWT | Edita campos de um item ativo (`200` / `404` / `409`) |
| `PATCH` | `/pantry/:id/consume` | Bearer JWT | Consome item (idempotente), calcula XP/nível/streak/badges (`200` / `409`) |
| `PATCH` | `/pantry/:id/discard` | Bearer JWT | Descarta item e reseta o streak (`200` / `409`) |
| `DELETE` | `/pantry/:id` | Bearer JWT | Remove item definitivamente sem alterar XP ou streak (`204`) |
| `GET` | `/catalog/search?q=` | Bearer JWT | Proxy de busca na Open Food Facts com timeout de 5s e fallback gracioso (`200`) |
| `GET` | `/recipes/suggestions` | Bearer JWT | Sugere receitas da TheMealDB para até 3 itens urgentes usando cache TTL de 24h (`200`) |
| `GET` | `/recipes/:externalId` | Bearer JWT | Detalhes completos de uma receita da TheMealDB (`200` / `404` / `503`) |
| `GET` | `/dashboard/summary` | Bearer JWT | Resumo gamificado e contadores agregados via MongoDB (`200`) |
| `GET` | `/gamification/profile` | Bearer JWT | Status das badges do MVP e histórico recente de `xpEvents` (`200`) |

---

## 📚 Documentação do Projeto

- [Spec Principal](./docs/SPEC.md)
- [Arquitetura & Modelo de Dados](./docs/ARCHITECTURE.md)
- [Contratos de API](./docs/API_SPEC.md)
- [Regras de Gamificação](./docs/GAMIFICATION.md)
- [Plano de Implementação](./docs/IMPLEMENTATION_PLAN.md)

---

## 📄 Licença

Este projeto está sob a licença definida em [`LICENSE`](./LICENSE).
