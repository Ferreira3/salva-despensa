import type { FastifyInstance } from 'fastify';
import { authenticate } from '../../middlewares/auth.js';
import {
  createPantryItemBodySchema,
  listPantryQuerySchema,
  objectIdParamSchema,
  updatePantryItemBodySchema,
} from './pantry.schemas.js';
import { pantryService } from './pantry.service.js';

export async function pantryRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);

  app.get('/', async (request, reply) => {
    const query = listPantryQuerySchema.parse(request.query);
    const result = await pantryService.list(request.userId, query);
    return reply.status(200).send(result);
  });

  app.post('/', async (request, reply) => {
    const body = createPantryItemBodySchema.parse(request.body);
    const result = await pantryService.create(request.userId, body);
    return reply.status(201).send(result);
  });

  app.patch('/:id', async (request, reply) => {
    const { id } = objectIdParamSchema.parse(request.params);
    const body = updatePantryItemBodySchema.parse(request.body);
    const result = await pantryService.update(request.userId, id, body);
    return reply.status(200).send(result);
  });

  app.patch('/:id/consume', async (request, reply) => {
    const { id } = objectIdParamSchema.parse(request.params);
    const result = await pantryService.consume(request.userId, id);
    return reply.status(200).send(result);
  });

  app.patch('/:id/discard', async (request, reply) => {
    const { id } = objectIdParamSchema.parse(request.params);
    const result = await pantryService.discard(request.userId, id);
    return reply.status(200).send(result);
  });

  app.delete('/:id', async (request, reply) => {
    const { id } = objectIdParamSchema.parse(request.params);
    await pantryService.remove(request.userId, id);
    return reply.status(204).send();
  });
}
