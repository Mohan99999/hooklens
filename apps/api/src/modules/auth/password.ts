import { hash, verify } from "@node-rs/argon2";

// Argon2id (the library default) with the OWASP minimum cost: 19 MiB memory, 2 passes.
const OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 };

/** The result contains the algorithm, cost, salt and hash, so one column is enough. */
export const hashPassword = (password: string) => hash(password, OPTIONS);
export const verifyPassword = (stored: string, password: string) => verify(stored, password);
