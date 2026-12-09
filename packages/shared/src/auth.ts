import { z } from "zod";

// Shared so the web forms and the API apply the same rules. The API check is the one that counts.
const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address").max(254));
const name = z.string().trim().min(1, "This field is required").max(100, "Use at most 100 characters");

export const registerSchema = z.object({
  email,
  password: z.string().min(8, "Use at least 8 characters").max(128, "Use at most 128 characters"), // the maximum stops huge inputs from burning CPU
  name,
  organizationName: name,
});

export const loginSchema = z.object({ email, password: z.string().min(1, "Enter your password").max(128) });

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

export const createOrganizationSchema = z.object({ name });
