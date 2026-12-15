import { UserProfile } from '../engine/types';

/**
 * Pure TypeScript SHA-256 + multi-round key stretching for 100% offline, synchronous
 * PIN verification across React Native Hermes and Vitest.
 */
const K: number[] = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function rotr(n: number, x: number): number {
  return (x >>> n) | (x << (32 - n));
}

function utf8Encode(str: string): Uint8Array {
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(++i);
      code = 0x10000 + (((code - 0xd800) << 10) | (next - 0xdc00));
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return new Uint8Array(bytes);
}

export function sha256Bytes(input: Uint8Array): Uint8Array {
  const msgLen = input.length;
  const bitLenHi = Math.floor((msgLen * 8) / 0x100000000);
  const bitLenLo = (msgLen * 8) >>> 0;

  const padZeroCount = (56 - ((msgLen + 1) % 64) + 64) % 64;
  const padded = new Uint8Array(msgLen + 1 + padZeroCount + 8);
  padded.set(input);
  padded[msgLen] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, bitLenHi, false);
  view.setUint32(padded.length - 4, bitLenLo, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let chunk = 0; chunk < padded.length; chunk += 64) {
    for (let i = 0; i < 16; i++) {
      const idx = chunk + i * 4;
      w[i] =
        ((padded[idx] << 24) |
          (padded[idx + 1] << 16) |
          (padded[idx + 2] << 8) |
          padded[idx + 3]) >>>
        0;
    }
    for (let i = 16; i < 64; i++) {
      const s0 = (rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3)) >>> 0;
      const s1 = (rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10)) >>> 0;
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = (rotr(6, e) ^ rotr(11, e) ^ rotr(25, e)) >>> 0;
      const ch = ((e & f) ^ (~e & g)) >>> 0;
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = (rotr(2, a) ^ rotr(13, a) ^ rotr(22, a)) >>> 0;
      const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  outView.setUint32(20, h5, false);
  outView.setUint32(24, h6, false);
  outView.setUint32(28, h7, false);
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function sha256Hex(ascii: string): string {
  return bytesToHex(sha256Bytes(utf8Encode(ascii)));
}

function hmacSha256Bytes(key: Uint8Array, message: Uint8Array): Uint8Array {
  const blockSize = 64;
  const k = key.length > blockSize ? sha256Bytes(key) : key;
  const ipad = new Uint8Array(blockSize + message.length);
  const opad = new Uint8Array(blockSize + 32);

  for (let i = 0; i < blockSize; i++) {
    const kb = i < k.length ? k[i] : 0;
    ipad[i] = kb ^ 0x36;
    opad[i] = kb ^ 0x5c;
  }
  ipad.set(message, blockSize);
  const inner = sha256Bytes(ipad);
  opad.set(inner, blockSize);
  return sha256Bytes(opad);
}

export const PIN_KDF_ITERATIONS = 10_000;

export function pbkdf2Sha256Hex(
  password: string,
  salt: string,
  iterations: number = PIN_KDF_ITERATIONS
): string {
  const key = utf8Encode(password);
  const saltBytes = utf8Encode(salt);
  const block1 = new Uint8Array(saltBytes.length + 4);
  block1.set(saltBytes);
  block1[saltBytes.length + 3] = 1; // INT_32_BE(1)

  let u = hmacSha256Bytes(key, block1);
  const t = new Uint8Array(u);
  for (let i = 2; i <= iterations; i++) {
    u = hmacSha256Bytes(key, u);
    for (let j = 0; j < 32; j++) {
      t[j] ^= u[j];
    }
  }
  return bytesToHex(t);
}

function getNativeSecureRandomBytes(length: number): Uint8Array | null {
  try {
    // Dynamic require avoids loading react-native Flow syntax in Node/Vitest when Web Crypto is present
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const rn = require('react-native') as {
      NativeModules?: { AwakenedNative?: { getRandomBytesHex?: (len: number) => string } };
    };
    const hex = rn?.NativeModules?.AwakenedNative?.getRandomBytesHex?.(length);
    if (typeof hex === 'string' && hex.length === length * 2 && /^[0-9a-f]+$/i.test(hex)) {
      const out = new Uint8Array(length);
      for (let i = 0; i < length; i++) {
        out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
      }
      return out;
    }
  } catch {
    // Ignore when react-native is unavailable (e.g. non-RN Node/Vitest)
  }
  return null;
}

