import type { FastifyInstance } from 'fastify';
import { authenticate } from '../../middlewares/auth.js';
import { catalogSearchQuerySchema } from './catalog.schemas.js';
import { catalogService } from './catalog.service.js';

export async function catalogRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);

  app.get('/search', async (request, reply) => {
    const { q } = catalogSearchQuerySchema.parse(request.query);
    const result = await catalogService.search(q);
    return reply.status(200).send(result);
  });
}
