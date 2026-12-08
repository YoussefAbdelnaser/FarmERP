import { hash, verify } from "@node-rs/argon2";

/** Argon2id password hashing (memory-hard, resistant to brute force). */
export const hashPassword = (password: string) => hash(password, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
export const verifyPassword = (hashValue: string, password: string) => verify(hashValue, password).catch(() => false);

export function passwordProblems(password: string): string[] {
  const problems: string[] = [];
  if (password.length < 10) problems.push("at least 10 characters");
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) problems.push("letters and numbers");
  return problems;
}
