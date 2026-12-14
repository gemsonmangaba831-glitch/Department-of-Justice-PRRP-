// Browser-compatible cryptographic helpers (PBKDF2-SHA256 + Scrypt verification)
// Zero Node.js built-ins so the app runs 100% client-side on static hosting (Vercel).

const encoder = new TextEncoder();

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function randomHex(byteLength = 16): string {
  const buf = new Uint8Array(byteLength);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < byteLength; i++) {
      buf[i] = Math.floor(Math.random() * 256);
    }
  }
  return toHex(buf);
}

export function constantTimeEqualHex(aHex: string, bHex: string): boolean {
  if (aHex.length !== bHex.length) return false;
  let diff = 0;
  for (let i = 0; i < aHex.length; i++) {
    diff |= aHex.charCodeAt(i) ^ bHex.charCodeAt(i);
  }
  return diff === 0;
}

// Pure-JS SHA-256 fallback when crypto.subtle is unavailable (non-HTTPS LAN testing)
const K256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

function sha256Sync(data: Uint8Array): Uint8Array {
  const bitLen = data.length * 8;
  const padLen = ((data.length + 9 + 63) & ~63);
  const padded = new Uint8Array(padLen);
  padded.set(data);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(padLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < padLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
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
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K256[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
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

function hmacSha256Sync(key: Uint8Array, msg: Uint8Array): Uint8Array {
  const k = key.length > 64 ? sha256Sync(key) : key;
  const ipad = new Uint8Array(64);
  const opad = new Uint8Array(64);
  ipad.fill(0x36);
  opad.fill(0x5c);
  for (let i = 0; i < k.length; i++) {
    ipad[i] ^= k[i];
    opad[i] ^= k[i];
  }
  const inner = new Uint8Array(64 + msg.length);
  inner.set(ipad);
  inner.set(msg, 64);
  const innerHash = sha256Sync(inner);

  const outer = new Uint8Array(64 + 32);
  outer.set(opad);
  outer.set(innerHash, 64);
  return sha256Sync(outer);
}

function pbkdf2Sha256Sync(
  passwordBytes: Uint8Array,
  saltBytes: Uint8Array,
  iterations: number,
  dkLen: number
): Uint8Array {
  const blocks = Math.ceil(dkLen / 32);
  const out = new Uint8Array(blocks * 32);
  const uInput = new Uint8Array(saltBytes.length + 4);
  uInput.set(saltBytes);

  for (let blockIdx = 1; blockIdx <= blocks; blockIdx++) {
    uInput[saltBytes.length] = (blockIdx >>> 24) & 0xff;
    uInput[saltBytes.length + 1] = (blockIdx >>> 16) & 0xff;
    uInput[saltBytes.length + 2] = (blockIdx >>> 8) & 0xff;
    uInput[saltBytes.length + 3] = blockIdx & 0xff;

    let u = hmacSha256Sync(passwordBytes, uInput);
    const t = new Uint8Array(u);
    for (let iter = 1; iter < iterations; iter++) {
      u = hmacSha256Sync(passwordBytes, u);
      for (let j = 0; j < 32; j++) {
        t[j] ^= u[j];
      }
    }
    out.set(t, (blockIdx - 1) * 32);
  }
  return out.slice(0, dkLen);
}

async function pbkdf2Sha256Async(
  passwordBytes: Uint8Array,
  saltBytes: Uint8Array,
  iterations: number,
  dkLen: number
): Promise<Uint8Array> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const key = await crypto.subtle.importKey(
        'raw',
        passwordBytes as BufferSource,
        'PBKDF2',
        false,
        ['deriveBits']
      );
      const bits = await crypto.subtle.deriveBits(
        {
          name: 'PBKDF2',
          salt: saltBytes as BufferSource,
          iterations,
          hash: 'SHA-256',
        },
        key,
        dkLen * 8
      );
      return new Uint8Array(bits);
    } catch {
      // Fall through to sync JS fallback
    }
  }
  return pbkdf2Sha256Sync(passwordBytes, saltBytes, iterations, dkLen);
}

