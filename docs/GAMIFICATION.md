# Regras de Gamificação — SalvaDespensa

## 1. Pontuação de XP (Resgate de Itens)
Ao marcar um item `active` como `consumed`:
- Se `daysUntilExpiration < 0` (já vencido): `0 XP` (não incentivar consumo de item vencido).
- Se `0 <= daysUntilExpiration <= 2` (**Resgate Crítico**): **+50 XP**.
- Se `3 <= daysUntilExpiration <= 7` (**Resgate Atento**): **+25 XP**.
- Se `daysUntilExpiration > 7` (**Resgate Antecipado**): **+10 XP**.

## 2. Cálculo de Nível
```ts
export function calculateLevel(xp: number): number {
  return Math.floor(xp / 250) + 1;
}
```

## 3. Regra de Streak (Dias sem Desperdício)
- Ao consumir um item **não vencido**:
  - Se `lastActivityDate === hoje`: mantém `streakDays`.
  - Se `lastActivityDate === ontem`: incrementa `streakDays + 1`.
  - Caso contrário: reinicia `streakDays = 1`.
  - Atualiza `lastActivityDate = hoje` (`YYYY-MM-DD`).
- Ao descartar um item (`PATCH /pantry/:id/discard`):
  - Define `streakDays = 0`.

## 4. Badges (Conquistas do MVP)
| Código | Título | Condição de Desbloqueio |
| :--- | :--- | :--- |
| `primeiro_resgate` | Primeiro Resgate | Consumir o 1º item antes do vencimento. |
| `salva_vidas` | Salva-Vidas | Acumular 5 resgates críticos (`<= 2` dias). |
| `semana_zero` | Semana Zero | Atingir `streakDays >= 7`. |
| `chef_economico` | Chef Econômico | Atingir `totalSavedEstimate >= 100`. |

Cada badge só pode ser desbloqueada uma única vez por usuário.