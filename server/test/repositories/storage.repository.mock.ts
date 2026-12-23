import { Mocked, vitest } from 'vitest';
import { StorageCore } from 'src/cores/storage.core.js';
import { StorageRepository } from 'src/repositories/storage.repository.js';
import type { RepositoryInterface } from 'src/types.js';

export const newStorageRepositoryMock = (): Mocked<RepositoryInterface<StorageRepository>> => {
  StorageCore.reset();
  StorageCore.setMediaLocation('/data');

  return {
    createZipStream: vitest.fn(),
    createPlainReadStream: vitest.fn(),
    createReadStream: vitest.fn(),
    createGzip: vitest.fn(),
    createGunzip: vitest.fn(),
    readFile: vitest.fn(),
    readJsonFile: vitest.fn() as Mocked<StorageRepository>['readJsonFile'],
    createFile: vitest.fn(),
    createWriteStream: vitest.fn(),
    createOrOverwriteFile: vitest.fn(),
    existsSync: vitest.fn(),
    overwriteFile: vitest.fn(),
    unlink: vitest.fn(),
    unlinkDir: vitest.fn().mockResolvedValue(true),
    removeEmptyDirs: vitest.fn(),
    checkFileExists: vitest.fn(),
    mkdirSync: vitest.fn(),
    checkDiskUsage: vitest.fn(),
    readdir: vitest.fn(),
    realpath: vitest.fn().mockImplementation((filepath: string) => Promise.resolve(filepath)),
    stat: vitest.fn(),
    walk: vitest.fn().mockImplementation(async function* () {}),
    rename: vitest.fn(),
    copyFile: vitest.fn(),
    utimes: vitest.fn(),
    watchDir: vitest.fn().mockImplementation(() => ({ close: vitest.fn(), on: vitest.fn() })),
  };
};
