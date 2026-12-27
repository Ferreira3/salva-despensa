import type { FastifyRequest } from 'fastify';
import { AppError } from '../lib/errors.js';
import { verifyAccessToken } from '../lib/jwt.js';

declare module 'fastify' {
  interface FastifyRequest {
    userId: string;
    userEmail: string;
  }
}

export async function authenticate(request: FastifyRequest): Promise<void> {
  const authHeader = request.headers.authorization;

  if (!authHeader) {
    throw AppError.unauthorized('Token de autenticação ausente.');
  }

  const [scheme, token] = authHeader.split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw AppError.unauthorized('Formato do token inválido. Use: Bearer <token>.');
  }

  try {
    const payload = verifyAccessToken(token);
    request.userId = payload.sub;
    request.userEmail = payload.email;
  } catch {
    throw AppError.unauthorized('Token inválido ou expirado.');
  }
}
