import { z } from 'zod';

export const ProvenanceRef = z.object({
  claim: z.string().min(1),
  source_url: z.string().url(),
  section: z.string().optional(),
  page: z.number().int().nonnegative().optional(),
  line_range: z.tuple([z.number().int(), z.number().int()]).optional(),
  language: z.enum(['tr', 'en']).optional(),
});
export type ProvenanceRef = z.infer<typeof ProvenanceRef>;
