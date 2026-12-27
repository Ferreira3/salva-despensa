import type { FastifyInstance } from 'fastify';
import { authenticate } from '../../middlewares/auth.js';
import { loginBodySchema, registerBodySchema } from './auth.schemas.js';
import { authService } from './auth.service.js';

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/register', async (request, reply) => {
    const body = registerBodySchema.parse(request.body);
    const result = await authService.register(body);
    return reply.status(201).send(result);
  });

  app.post('/login', async (request, reply) => {
    const body = loginBodySchema.parse(request.body);
    const result = await authService.login(body);
    return reply.status(200).send(result);
  });

  app.get('/me', { preHandler: [authenticate] }, async (request, reply) => {
    const result = await authService.getMe(request.userId);
    return reply.status(200).send(result);
  });
}
