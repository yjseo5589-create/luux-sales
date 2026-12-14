// A local screen lock only. Data permissions are enforced separately by the account and backend.
const salt = 'ddb41b8c8e0e42743af6691b2ed45032';
const digest = '6f9c16c94cb0e7c819cf9a0c1980cae02365bc8e56292db7ebc0b7dadd68a48d';
export async function matchesPasscode(value: string) {
  if (!/^[0-9]{4}$/.test(value)) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(value), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({
    name: 'PBKDF2', salt: encoder.encode(salt), iterations: 600000, hash: 'SHA-256',
  }, key, 256);
  return Array.from(new Uint8Array(bits), byte => byte.toString(16).padStart(2, '0')).join('') === digest;
}
