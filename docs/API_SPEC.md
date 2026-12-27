# Contratos de API — SalvaDespensa

Base URL local: `http://localhost:3333/api`

Todas as rotas privadas exigem header:
```http
Authorization: Bearer <jwt_token>
```

## 1. Auth

### `POST /auth/register`
- **Body:** `{ name: string, email: string, password: string }`
- **201 Created:** `{ user: UserPublicDTO, token: string }`
- **409 Conflict:** E-mail já cadastrado.

### `POST /auth/login`
- **Body:** `{ email: string, password: string }`
- **200 OK:** `{ user: UserPublicDTO, token: string }`
- **401 Unauthorized:** Credenciais inválidas.

### `GET /auth/me` (Privada)
- **200 OK:** `{ user: UserPublicDTO }`

---

## 2. Pantry (Privadas)

### `GET /pantry`
- **Query Params:** `status` (`active|consumed|discarded|all`, default `active`), `category` (opcional), `sort` (`expiration_asc|created_desc`, default `expiration_asc`).
- **200 OK:** `{ items: PantryItemDTO[] }`

### `POST /pantry`
- **Body:**
```json
{
  "name": "Iogurte Natural",
  "category": "Laticínios",
  "quantity": 2,
  "unit": "un",
  "expirationDate": "2026-12-30",
  "estimatedPrice": 9.5,
  "source": "open_food_facts",
  "externalCode": "7891234567890",
  "imageUrl": "https://..."
}
```
- **201 Created:** `{ item: PantryItemDTO }`

### `PATCH /pantry/:id/consume`
- **200 OK:**
```json
{
  "item": { "_id": "...", "status": "consumed" },
  "reward": {
    "xpEarned": 50,
    "newTotalXp": 300,
    "newLevel": 2,
    "leveledUp": true,
    "streakDays": 4,
    "unlockedBadges": [{ "code": "primeiro_resgate", "title": "Primeiro Resgate" }]
  }
}
```
- **409 Conflict:** Item já não está com status `active`.

### `PATCH /pantry/:id/discard`
- **200 OK:** `{ item: PantryItemDTO, streakReset: boolean }`
- **409 Conflict:** Item já não está com status `active`.

### `DELETE /pantry/:id`
- **204 No Content** (remove o registro definitivamente, sem afetar XP ou *streak*).

---

## 3. Catálogo Externo (Privadas)

### `GET /catalog/search?q=<termo>`
- Proxy para Open Food Facts com timeout de 5s.
- **200 OK:**
```json
{
  "results": [
    {
      "externalCode": "7891234567890",
      "name": "Leite Integral",
      "brand": "Marca X",
      "category": "Laticínios",
      "imageUrl": "https://..."
    }
  ]
}
```

---

## 4. Receitas (Privadas)

### `GET /recipes/suggestions`
- Seleciona até 3 ingredientes ativos mais próximos do vencimento, consulta `recipeCache` / **TheMealDB** e retorna receitas correspondentes.
- **200 OK:**
```json
{
  "basedOn": ["tomato", "chicken"],
  "recipes": [
    {
      "externalId": "52772",
      "title": "Teriyaki Chicken Casserole",
      "thumbnail": "https://...",
      "matchedIngredient": "chicken"
    }
  ]
}
```

---

## 5. Dashboard & Gamificação (Privadas)

### `GET /dashboard/summary`
- **200 OK:**
```json
{
  "xp": 300,
  "level": 2,
  "nextLevelXp": 500,
  "streakDays": 4,
  "totalSavedEstimate": 84.5,
  "counts": {
    "active": 12,
    "expiringIn3Days": 3,
    "consumedThisMonth": 9,
    "discardedThisMonth": 1
  },
  "urgentItems": []
}
```

### `GET /gamification/profile`
- **200 OK:** `{ badges: BadgeStatusDTO[], recentEvents: XpEventDTO[] }`