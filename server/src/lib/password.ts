import { hash, verify } from "@node-rs/argon2";

// Argon2id (the library default) with OWASP-recommended cost settings. Passwords are never stored
// or logged in plain text; only the self-describing hash string ($argon2id$...) is stored.
const OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 };

export const hashPassword = (password: string): Promise<string> => hash(password, OPTIONS);

let dummyHash: Promise<string> | undefined;

/**
 * Verifies a password. When there is no stored hash (unknown account) a dummy hash is verified
 * instead, so response time does not reveal whether an account exists.
 */
export async function verifyPassword(storedHash: string | null, password: string): Promise<boolean> {
  dummyHash ??= hashPassword("timing-equalizer-not-a-real-password");
  const target = storedHash ?? (await dummyHash);
  try {
    const matches = await verify(target, password);
    return storedHash !== null && matches;
  } catch {
    return false;
  }
}
