import mongoose from 'mongoose';
import { z } from 'zod';
import { isValidCivilDate } from '../../lib/dates.js';
import { PANTRY_SOURCES, PANTRY_UNITS } from './pantry.model.js';

export const objectIdParamSchema = z.object({
  id: z
    .string()
    .refine((value) => mongoose.Types.ObjectId.isValid(value), {
      message: 'ID inválido.',
    }),
});

const civilDateSchema = z
  .string({ required_error: 'Data de validade é obrigatória.' })
  .trim()
  .refine((value) => isValidCivilDate(value), {
    message: 'Data de validade deve estar no formato válido YYYY-MM-DD.',
  });

const optionalNullableString = (max: number) =>
  z
    .union([z.string().trim().max(max), z.null()])
    .optional()
    .transform((value) => {
      if (value === undefined || value === null || value === '') {
        return null;
      }
      return value;
    });

const optionalNullableUrl = z
  .union([
    z.string().trim().url('URL da imagem inválida.'),
    z.literal(''),
    z.null(),
  ])
  .optional()
  .transform((value) => {
    if (value === undefined || value === null || value === '') {
      return null;
    }
    return value;
  });

export const listPantryQuerySchema = z.object({
  status: z
    .enum(['active', 'consumed', 'discarded', 'expired', 'all'])
    .default('active'),
  category: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined)),
  sort: z.enum(['expiration_asc', 'created_desc']).default('expiration_asc'),
});

export const createPantryItemBodySchema = z.object({
  name: z
    .string({ required_error: 'Nome do produto é obrigatório.' })
    .trim()
    .min(1, 'Nome do produto é obrigatório.')
    .max(120, 'Nome do produto deve ter no máximo 120 caracteres.'),
  category: z
    .string()
    .trim()
    .min(1, 'Categoria é obrigatória.')
    .max(60, 'Categoria deve ter no máximo 60 caracteres.')
    .default('Outros'),
  quantity: z.coerce
    .number({ invalid_type_error: 'Quantidade deve ser um número.' })
    .min(0.1, 'Quantidade mínima é 0.1.'),
  unit: z.enum(PANTRY_UNITS, {
    errorMap: () => ({ message: 'Unidade inválida. Use: un, g, kg, ml ou L.' }),
  }),
  expirationDate: civilDateSchema,
  estimatedPrice: z.coerce
    .number({ invalid_type_error: 'Preço estimado deve ser um número.' })
    .min(0, 'Preço estimado não pode ser negativo.')
    .default(0),
  source: z.enum(PANTRY_SOURCES).default('manual'),
  externalCode: optionalNullableString(100),
  imageUrl: optionalNullableUrl,
});

export const updatePantryItemBodySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Nome do produto é obrigatório.')
      .max(120, 'Nome do produto deve ter no máximo 120 caracteres.')
      .optional(),
    category: z
      .string()
      .trim()
      .min(1, 'Categoria é obrigatória.')
      .max(60, 'Categoria deve ter no máximo 60 caracteres.')
      .optional(),
    quantity: z.coerce
      .number({ invalid_type_error: 'Quantidade deve ser um número.' })
      .min(0.1, 'Quantidade mínima é 0.1.')
      .optional(),
    unit: z
      .enum(PANTRY_UNITS, {
        errorMap: () => ({ message: 'Unidade inválida. Use: un, g, kg, ml ou L.' }),
      })
      .optional(),
    expirationDate: civilDateSchema.optional(),
    estimatedPrice: z.coerce
      .number({ invalid_type_error: 'Preço estimado deve ser um número.' })
      .min(0, 'Preço estimado não pode ser negativo.')
      .optional(),
    imageUrl: z
      .union([
        z.string().trim().url('URL da imagem inválida.'),
        z.literal(''),
        z.null(),
      ])
      .optional()
      .transform((value) => {
        if (value === undefined) return undefined;
        if (value === null || value === '') return null;
        return value;
      }),
  })
  .refine(
    (data) => Object.values(data).some((value) => value !== undefined),
    { message: 'Informe ao menos um campo para atualização.' },
  );

export type ListPantryQuery = z.infer<typeof listPantryQuerySchema>;
export type CreatePantryItemBody = z.infer<typeof createPantryItemBodySchema>;
export type UpdatePantryItemBody = z.infer<typeof updatePantryItemBodySchema>;