function getSecureRandomBytes(length: number): Uint8Array {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const buf = new Uint8Array(length);
    cryptoObj.getRandomValues(buf);
    return buf;
  }
  const nativeBytes = getNativeSecureRandomBytes(length);
  if (nativeBytes) {
    return nativeBytes;
  }
  throw new Error('CSPRNG (crypto.getRandomValues / AwakenedNative.getRandomBytesHex) is unavailable in this runtime.');
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function generatePinSalt(): string {
  return bytesToHex(getSecureRandomBytes(16));
}

function legacyHashPin64(pin: string, salt: string): string {
  let digest = sha256Hex(`awakened:v1:${salt}:${pin}`);
  for (let i = 0; i < 64; i++) {
    digest = sha256Hex(`${digest}:${salt}:${i}`);
  }
  return digest;
}

export function hashPin(pin: string, salt: string): string {
  const derived = pbkdf2Sha256Hex(pin, `awakened:v2:${salt}`, PIN_KDF_ITERATIONS);
  return `pbkdf2:${PIN_KDF_ITERATIONS}:${derived}`;
}

export function generateRecoveryCode(): string {
  // 32-char alphabet (256 % 32 === 0 -> zero modulo bias)
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = getSecureRandomBytes(8);
  let p1 = '';
  let p2 = '';
  for (let i = 0; i < 4; i++) {
    p1 += alphabet[bytes[i] & 31];
    p2 += alphabet[bytes[i + 4] & 31];
  }
  return `AWK-${p1}-${p2}`;
}

export function isAppLockEnabled(
  profile?: Pick<UserProfile, 'appLockPin' | 'appLockPinHash'> | null
): boolean {
  if (!profile) return false;
  return Boolean(profile.appLockPinHash || profile.appLockPin);
}

export function verifyPin(
  inputPin: string,
  profile: Pick<UserProfile, 'appLockPin' | 'appLockPinHash' | 'appLockSalt'>
): boolean {
  if (!inputPin) return false;
  if (profile.appLockPinHash && profile.appLockSalt) {
    if (profile.appLockPinHash.startsWith('pbkdf2:')) {
      const parts = profile.appLockPinHash.split(':');
      if (parts.length !== 3) return false;
      const iterations = Number(parts[1]);
      if (!Number.isInteger(iterations) || iterations < 1000 || iterations > 500_000) {
        return false;
      }
      const expected = pbkdf2Sha256Hex(
        inputPin,
        `awakened:v2:${profile.appLockSalt}`,
        iterations
      );
      return constantTimeEqual(expected, parts[2]);
    }
    // Legacy v1 64-round SHA-256 verification
    return constantTimeEqual(
      legacyHashPin64(inputPin, profile.appLockSalt),
      profile.appLockPinHash
    );
  }
  if (profile.appLockPin) {
    return constantTimeEqual(inputPin, profile.appLockPin);
  }
  return false;
}

export function verifyRecoveryCode(
  inputCode: string,
  storedCode?: string | null
): boolean {
  if (!inputCode || !storedCode) return false;
  const normalize = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return constantTimeEqual(normalize(inputCode), normalize(storedCode));
}

/**
 * Escalating cooldown after consecutive failed PIN attempts:
 * - < 5 attempts: 0s
 * - 5 attempts: 30s
 * - 6 attempts: 60s (1m)
 * - 7 attempts: 300s (5m)
 * - >= 8 attempts: 900s (15m)
 */
export function getLockoutDurationMs(failedAttempts: number): number {
  if (failedAttempts < 5) return 0;
  if (failedAttempts === 5) return 30_000;
  if (failedAttempts === 6) return 60_000;
  if (failedAttempts === 7) return 300_000;
  return 900_000;
}
