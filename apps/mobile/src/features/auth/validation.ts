import { z } from 'zod';

export const emailSchema = z.string().trim().toLowerCase().email().max(254);
/** ≥10 chars with at least one letter and one digit (spec §06: secure passwords). */
export const passwordSchema = z
  .string()
  .min(10)
  .max(128)
  .regex(/[A-Za-z]/)
  .regex(/\d/);
export type PasswordRule = 'length' | 'letter' | 'digit';
export const PASSWORD_MIN = 10;

/** Which password rules a candidate meets, in display order (mirrors passwordSchema and the server policy). */
export function passwordChecks(pw: string): Record<PasswordRule, boolean> {
  return { length: pw.length >= PASSWORD_MIN, letter: /[A-Za-z]/.test(pw), digit: /\d/.test(pw) };
}

export const displayNameSchema = z.string().trim().min(1).max(40);

export const signInSchema = z.object({ email: emailSchema, password: z.string().min(1).max(128) });
export const signUpSchema = z.object({
  name: displayNameSchema,
  email: emailSchema,
  password: passwordSchema,
  adult: z.literal(true),
  terms: z.literal(true),
});

export type SignUpInput = z.infer<typeof signUpSchema>;

export function fieldErrors<T extends z.ZodTypeAny>(schema: T, value: unknown): Partial<Record<string, true>> {
  const r = schema.safeParse(value);
  if (r.success) return {};
  const out: Partial<Record<string, true>> = {};
  for (const issue of r.error.issues) out[String(issue.path[0] ?? '_')] = true;
  return out;
}
