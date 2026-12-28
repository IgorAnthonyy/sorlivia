import type { FastifyReply } from 'fastify';
import { isValidUuid } from '../../Http/UuidValidator.js';

export function requireValidUuidParam(
  value: string | undefined,
  reply: FastifyReply,
  label = 'Identificador'
): boolean {
  if (!isValidUuid(value)) {
    reply.code(400).send({ error: `${label} inválido.` });
    return false;
  }
  return true;
}
