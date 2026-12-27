import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import {
  connectDatabase,
  disconnectDatabase,
  isDatabaseConnected,
} from '../../config/database.js';
import { UserModel } from './user.model.js';

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ?? 'mongodb://localhost:27017/salva-dispensa-test';

describe('Auth & Health API (Phase 1)', () => {
  let app: FastifyInstance;
  let appInitialized = false;

  beforeAll(async () => {
    await connectDatabase(TEST_MONGODB_URI);
    await UserModel.syncIndexes();
    app = await buildApp({ logger: false });
    await app.ready();
    appInitialized = true;
  });

  beforeEach(async () => {
    await UserModel.deleteMany({});
  });

  afterAll(async () => {
    if (isDatabaseConnected()) {
      await UserModel.deleteMany({});
    }
    if (appInitialized) {
      await app.close();
    }
    await disconnectDatabase();
  });

  it('GET /api/health returns connected status', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/health',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      status: 'ok',
      database: 'connected',
    });
  });

  it('POST /api/auth/register creates user, persists in MongoDB and returns JWT', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        name: 'Maria Silva',
        email: 'Maria@Example.com',
        password: 'password123',
      },
    });

    expect(response.statusCode).toBe(201);
    const body = response.json();

    expect(typeof body.token).toBe('string');
    expect(body.user).toMatchObject({
      name: 'Maria Silva',
      email: 'maria@example.com',
      xp: 0,
      level: 1,
      streakDays: 0,
      lastActivityDate: null,
      totalSavedEstimate: 0,
      badges: [],
    });
    expect(body.user._id).toBeTruthy();
    expect(body.user.passwordHash).toBeUndefined();

    const stored = await UserModel.findOne({ email: 'maria@example.com' }).lean();
    expect(stored).not.toBeNull();
    expect(stored?.passwordHash).not.toBe('password123');
  });

  it('POST /api/auth/register returns 409 for duplicate email', async () => {
    await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        name: 'Maria Silva',
        email: 'maria@example.com',
        password: 'password123',
      },
    });

    const duplicate = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        name: 'Outra Maria',
        email: 'MARIA@example.com',
        password: 'password456',
      },
    });

    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.json().error.code).toBe('CONFLICT');
  });

  it('POST /api/auth/register returns 400 with structured details on invalid payload', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        name: 'A',
        email: 'not-an-email',
        password: '123',
      },
    });

    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(body.error.details)).toBe(true);
    expect(body.error.details.length).toBeGreaterThanOrEqual(3);
  });

  it('POST /api/auth/login authenticates valid credentials and rejects invalid ones', async () => {
    await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        name: 'João Souza',
        email: 'joao@example.com',
        password: 'secretPassword',
      },
    });

    const okLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: {
        email: 'JOAO@example.com',
        password: 'secretPassword',
      },
    });

    expect(okLogin.statusCode).toBe(200);
    expect(okLogin.json().user.email).toBe('joao@example.com');
    expect(typeof okLogin.json().token).toBe('string');

    const badPassword = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: {
        email: 'joao@example.com',
        password: 'wrongPassword',
      },
    });
    expect(badPassword.statusCode).toBe(401);
    expect(badPassword.json().error.code).toBe('UNAUTHORIZED');

    const unknownUser = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: {
        email: 'inexistente@example.com',
        password: 'secretPassword',
      },
    });
    expect(unknownUser.statusCode).toBe(401);
  });

  it('GET /api/auth/me requires valid JWT and returns authenticated user', async () => {
    const unauthenticated = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
    });
    expect(unauthenticated.statusCode).toBe(401);

    const invalidToken = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: {
        authorization: 'Bearer invalid.jwt.token',
      },
    });
    expect(invalidToken.statusCode).toBe(401);

    const registerResponse = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        name: 'Ana Costa',
        email: 'ana@example.com',
        password: 'password123',
      },
    });
    const { token } = registerResponse.json();

    const meResponse = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: {
        authorization: `Bearer ${token}`,
      },
    });

    expect(meResponse.statusCode).toBe(200);
    expect(meResponse.json().user).toMatchObject({
      name: 'Ana Costa',
      email: 'ana@example.com',
      xp: 0,
      level: 1,
    });
  });

  it('returns 404 structured error for unknown route', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/nao-existe',
    });

    expect(response.statusCode).toBe(404);
    expect(response.json().error.code).toBe('NOT_FOUND');
  });
});
