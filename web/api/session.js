import {
  MIN_PASSWORD_LENGTH, createAccount, endSession, isConfigured, isLockedOut, isSignedIn, signIn,
} from '../lib/auth.js';
import { guarded, readJson, reply } from '../lib/http.js';

export const GET = guarded(async (request) => {
  const signedIn = await isSignedIn(request);
  return reply(200, { signedIn, configured: signedIn || await isConfigured() });
});

export const POST = guarded(async (request) => {
  const body = await readJson(request);
  const password = body?.password;
  if (typeof password !== 'string' || password.length > 200) return reply(400, { error: 'Enter a password.' });

  if (body.create === true) {
    if (password.length < MIN_PASSWORD_LENGTH) {
      return reply(400, { error: `Use at least ${MIN_PASSWORD_LENGTH} characters.` });
    }
    const cookie = await createAccount(request, password);
    return cookie
      ? reply(200, { signedIn: true }, { 'Set-Cookie': cookie })
      : reply(409, { error: 'A password has already been set. Sign in with it instead.' });
  }

  if (isLockedOut()) return reply(429, { error: 'Too many attempts. Wait a minute and try again.' });
  const cookie = await signIn(request, password);
  return cookie
    ? reply(200, { signedIn: true }, { 'Set-Cookie': cookie })
    : reply(401, { error: 'That password is not right.' });
});

export const DELETE = guarded(async (request) => reply(200, { signedIn: false }, { 'Set-Cookie': endSession(request) }));
