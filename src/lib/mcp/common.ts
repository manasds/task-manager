import { z } from 'zod';

export class InputError extends Error {}

export const id = z.string().min(1).max(200);

export const page = {
  query: z.string().trim().min(1).max(120).optional(),
  limit: z.int().min(1).max(30).default(10),
  offset: z.int().min(0).max(2000).default(0),
};
