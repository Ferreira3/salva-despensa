import { z } from 'zod';

export const recipeExternalIdParamSchema = z.object({
  externalId: z
    .string({ required_error: 'ID da receita é obrigatório.' })
    .trim()
    .regex(/^\d+$/, 'ID da receita deve ser numérico.'),
});

export type RecipeExternalIdParam = z.infer<typeof recipeExternalIdParamSchema>;
