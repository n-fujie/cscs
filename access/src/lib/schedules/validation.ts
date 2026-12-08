import { z } from "zod";

const content = z.record(z.string().regex(/^[a-z_]+\.[a-z_]+$/), z.string().max(4000)).refine((o) => Object.keys(o).length <= 80, "too_many_fields");
export const DocumentSchema = z.strictObject({
  code: z.string().trim().regex(/^[A-Z][A-Z0-9-]{1,40}$/),
  kind: z.enum(["A", "B"]),
  title: z.string().trim().min(1).max(300),
  dataKind: z.enum(["constructed", "fictional", "real"]).default("constructed"),
  content: content.default({}),
});
export const CorrectionSchema = z.strictObject({ content, reason: z.string().trim().min(3).max(2000) });
