import { R_OK } from 'node:constants';
import { mkdir, mkdtempDisposable, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { LoggingRepository } from 'src/repositories/logging.repository.js';
import { StorageRepository, type WalkOptionsDto } from 'src/repositories/storage.repository.js';
import { automock } from 'test/utils.js';

type CrawlOptions = Omit<WalkOptionsDto, 'take'>;

interface Test {
  test: string;
  options: CrawlOptions;
  files: Record<string, boolean>;
}

const tests: Test[] = [
  {
    test: 'should return empty when crawling an empty path list',
    options: {
      pathsToCrawl: [],
    },
    files: {},
  },
  {
    test: 'should exclude by file extension without case sensitivity',
    options: {
      pathsToCrawl: ['/photos/'],
      exclusionPatterns: ['**/*.TIF'],
    },
    files: {
      '/photos/image.jpg': true,
      '/photos/image.tif': false,
    },
  },
  {
    test: 'should exclude by folder',
    options: {
      pathsToCrawl: ['/photos/'],
      exclusionPatterns: ['**/raw/**'],
    },
    files: {
      '/photos/image.jpg': true,
      '/photos/raw/image.jpg': false,
      '/photos/raw2/image.jpg': true,
      '/photos/folder/raw/image.jpg': false,
      '/photos/crawl/image.jpg': true,
    },
  },
  {
    test: 'should walk multiple paths',
    options: {
      pathsToCrawl: ['/photos/', '/images/', '/albums/'],
    },
    files: {
      '/photos/image1.jpg': true,
      '/images/image2.jpg': true,
      '/albums/image3.jpg': true,
    },
  },
  {
    test: 'should walk a single path without trailing slash',
    options: {
      pathsToCrawl: ['/photos'],
    },
    files: {
      '/photos/image.jpg': true,
    },
  },
  {
    test: 'should walk a single path',
    options: {
      pathsToCrawl: ['/photos/'],
    },
    files: {
      '/photos/image.jpg': true,
      '/photos/subfolder/image1.jpg': true,
      '/photos/subfolder/image2.jpg': true,
      '/image1.jpg': false,
    },
  },
  {
    test: 'should filter file extensions',
    options: {
      pathsToCrawl: ['/photos/'],
    },
    files: {
      '/photos/image.jpg': true,
      '/photos/image.txt': false,
      '/photos/1': false,
    },
  },
  {
    test: 'should include photo and video extensions',
    options: {
      pathsToCrawl: ['/photos/', '/videos/'],
    },
    files: {
      '/photos/image.jpg': true,
      '/photos/image.jpeg': true,
      '/photos/image.heic': true,
      '/photos/image.heif': true,
      '/photos/image.png': true,
      '/photos/image.gif': true,
      '/photos/image.tif': true,
      '/photos/image.tiff': true,
      '/photos/image.webp': true,
      '/photos/image.dng': true,
      '/photos/image.nef': true,
      '/videos/video.mp4': true,
      '/videos/video.mov': true,
      '/videos/video.webm': true,
    },
  },
  {
    test: 'should check file extensions without case sensitivity',
    options: {
      pathsToCrawl: ['/photos/'],
    },
    files: {
      '/photos/image.jpg': true,
      '/photos/image.Jpg': true,
      '/photos/image.jpG': true,
      '/photos/image.JPG': true,
      '/photos/image.jpEg': true,
      '/photos/image.TIFF': true,
      '/photos/image.tif': true,
      '/photos/image.dng': true,
      '/photos/image.NEF': true,
    },
  },
  {
    test: 'should support special characters in paths',
    options: {
      pathsToCrawl: ['/photos (new)'],
    },
    files: {
      ['/photos (new)/1.jpg']: true,
    },
  },
];

const newRoot = () => mkdtempDisposable(join(tmpdir(), 'immich-storage-'));

const writeFiles = async (root: string, files: string[]) => {
  for (const file of files) {
    await mkdir(dirname(root + file), { recursive: true });
    await writeFile(root + file, '');
  }
};

const inRoot = (root: string, options: CrawlOptions): CrawlOptions => ({
  ...options,
  pathsToCrawl: options.pathsToCrawl.map((path) => root + path),
});

describe(StorageRepository.name, () => {
  let sut: StorageRepository;

  beforeEach(() => {
    // eslint-disable-next-line no-sparse-arrays
    sut = new StorageRepository(automock(LoggingRepository, { args: [, { getEnv: () => ({}) }], strict: false }));
  });

  it('should skip symbolic links to files and directories', async () => {
    await using root = await newRoot();
    await writeFiles(root.path, [
      '/photos/image.jpg',
      '/photos/subfolder/image.jpg',
      '/outside/secret.txt',
      '/outside/album/image.jpg',
    ]);
    await symlink(`${root.path}/outside/secret.txt`, `${root.path}/photos/file-link.jpg`);
    await symlink(`${root.path}/outside/album`, `${root.path}/photos/directory-link`);
    await symlink(`${root.path}/photos/image.jpg`, `${root.path}/photos/internal-file-link.jpg`);
    await symlink(`${root.path}/photos/subfolder`, `${root.path}/photos/internal-directory-link`);
    await symlink(`${root.path}/outside/missing.jpg`, `${root.path}/photos/broken-link.jpg`);

    const batches = await Array.fromAsync(sut.walk({ pathsToCrawl: [`${root.path}/photos`], take: 1 }));

    expect(batches.flat().toSorted()).toEqual([
      `${root.path}/photos/image.jpg`,
      `${root.path}/photos/subfolder/image.jpg`,
    ]);
  });

  describe('walk', () => {
    for (const { test, options, files } of tests) {
      it(test, async () => {
        await using root = await newRoot();
        await writeFiles(root.path, Object.keys(files));

        const batches = await Array.fromAsync(sut.walk({ ...inRoot(root.path, options), take: 1000 }));
        const expected = Object.entries(files)
          .filter((entry) => entry[1])
          .map(([file]) => root.path + file);

        expect(batches.flat().toSorted()).toEqual(expected.toSorted());
      });
    }

    it('should yield batches of the requested size and the remainder last', async () => {
      await using root = await newRoot();
      await writeFiles(root.path, ['/photos/1.jpg', '/photos/2.jpg', '/photos/3.jpg']);

      const batches = await Array.fromAsync(sut.walk({ pathsToCrawl: [`${root.path}/photos`], take: 2 }));

      expect(batches.map((batch) => batch.length)).toEqual([2, 1]);
      expect(batches.flat().toSorted()).toEqual([
        `${root.path}/photos/1.jpg`,
        `${root.path}/photos/2.jpg`,
        `${root.path}/photos/3.jpg`,
      ]);
    });
  });

  describe('checkFileExists', () => {
    it.for(['PHOTO.xmp', 'photo.XMP'])(
      'should not match %s with different case on a case-sensitive filesystem',
      async (filename, { skip }) => {
        await using tempDir = await newRoot();
        await writeFile(join(tempDir.path, 'case-probe'), 'test');
        if (await sut.checkFileExists(join(tempDir.path, 'CASE-PROBE'), R_OK)) {
          skip();
        }
        const candidate = join(tempDir.path, filename);
        await writeFile(candidate, 'test');

        await expect(sut.checkFileExists(candidate, R_OK)).resolves.toBe(true);
        await expect(sut.checkFileExists(join(tempDir.path, 'photo.xmp'), R_OK)).resolves.toBe(false);
      },
    );
  });
});
