// One owner, one password. The password hash and the session signing key live in the private store.
import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { ConflictError, store } from './store.js';

const FILE = 'auth.json';
const COOKIE = 'hub_session';
const SESSION_SECONDS = 180 * 24 * 60 * 60;
const CACHE_MS = 5 * 60 * 1000;
const MAX_FAILURES = 10;
const LOCKOUT_MS = 60 * 1000;
export const MIN_PASSWORD_LENGTH = 10;

const derive = promisify(scrypt);
const hashPassword = (password, salt) => derive(password.normalize('NFKC'), Buffer.from(salt, 'hex'), 32, {
  N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024,
});
const sign = (value, key) => createHmac('sha256', Buffer.from(key, 'hex')).update(value).digest('base64url');
const equal = (a, b) => a.length === b.length && timingSafeEqual(a, b);

let cached = null;
async function account({ fresh = false } = {}) {
  if (!fresh && cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  const value = (await store.read(FILE))?.value ?? null;
  cached = value && { value, at: Date.now() };
  return value;
}

export const isConfigured = async () => await account() !== null;

export async function isSignedIn(request) {
  const cookies = (request.headers.get('cookie') ?? '').split(/;\s*/);
  const token = cookies.find((cookie) => cookie.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  const [expires, signature] = token?.split('.') ?? [];
  if (!signature || !(Number(expires) > Date.now())) return false;
  const owner = await account();
  return owner !== null && equal(Buffer.from(signature), Buffer.from(sign(expires, owner.sessionKey)));
}

function cookie(request, value, maxAge) {
  const secure = new URL(request.url).hostname === 'localhost' ? '' : ' Secure;';
  return `${COOKIE}=${value}; Path=/; HttpOnly;${secure} SameSite=Strict; Max-Age=${maxAge}`;
}

function startSession(request, owner) {
  const expires = String(Date.now() + SESSION_SECONDS * 1000);
  return cookie(request, `${expires}.${sign(expires, owner.sessionKey)}`, SESSION_SECONDS);
}
export const endSession = (request) => cookie(request, '', 0);

/** Sets the password on first use. Returns a session cookie, or null if one has already been set. */
export async function createAccount(request, password) {
  const salt = randomBytes(16).toString('hex');
  const owner = {
    salt,
    hash: (await hashPassword(password, salt)).toString('hex'),
    sessionKey: randomBytes(32).toString('hex'),
  };
  try {
    await store.write(FILE, owner, null);
  } catch (error) {
    if (error instanceof ConflictError) return null;
    throw error;
  }
  cached = null;
  return startSession(request, owner);
}

let failures = 0;
let lockedUntil = 0;
export const isLockedOut = () => Date.now() < lockedUntil;

/** Returns a session cookie, or null if the password is wrong. */
export async function signIn(request, password) {
  const owner = await account({ fresh: true });
  if (!owner) return null;
  if (!equal(await hashPassword(password, owner.salt), Buffer.from(owner.hash, 'hex'))) {
    if (++failures >= MAX_FAILURES) {
      failures = 0;
      lockedUntil = Date.now() + LOCKOUT_MS;
    }
    return null;
  }
  failures = 0;
  return startSession(request, owner);
}
