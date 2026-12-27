# SalvaDespensa — Spec Principal (AI Spec-Driven Development)

## 1. Visão Geral
O **SalvaDespensa** é uma aplicação web B2C gamificada para controle de despensa e combate ao desperdício de alimentos. O usuário cadastra produtos (manualmente ou via busca em API pública), acompanha datas de validade, recebe sugestões de receitas para itens próximos do vencimento e ganha XP, *streaks* e conquistas ao resgatar alimentos antes de estragarem.

## 2. Objetivos do MVP
- Reduzir o atrito no cadastro de itens usando integração com **Open Food Facts**.
- Destacar visualmente itens em risco de vencimento (próximos 3 a 7 dias).
- Sugerir receitas reais usando **TheMealDB** com base nos ingredientes ativos na despensa.
- Recompensar o usuário com XP, níveis, *streak* de dias sem desperdício e *badges*.
- Servir como projeto de portfólio demonstrando **TypeScript, Node.js, React, MongoDB (Docker)** e consumo de APIs públicas com modelagem de domínio clara.

## 3. Escopo (Dentro vs. Fora)

### Dentro do MVP
- Autenticação JWT simples (cadastro e login).
- CRUD completo de itens da despensa (`pantryItems`).
- Proxy de busca de produtos na Open Food Facts.
- Sugestão de receitas na TheMealDB cruzando com itens ativos.
- Motor de gamificação (cálculo de XP, nível, *streak*, economia estimada em R$ e *badges*).
- Dashboard com resumo agregado do MongoDB.
- Ambiente local via `docker-compose.yml` (MongoDB + volume persistente).

### Fora do MVP (Não implementar agora)
- Leitura de código de barras via câmera do celular.
- Notificações push ou e-mail.
- Compartilhamento de despensa entre múltiplos usuários/família.
- Upload de imagens próprias (usar URLs externas ou placeholder).

## 4. Regras de Negócio Globais
1. Todo item da despensa pertence a exatamente um `userId`.
2. Apenas itens com `status === "active"` entram em alertas de validade e sugestões de receitas.
3. Um item só pode sofrer transição de estado a partir de `"active"` (evitar XP duplicado ao clicar duas vezes em "Consumir").
4. `expirationDate` deve ser avaliada considerando a data civil (YYYY-MM-DD) para evitar distorções de fuso horário.
5. Falhas ou lentidão nas APIs públicas externas não podem derrubar o fluxo principal de cadastro manual ou consumo de itens.

## 5. Critérios de Aceite Gerais
- `docker compose up -d` sobe o MongoDB saudável e persistindo dados.
- API valida todos os payloads de entrada com `Zod` e retorna erros estruturados (`400`, `401`, `404`, `409`).
- A interface React é responsiva, possui estados de *loading*, *empty* e *error* em todas as listas.
- O cálculo de XP e *badges* é determinístico e auditável via coleção `xpEvents`.

## 6. Convenções de Código
- **Identificadores em inglês:** nomes de variáveis, constantes, funções, métodos, classes, interfaces, tipos, arquivos e rotas devem ser escritos em inglês.
- **Comentários em português:** todos os comentários no código (incluindo comentários de linha, bloco e JSDoc) devem ser escritos em português (PT-BR).