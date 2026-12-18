const PBKDF2_ITERATIONS = 150_000;

const RESERVED_PLACEHOLDER_USERNAMES = new Set([
  'admin',
  'administrator',
  'user',
  'test',
  'demo',
  'root',
  'guest',
  'owner',
  'store',
  'grocery',
  'default',
  'username',
  '1234',
  '123456',
]);

const COMMON_WEAK_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty123',
  'admin123',
  'letmein1',
  'welcome1',
  'grocery123',
  'Pass@123',
]);

function getCrypto(): Crypto {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) {
    throw new Error('Web Crypto API is unavailable in this browser environment.');
  }
  return globalThis.crypto;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function validateUsername(username: string): string | null {
  const trimmed = username.trim();
  if (trimmed.length < 3) {
    return 'Username must be at least 3 characters long.';
  }
  if (trimmed.length > 48) {
    return 'Username must be 48 characters or fewer.';
  }
  if (RESERVED_PLACEHOLDER_USERNAMES.has(trimmed.toLowerCase())) {
    return 'Please choose a distinctive workspace username instead of a generic placeholder.';
  }
  return null;
}

export function validateStrongPassword(password: string, username = ''): string | null {
  if (password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (COMMON_WEAK_PASSWORDS.has(password.toLowerCase())) {
    return 'This password is too common or weak. Choose a stronger password.';
  }
  const normalizedUser = username.trim().toLowerCase();
  if (normalizedUser.length >= 3 && password.toLowerCase().includes(normalizedUser)) {
    return 'Password must not contain your workspace username.';
  }

  let complexityClasses = 0;
  if (/[a-z]/.test(password)) complexityClasses += 1;
  if (/[A-Z]/.test(password)) complexityClasses += 1;
  if (/[0-9]/.test(password)) complexityClasses += 1;
  if (/[^A-Za-z0-9]/.test(password)) complexityClasses += 1;

  if (complexityClasses < 3) {
    return 'Password must include at least 3 of: uppercase letter, lowercase letter, number, or symbol.';
  }
  return null;
}

export async function derivePasswordHash(
  password: string,
  saltBase64?: string,
  iterations = PBKDF2_ITERATIONS
): Promise<{ hashBase64: string; saltBase64: string; iterations: number }> {
  const cryptoApi = getCrypto();
  const saltBytes = saltBase64
    ? base64ToBytes(saltBase64)
    : cryptoApi.getRandomValues(new Uint8Array(16));

  const encoder = new TextEncoder();
  const keyMaterial = await cryptoApi.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derivedBits = await cryptoApi.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  return {
    hashBase64: bytesToBase64(new Uint8Array(derivedBits)),
    saltBase64: bytesToBase64(saltBytes),
    iterations,
  };
}

export async function verifyPasswordHash(
  password: string,
  expectedHashBase64: string,
  saltBase64: string,
  iterations: number
): Promise<boolean> {
  const { hashBase64 } = await derivePasswordHash(password, saltBase64, iterations);
  return constantTimeEqual(hashBase64, expectedHashBase64);
}

export async function sha256Hex(text: string): Promise<string> {
  const cryptoApi = getCrypto();
  const data = new TextEncoder().encode(text);
  const digest = await cryptoApi.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function deriveAesKey(passphrase: string, saltBytes: Uint8Array, iterations: number) {
  const cryptoApi = getCrypto();
  const keyMaterial = await cryptoApi.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return cryptoApi.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptTextWithPassphrase(
  plaintext: string,
  passphrase: string
): Promise<{
  algorithm: 'AES-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
}> {
  const cryptoApi = getCrypto();
  const salt = cryptoApi.getRandomValues(new Uint8Array(16));
  const iv = cryptoApi.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt, PBKDF2_ITERATIONS);
  const encryptedBuffer = await cryptoApi.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    new TextEncoder().encode(plaintext)
  );
  return {
    algorithm: 'AES-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuffer)),
  };
}

export async function decryptTextWithPassphrase(
  payload: {
    iterations: number;
    salt: string;
    iv: string;
    ciphertext: string;
  },
  passphrase: string
): Promise<string> {
  const cryptoApi = getCrypto();
  const salt = base64ToBytes(payload.salt);
  const iv = base64ToBytes(payload.iv);
  const ciphertext = base64ToBytes(payload.ciphertext);
  const key = await deriveAesKey(passphrase, salt, payload.iterations);
  const decryptedBuffer = await cryptoApi.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    ciphertext as BufferSource
  );
  return new TextDecoder().decode(decryptedBuffer);
}
