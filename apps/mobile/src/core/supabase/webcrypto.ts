import { CryptoDigestAlgorithm, digest, getRandomValues } from 'expo-crypto';

/**
 * Hermes ships no WebCrypto. supabase-js checks `crypto.subtle` + `TextEncoder`
 * to derive the PKCE code challenge; without them it silently falls back to the
 * insecure `plain` method. Provide the minimal native-backed surface it needs:
 * SHA-256 digest and secure random values.
 */
const algorithms: Record<string, CryptoDigestAlgorithm> = {
  'SHA-1': CryptoDigestAlgorithm.SHA1,
  'SHA-256': CryptoDigestAlgorithm.SHA256,
  'SHA-384': CryptoDigestAlgorithm.SHA384,
  'SHA-512': CryptoDigestAlgorithm.SHA512,
};

type DigestInput = string | { name: string };

const g = globalThis as unknown as { crypto?: Record<string, unknown> };
const existing = g.crypto ?? {};

if (!existing.subtle) {
  g.crypto = {
    ...existing,
    getRandomValues: existing.getRandomValues ?? getRandomValues,
    subtle: {
      digest(algorithm: DigestInput, data: BufferSource): Promise<ArrayBuffer> {
        const name = typeof algorithm === 'string' ? algorithm : algorithm.name;
        const mapped = algorithms[name.toUpperCase()];
        if (!mapped) return Promise.reject(new Error(`Unsupported digest algorithm: ${name}`));
        return digest(mapped, data);
      },
    },
  };
}
