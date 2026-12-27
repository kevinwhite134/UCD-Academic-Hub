// Small JSON documents with conflict-safe updates. Vercel Blob in production, local files in development.
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { BlobPreconditionFailedError, get, put } from '@vercel/blob';

export class ConflictError extends Error {}

// Test (preview) deployments keep their own copy, one per branch, so they can never touch the real data.
const folder = process.env.VERCEL_ENV === 'preview' ? `preview/${process.env.VERCEL_GIT_COMMIT_REF}/` : '';

const blobStore = {
  async read(name) {
    const result = await get(folder + name, { access: 'private', useCache: false });
    if (!result) return null;
    return {
      value: await new Response(result.stream).json(),
      etag: result.blob.etag.replace(/^W\//, ''),
    };
  },
  /** Writes only if the document is unchanged since `etag` was read (null = it must not exist yet). */
  async write(name, value, etag) {
    const options = { access: 'private', contentType: 'application/json', addRandomSuffix: false };
    try {
      await put(folder + name, JSON.stringify(value), etag ? { ...options, allowOverwrite: true, ifMatch: etag } : options);
    } catch (error) {
      if (error instanceof BlobPreconditionFailedError) throw new ConflictError();
      if (!etag && await this.read(name)) throw new ConflictError();
      throw error;
    }
  },
};

function fileStore(directory) {
  const tag = (body) => createHash('sha1').update(body).digest('hex');
  const load = (name) => readFile(path.join(directory, name), 'utf8').catch((error) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  let queue = Promise.resolve(); // One write at a time, so that each check and write is a single step.
  return {
    async read(name) {
      const body = await load(name);
      return body === null ? null : { value: JSON.parse(body), etag: tag(body) };
    },
    write(name, value, etag) {
      const attempt = queue.then(async () => {
        const body = await load(name);
        if ((body === null ? null : tag(body)) !== etag) throw new ConflictError();
        await mkdir(directory, { recursive: true });
        const file = path.join(directory, name);
        await writeFile(`${file}.new`, JSON.stringify(value)); // Swapped in whole, so a read never sees half a file.
        await rename(`${file}.new`, file);
      });
      queue = attempt.catch(() => {});
      return attempt;
    },
  };
}

export const store = process.env.HUB_DATA_DIR ? fileStore(process.env.HUB_DATA_DIR) : blobStore;
