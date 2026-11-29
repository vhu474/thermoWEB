// Reads the file list from Firebase Storage. Who may read it is decided by
// the Storage security rules (storage.rules), not here: accounts outside
// @thermoflo.co.nz get a 'storage/unauthorized' error.

import {
  FirebaseStorage,
  StorageError,
  getDownloadURL,
  getMetadata,
  listAll,
  ref,
} from 'firebase/storage';

export type StoredFile = {
  name: string;
  size: number;
  updated: Date;
  url: string;
};

export type Folder = { name: string; path: string };

export type FolderListing = { folders: Folder[]; files: StoredFile[] };

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, undefined, { numeric: true });

/** Lists one folder ('' for the top level): its subfolders and its files. */
export const listFolder = async (
  storage: FirebaseStorage,
  path: string
): Promise<FolderListing> => {
  const result = await listAll(path ? ref(storage, path) : ref(storage));

  const files = await Promise.all(
    result.items.map(async (item) => {
      const [metadata, url] = await Promise.all([
        getMetadata(item),
        getDownloadURL(item),
      ]);
      return {
        name: item.name,
        size: metadata.size,
        updated: new Date(metadata.updated),
        url,
      };
    })
  );

  const folders = result.prefixes.map((prefix) => ({
    name: prefix.name,
    path: prefix.fullPath,
  }));

  return { folders: folders.sort(byName), files: files.sort(byName) };
};

/** True when the security rules refused this account. */
export const isAccessDenied = (error: unknown) =>
  (error as StorageError)?.code === 'storage/unauthorized';

/** 1536 → "1.5 KB". */
export const formatSize = (bytes: number) => {
  const units = ['B', 'KB', 'MB', 'GB'];
  let size = bytes;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  const rounded = unit === 0 ? size : Math.round(size * 10) / 10;
  return `${rounded} ${units[unit]}`;
};

/** The folder above `path`: 'a/b' → 'a', 'a' → ''. */
export const parentFolder = (path: string) =>
  path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
