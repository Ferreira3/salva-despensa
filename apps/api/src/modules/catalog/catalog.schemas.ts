import { z } from 'zod';

export const catalogSearchQuerySchema = z.object({
  q: z
    .string({ required_error: 'Parâmetro de busca "q" é obrigatório.' })
    .trim()
    .min(2, 'Informe ao menos 2 caracteres para buscar no catálogo.')
    .max(100, 'Termo de busca muito longo.'),
});

export type CatalogSearchQuery = z.infer<typeof catalogSearchQuerySchema>;
