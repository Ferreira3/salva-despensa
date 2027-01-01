import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { AppError } from '../../lib/errors.js';
import { signAccessToken, verifyAccessToken } from '../../lib/jwt.js';
import { loginBodySchema, registerBodySchema } from './auth.schemas.js';

describe('Auth Unit Tests (Schemas, JWT & Error Handling)', () => {
  it('validates and normalizes register payload', () => {
    const parsed = registerBodySchema.parse({
      name: '  Maria Silva  ',
      email: '  MARIA@Example.COM ',
      password: 'password123',
    });

    expect(parsed).toEqual({
      name: 'Maria Silva',
      email: 'maria@example.com',
      password: 'password123',
    });
  });

  it('rejects invalid register and login payloads', () => {
    expect(() =>
      registerBodySchema.parse({
        name: 'A',
        email: 'invalid-email',
        password: '123',
      }),
    ).toThrow();

    expect(() =>
      loginBodySchema.parse({
        email: 'bad',
        password: '',
      }),
    ).toThrow();
  });

  it('signs and verifies access tokens', () => {
    const token = signAccessToken({
      sub: '507f1f77bcf86cd799439011',
      email: 'maria@example.com',
    });

    const payload = verifyAccessToken(token);
    expect(payload).toEqual({
      sub: '507f1f77bcf86cd799439011',
      email: 'maria@example.com',
    });

    expect(() => verifyAccessToken(`${token}tampered`)).toThrow();
  });

  it('returns structured 400, 401 and 404 errors from Fastify app', async () => {
    const app = await buildApp({ logger: false });
    await app.ready();

    try {
      const invalidRegister = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: { name: 'X', email: 'bad', password: '12' },
      });
      expect(invalidRegister.statusCode).toBe(400);
      expect(invalidRegister.json().error.code).toBe('VALIDATION_ERROR');

      const missingAuth = await app.inject({
        method: 'GET',
        url: '/api/auth/me',
      });
      expect(missingAuth.statusCode).toBe(401);
      expect(missingAuth.json().error.code).toBe('UNAUTHORIZED');

      const notFound = await app.inject({
        method: 'GET',
        url: '/api/does-not-exist',
      });
      expect(notFound.statusCode).toBe(404);
      expect(notFound.json().error.code).toBe('NOT_FOUND');

      const conflictErr = AppError.conflict('E-mail já cadastrado.');
      expect(conflictErr.statusCode).toBe(409);
      expect(conflictErr.code).toBe('CONFLICT');
    } finally {
      await app.close();
    }
  });

  it('allows CORS preflight requests for PATCH and DELETE methods', async () => {
    const app = await buildApp({ logger: false });
    await app.ready();

    try {
      // Preflight de PATCH (ex.: consumir/editar item da despensa)
      const patchPreflight = await app.inject({
        method: 'OPTIONS',
        url: '/api/pantry/507f1f77bcf86cd799439011/consume',
        headers: {
          origin: 'http://localhost:5173',
          'access-control-request-method': 'PATCH',
          'access-control-request-headers': 'authorization,content-type',
        },
      });

      expect(patchPreflight.statusCode).toBe(204);
      expect(patchPreflight.headers['access-control-allow-origin']).toBe(
        'http://localhost:5173',
      );
      expect(patchPreflight.headers['access-control-allow-credentials']).toBe(
        'true',
      );
      const allowedMethods = String(
        patchPreflight.headers['access-control-allow-methods'] ?? '',
      )
        .split(',')
        .map((method) => method.trim());
      expect(allowedMethods).toEqual(
        expect.arrayContaining(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']),
      );

      // Preflight de DELETE (ex.: remover item da despensa)
      const deletePreflight = await app.inject({
        method: 'OPTIONS',
        url: '/api/pantry/507f1f77bcf86cd799439011',
        headers: {
          origin: 'http://localhost:5173',
          'access-control-request-method': 'DELETE',
          'access-control-request-headers': 'authorization',
        },
      });

      expect(deletePreflight.statusCode).toBe(204);
      expect(deletePreflight.headers['access-control-allow-origin']).toBe(
        'http://localhost:5173',
      );
    } finally {
      await app.close();
    }
  });
});
