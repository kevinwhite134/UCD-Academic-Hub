const MAX_BODY_BYTES = 2 * 1024 * 1024;

export const reply = (status, body, headers = {}) => Response.json(body, {
  status, headers: { 'Cache-Control': 'no-store', ...headers },
});

/** Requiring JSON means another site cannot submit a plain form here. Returns null if unusable. */
export async function readJson(request) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) return null;
  const body = await request.text();
  if (body.length > MAX_BODY_BYTES) return null;
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

/** Turns an unexpected failure into a plain 500, with the detail kept in the server log. */
export const guarded = (handler) => async (request) => {
  try {
    return await handler(request);
  } catch (error) {
    console.error(error);
    return reply(500, { error: 'Something went wrong on the server. Try again shortly.' });
  }
};
