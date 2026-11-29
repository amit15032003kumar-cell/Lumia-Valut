import type { PinCredential } from '../types';

const GUEST_PIN_STORAGE_KEY = 'lumina-vault-guest-pin';

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

export function generatePinSalt(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPinWithSalt(pin: string, salt: string): Promise<string> {
  const encoded = new TextEncoder().encode(`${salt}:${pin}:lumina-private-vault`);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  const hashArray = Array.from(new Uint8Array(digest));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function createPinCredential(pin: string): Promise<PinCredential> {
  if (!isValidPinFormat(pin)) {
    throw new Error('PIN must be 4 to 6 digits.');
  }
  const salt = generatePinSalt();
  const hash = await hashPinWithSalt(pin, salt);
  return { hash, salt };
}

export async function verifyPinCredential(
  pin: string,
  credential: PinCredential | null
): Promise<boolean> {
  if (!credential || !credential.hash || !credential.salt) return false;
  if (!isValidPinFormat(pin)) return false;
  const candidate = await hashPinWithSalt(pin, credential.salt);
  if (candidate.length !== credential.hash.length) return false;

  // Constant-time comparison
  let diff = 0;
  for (let i = 0; i < candidate.length; i++) {
    diff |= candidate.charCodeAt(i) ^ credential.hash.charCodeAt(i);
  }
  return diff === 0;
}

export function loadGuestPinCredential(): PinCredential | null {
  try {
    const raw = localStorage.getItem(GUEST_PIN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PinCredential>;
    if (
      typeof parsed.hash === 'string' &&
      typeof parsed.salt === 'string' &&
      /^[a-f0-9]{64}$/.test(parsed.hash) &&
      /^[a-f0-9]{32}$/.test(parsed.salt)
    ) {
      return { hash: parsed.hash, salt: parsed.salt };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveGuestPinCredential(credential: PinCredential): void {
  try {
    localStorage.setItem(GUEST_PIN_STORAGE_KEY, JSON.stringify(credential));
  } catch {
    // ignore storage failures
  }
}

export function clearGuestPinCredential(): void {
  try {
    localStorage.removeItem(GUEST_PIN_STORAGE_KEY);
  } catch {
    // ignore storage failures
  }
}