// Salsa20/8 core for scrypt (matches Node crypto.scryptSync default N=16384, r=8, p=1)
function salsa208(b: Int32Array): void {
  let x0 = b[0], x1 = b[1], x2 = b[2], x3 = b[3];
  let x4 = b[4], x5 = b[5], x6 = b[6], x7 = b[7];
  let x8 = b[8], x9 = b[9], x10 = b[10], x11 = b[11];
  let x12 = b[12], x13 = b[13], x14 = b[14], x15 = b[15];

  for (let i = 0; i < 8; i += 2) {
    let t = (x0 + x12) | 0; x4 ^= (t << 7) | (t >>> 25);
    t = (x4 + x0) | 0; x8 ^= (t << 9) | (t >>> 23);
    t = (x8 + x4) | 0; x12 ^= (t << 13) | (t >>> 19);
    t = (x12 + x8) | 0; x0 ^= (t << 18) | (t >>> 14);

    t = (x5 + x1) | 0; x9 ^= (t << 7) | (t >>> 25);
    t = (x9 + x5) | 0; x13 ^= (t << 9) | (t >>> 23);
    t = (x13 + x9) | 0; x1 ^= (t << 13) | (t >>> 19);
    t = (x1 + x13) | 0; x5 ^= (t << 18) | (t >>> 14);

    t = (x10 + x6) | 0; x14 ^= (t << 7) | (t >>> 25);
    t = (x14 + x10) | 0; x2 ^= (t << 9) | (t >>> 23);
    t = (x2 + x14) | 0; x6 ^= (t << 13) | (t >>> 19);
    t = (x6 + x2) | 0; x10 ^= (t << 18) | (t >>> 14);

    t = (x15 + x11) | 0; x3 ^= (t << 7) | (t >>> 25);
    t = (x3 + x15) | 0; x7 ^= (t << 9) | (t >>> 23);
    t = (x7 + x3) | 0; x11 ^= (t << 13) | (t >>> 19);
    t = (x11 + x7) | 0; x15 ^= (t << 18) | (t >>> 14);

    t = (x0 + x3) | 0; x1 ^= (t << 7) | (t >>> 25);
    t = (x1 + x0) | 0; x2 ^= (t << 9) | (t >>> 23);
    t = (x2 + x1) | 0; x3 ^= (t << 13) | (t >>> 19);
    t = (x3 + x2) | 0; x0 ^= (t << 18) | (t >>> 14);

    t = (x5 + x4) | 0; x6 ^= (t << 7) | (t >>> 25);
    t = (x6 + x5) | 0; x7 ^= (t << 9) | (t >>> 23);
    t = (x7 + x6) | 0; x4 ^= (t << 13) | (t >>> 19);
    t = (x4 + x7) | 0; x5 ^= (t << 18) | (t >>> 14);

    t = (x10 + x9) | 0; x11 ^= (t << 7) | (t >>> 25);
    t = (x11 + x10) | 0; x8 ^= (t << 9) | (t >>> 23);
    t = (x8 + x11) | 0; x9 ^= (t << 13) | (t >>> 19);
    t = (x9 + x8) | 0; x10 ^= (t << 18) | (t >>> 14);

    t = (x15 + x14) | 0; x12 ^= (t << 7) | (t >>> 25);
    t = (x12 + x15) | 0; x13 ^= (t << 9) | (t >>> 23);
    t = (x13 + x12) | 0; x14 ^= (t << 13) | (t >>> 19);
    t = (x14 + x13) | 0; x15 ^= (t << 18) | (t >>> 14);
  }

  b[0] = (b[0] + x0) | 0; b[1] = (b[1] + x1) | 0; b[2] = (b[2] + x2) | 0; b[3] = (b[3] + x3) | 0;
  b[4] = (b[4] + x4) | 0; b[5] = (b[5] + x5) | 0; b[6] = (b[6] + x6) | 0; b[7] = (b[7] + x7) | 0;
  b[8] = (b[8] + x8) | 0; b[9] = (b[9] + x9) | 0; b[10] = (b[10] + x10) | 0; b[11] = (b[11] + x11) | 0;
  b[12] = (b[12] + x12) | 0; b[13] = (b[13] + x13) | 0; b[14] = (b[14] + x14) | 0; b[15] = (b[15] + x15) | 0;
}

function blockMix(B: Int32Array, bOffset: number, Y: Int32Array, r: number): void {
  const X = new Int32Array(16);
  const blockWords = 32 * r;
  X.set(B.subarray(bOffset + blockWords - 16, bOffset + blockWords));

  for (let i = 0; i < 2 * r; i++) {
    const srcOff = bOffset + i * 16;
    for (let k = 0; k < 16; k++) {
      X[k] ^= B[srcOff + k];
    }
    salsa208(X);
    const dstOff = (i & 1) === 0 ? (i >>> 1) * 16 : (r + (i >>> 1)) * 16;
    Y.set(X, dstOff);
  }
  B.set(Y, bOffset);
}

function smix(BBytes: Uint8Array, r = 8, N = 16384): void {
  const blockWords = 32 * r;
  const B = new Int32Array(blockWords);
  const view = new DataView(BBytes.buffer, BBytes.byteOffset, BBytes.byteLength);
  for (let i = 0; i < blockWords; i++) {
    B[i] = view.getInt32(i * 4, true);
  }

  const V = new Int32Array(N * blockWords);
  const Y = new Int32Array(blockWords);

  for (let i = 0; i < N; i++) {
    V.set(B, i * blockWords);
    blockMix(B, 0, Y, r);
  }

  const mask = N - 1;
  for (let i = 0; i < N; i++) {
    const j = B[(2 * r - 1) * 16] & mask;
    const vOff = j * blockWords;
    for (let k = 0; k < blockWords; k++) {
      B[k] ^= V[vOff + k];
    }
    blockMix(B, 0, Y, r);
  }

  for (let i = 0; i < blockWords; i++) {
    view.setInt32(i * 4, B[i], true);
  }
}

export async function verifyScryptPassword(
  password: string,
  saltStr: string,
  expectedHashHex: string
): Promise<boolean> {
  const pwBytes = encoder.encode(password);
  const saltBytes = encoder.encode(saltStr);
  const r = 8;
  const N = 16384;
  const dkLen = 64;
  const B = await pbkdf2Sha256Async(pwBytes, saltBytes, 1, 128 * r);
  smix(B, r, N);
  const dk = await pbkdf2Sha256Async(pwBytes, B, 1, dkLen);
  return constantTimeEqualHex(toHex(dk), expectedHashHex);
}

export async function hashPasswordPbkdf2(
  password: string,
  saltHex?: string
): Promise<{ salt: string; hash: string }> {
  const usedSalt = saltHex || randomHex(16);
  const pwBytes = encoder.encode(password);
  const saltBytes = fromHex(usedSalt);
  const derived = await pbkdf2Sha256Async(pwBytes, saltBytes, 10000, 32);
  return { salt: usedSalt, hash: toHex(derived) };
}

export async function verifyPasswordRecord(
  password: string,
  salt: string,
  expectedHash: string,
  algo: 'pbkdf2' | 'scrypt' = 'pbkdf2'
): Promise<boolean> {
  if (!expectedHash) return false;
  if (algo === 'scrypt') {
    return verifyScryptPassword(password, salt, expectedHash);
  }
  const { hash } = await hashPasswordPbkdf2(password, salt);
  return constantTimeEqualHex(hash, expectedHash);
}
