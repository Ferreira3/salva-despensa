# Arquitetura & Modelo de Dados — SalvaDespensa

## 1. Stack Tecnológica
- **Monorepo leve:**
  - `apps/api`: Node.js + TypeScript + Fastify + Zod + Mongoose.
  - `apps/web`: React + TypeScript + Vite + Tailwind CSS + TanStack Query + Lucide Icons.
- **Banco de Dados:** MongoDB 7 rodando via Docker Compose.
- **APIs Públicas:**
  - **Open Food Facts:** `https://world.openfoodfacts.org/cgi/search.pl`
  - **TheMealDB:** `https://www.themealdb.com/api/json/v1/1/`

## 2. Estrutura de Pastas Sugerida
```text
salva-despensa/
├── apps/
│   ├── api/
│   │   ├── src/
│   │   │   ├── config/        # env, db connection
│   │   │   ├── modules/
│   │   │   │   ├── auth/
│   │   │   │   ├── pantry/
│   │   │   │   ├── catalog/   # proxy Open Food Facts
│   │   │   │   ├── recipes/   # integração TheMealDB + cache
│   │   │   │   ├── gamification/
│   │   │   │   └── dashboard/
│   │   │   ├── middlewares/   # auth JWT, error handler
│   │   │   └── server.ts
│   │   └── package.json
│   └── web/
│       ├── src/
│       │   ├── api/           # client HTTP + hooks React Query
│       │   ├── components/
│       │   ├── pages/         # Dashboard, Pantry, Recipes, Profile
│       │   └── App.tsx
│       └── package.json
├── docs/                      # estas specs SDD
├── docker-compose.yml
└── README.md
```

## 3. Modelo de Dados (MongoDB)

### 3.1 `users`
| Campo | Tipo | Notas |
| :--- | :--- | :--- |
| `_id` | ObjectId | PK |
| `name` | String | Obrigatório |
| `email` | String | Único, indexado, lowercase |
| `passwordHash` | String | bcrypt/argon2 |
| `xp` | Number | Default `0` |
| `level` | Number | Calculado: `Math.floor(xp / 250) + 1` |
| `streakDays` | Number | Default `0` |
| `lastActivityDate` | String | Formato `YYYY-MM-DD` (nullable) |
| `totalSavedEstimate` | Number | Default `0` (soma de `estimatedPrice` resgatados) |
| `badges` | Array | `{ code: string, unlockedAt: Date }[]` |
| `createdAt` | Date | Automático |

### 3.2 `pantryItems`
| Campo | Tipo | Notas |
| :--- | :--- | :--- |
| `_id` | ObjectId | PK |
| `userId` | ObjectId | Indexado (ref `users`) |
| `name` | String | Obrigatório |
| `category` | String | Ex.: `Laticínios`, `Hortifruti`, `Grãos`, `Carnes`, `Outros` |
| `quantity` | Number | Min `0.1` |
| `unit` | String | Enum: `un`, `g`, `kg`, `ml`, `L` |
| `expirationDate` | Date | Indexado junto com `userId` e `status` |
| `estimatedPrice` | Number | Opcional, default `0` |
| `status` | String | Enum: `active`, `consumed`, `expired`, `discarded` |
| `source` | String | Enum: `manual`, `open_food_facts` |
| `externalCode` | String | Nullable (código de barras/ID) |
| `imageUrl` | String | Nullable |
| `consumedAt` | Date | Nullable |
| `createdAt` | Date | Automático |

**Índices recomendados:**
- `{ userId: 1, status: 1, expirationDate: 1 }`

### 3.3 `xpEvents` (Log de Auditoria)
| Campo | Tipo | Notas |
| :--- | :--- | :--- |
| `_id` | ObjectId | PK |
| `userId` | ObjectId | Indexado |
| `type` | String | Enum: `item_saved`, `recipe_cooked`, `streak_bonus`, `badge_unlocked` |
| `points` | Number | >= 0 |
| `description` | String | Mensagem legível para o histórico |
| `referenceId` | String | ID do item/receita/badge (nullable) |
| `createdAt` | Date | Automático |

### 3.4 `recipeCache`
| Campo | Tipo | Notas |
| :--- | :--- | :--- |
| `_id` | ObjectId | PK |
| `ingredientKey` | String | Único, lowercase (ex.: `tomato`) |
| `recipes` | Array | Lista normalizada `{ externalId, title, thumbnail, sourceUrl }` |
| `cachedAt` | Date | **TTL Index:** 86400s (24 horas) |

## 4. Fluxo Principal (Consumo de Item)
```text
PATCH /pantry/:id/consume
  → Valida ownership e status === "active" (senão 404/409)
  → Calcula dias restantes até expirationDate
  → Atualiza status = "consumed", consumedAt = now
  → GamificationService calcula XP + atualiza streak + soma economia + checa badges
  → Registra evento(s) em xpEvents
  → Retorna item atualizado + payload de recompensa para UI
```