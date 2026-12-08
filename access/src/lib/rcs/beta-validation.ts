import { z } from "zod";

export const EmailTokenSchema = z.object({ token: z.string().trim().min(8).max(200) });
export const ConsentSchema = z.object({
  version: z.string().trim().min(1).max(100),
  scopes: z.object({ records: z.literal(true), verification: z.literal(true), research: z.boolean().default(false) }),
});
export const SessionRevokeSchema = z.object({ id: z.union([z.literal("others"), z.string().regex(/^[0-9a-f]{16}$/)]) });
export const CheckpointSchema = z.object({ seq: z.number().int().min(1), headHash: z.string().regex(/^[0-9a-f]{64}$/), entries: z.number().int().min(1) });
