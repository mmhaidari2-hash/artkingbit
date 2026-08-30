import { z } from 'zod';

export const DEFAULT_PAGE_LIMIT = 50;
export const MAX_PAGE_LIMIT = 200;

export const paginationQuery = z.object({
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).optional(),
  offset: z.coerce.number().int().min(0).optional()
});

export function pageOf(query: { limit?: number; offset?: number }) {
  return {
    limit: query.limit ?? DEFAULT_PAGE_LIMIT,
    offset: query.offset ?? 0
  };
}

export const credentialsBody = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128)
});

export const artworkCreateBody = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(5000).optional(),
  metadata: z.record(z.string(), z.unknown()).optional()
});

export const boxCreateBody = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(5000).optional(),
  price: z.coerce.number().nonnegative().optional(),
  items: z.unknown().optional()
});

const optionalUuid = z.string().uuid().optional().nullable();

export const transactionCreateBody = z
  .object({
    artwork_id: optionalUuid,
    box_id: optionalUuid,
    amount: z.coerce.number().nonnegative(),
    currency: z.string().trim().min(3).max(8).optional(),
    metadata: z.record(z.string(), z.unknown()).optional()
  })
  .refine((value) => Boolean(value.artwork_id) !== Boolean(value.box_id), {
    message: 'exactly one of artwork_id or box_id required'
  });

export const paymentIntentBody = z
  .object({
    artwork_id: optionalUuid,
    box_id: optionalUuid,
    amount: z.coerce.number().positive(),
    currency: z.string().trim().min(3).max(8).optional()
  })
  .refine((value) => Boolean(value.artwork_id) !== Boolean(value.box_id), {
    message: 'exactly one of artwork_id or box_id required'
  });

export const siweVerifyBody = z.object({
  message: z.string().min(1),
  signature: z.string().min(1)
});

export const verifySignatureBody = z.object({
  address: z.string().min(1),
  message: z.string().min(1),
  signature: z.string().min(1)
});

export const aiSubmitBody = z.object({
  artwork: z.object({
    title: z.string().max(200).optional(),
    description: z.string().max(5000).optional(),
    metadata: z.record(z.string(), z.unknown()).optional()
  }),
  model: z.string().max(80).optional()
});
