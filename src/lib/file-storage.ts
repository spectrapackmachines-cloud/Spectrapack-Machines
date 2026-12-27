import 'server-only';
import { mkdir, rename, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { getSiteOrigin } from './runtime-config';

export const usesFileStorage = () => process.env.STORAGE_DRIVER === 'local';
export const fileStorageBucket = () => process.env.STORAGE_BUCKET || 'site-assets';
export const publicStoragePrefix = () => `${getSiteOrigin()}/media/${encodeURIComponent(fileStorageBucket())}/`;

function storageFile(objectPath: string) {
  const parts = objectPath.split('/');
  if (!parts.length || parts.some(part => !part || part === '.' || part === '..' || /[\\\x00]/.test(part))) {
    throw new Error('Invalid storage object path.');
  }
  const root = path.resolve(process.env.STORAGE_PATH || 'storage', fileStorageBucket());
  const file = path.resolve(root, ...parts);
  if (!file.startsWith(root + path.sep)) throw new Error('Invalid storage object path.');
  return file;
}

export async function saveStorageObject(objectPath: string, bytes: Buffer) {
  const file = storageFile(objectPath);
  await mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, bytes, { flag: 'wx' });
    await rename(temporary, file);
  } finally {
    await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error; });
  }
  return publicStoragePrefix() + objectPath.split('/').map(encodeURIComponent).join('/');
}

export async function removeStorageObjects(objectPaths: string[]) {
  for (const objectPath of objectPaths) {
    await unlink(storageFile(objectPath)).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
  }
}
