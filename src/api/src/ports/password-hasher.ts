/** One-way password hashing (NFR-06); the domain never sees the algorithm. */
export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  verify(plain: string, hash: string): Promise<boolean>;
}
