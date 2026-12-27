import type { FastifyInstance } from 'fastify';
import { authenticate } from '../../middlewares/auth.js';
import { dashboardService } from './dashboard.service.js';

export async function dashboardRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);

  app.get('/summary', async (request, reply) => {
    const summary = await dashboardService.getSummary(request.userId);
    return reply.status(200).send(summary);
  });
}
