import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { AppError } from '../lib/errors.js';

interface MongoDuplicateKeyError extends Error {
  code: number;
  keyPattern?: Record<string, unknown>;
}

function isMongoDuplicateKeyError(error: unknown): error is MongoDuplicateKeyError {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: unknown }).code === 11000
  );
}

export function errorHandler(
  error: FastifyError | Error,
  request: FastifyRequest,
  reply: FastifyReply,
) {
  if (error instanceof AppError) {
    return reply.status(error.statusCode).send({
      error: {
        code: error.code,
        message: error.message,
        ...(error.details !== undefined ? { details: error.details } : {}),
      },
    });
  }

  if (error instanceof ZodError) {
    return reply.status(400).send({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Dados de entrada inválidos.',
        details: error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
    });
  }

  if (isMongoDuplicateKeyError(error)) {
    const duplicatedFields = error.keyPattern ? Object.keys(error.keyPattern) : [];
    const fieldLabel = duplicatedFields.length > 0 ? duplicatedFields.join(', ') : 'registro';
    return reply.status(409).send({
      error: {
        code: 'CONFLICT',
        message: `Conflito de unicidade no campo: ${fieldLabel}.`,
      },
    });
  }

  if (error instanceof mongoose.Error.CastError) {
    return reply.status(400).send({
      error: {
        code: 'VALIDATION_ERROR',
        message: `Identificador inválido para o campo '${error.path}'.`,
      },
    });
  }

  if ('statusCode' in error && typeof error.statusCode === 'number' && error.statusCode >= 400 && error.statusCode < 500) {
    return reply.status(error.statusCode).send({
      error: {
        code: 'BAD_REQUEST',
        message: error.message,
      },
    });
  }

  request.log.error(error);

  return reply.status(500).send({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Erro interno do servidor.',
    },
  });
}
