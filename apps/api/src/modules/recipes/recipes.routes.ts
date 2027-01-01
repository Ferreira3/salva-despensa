import type { FastifyInstance } from 'fastify';
import { authenticate } from '../../middlewares/auth.js';
import { recipeExternalIdParamSchema } from './recipes.schemas.js';
import { recipesService } from './recipes.service.js';

export async function recipesRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);

  app.get('/suggestions', async (request, reply) => {
    const result = await recipesService.getSuggestions(request.userId);
    return reply.status(200).send(result);
  });

  app.get('/:externalId', async (request, reply) => {
    const { externalId } = recipeExternalIdParamSchema.parse(request.params);
    const result = await recipesService.getByExternalId(externalId);
    return reply.status(200).send(result);
  });
}
