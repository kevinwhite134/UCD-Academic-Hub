import { isSignedIn } from '../lib/auth.js';
import { guarded, readJson, reply } from '../lib/http.js';
import { ConflictError, store } from '../lib/store.js';
import { cleanState, emptyState, mergeStates, sameState } from '../public/js/model.js';

const FILE = 'hub.json';
const MAX_ATTEMPTS = 6;

export const GET = guarded(async (request) => {
  if (!await isSignedIn(request)) return reply(401, { error: 'Sign in first.' });
  return reply(200, { state: (await store.read(FILE))?.value ?? emptyState() });
});

/** Merges a device's copy into the shared one and returns the result. */
export const POST = guarded(async (request) => {
  if (!await isSignedIn(request)) return reply(401, { error: 'Sign in first.' });
  const body = await readJson(request);
  if (!body?.state) return reply(400, { error: 'Nothing to save.' });
  const incoming = cleanState(body.state);

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const saved = await store.read(FILE);
    const current = saved?.value ?? emptyState();
    const merged = mergeStates(current, incoming);
    if (saved && sameState(current, merged)) return reply(200, { state: merged });
    try {
      await store.write(FILE, merged, saved?.etag ?? null);
      return reply(200, { state: merged });
    } catch (error) {
      if (!(error instanceof ConflictError)) throw error;
      // Another device saved in between: read its version and merge again.
      await new Promise((resolve) => setTimeout(resolve, 50 * attempt * Math.random()));
    }
  }
  return reply(503, { error: 'The shared copy is busy. Your changes will be retried.' });
});
