import type { FastifyInstance } from 'fastify';
import { authenticate } from '../../middlewares/auth.js';
import { gamificationService } from './gamification.service.js';

export async function gamificationRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);

  app.get('/profile', async (request, reply) => {
    const profile = await gamificationService.getProfile(request.userId);
    return reply.status(200).send(profile);
  });
}
