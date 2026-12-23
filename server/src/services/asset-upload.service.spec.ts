import { AssetMediaStatus } from 'src/dtos/asset-media-response.dto.js';
import { JobName, JobStatus } from 'src/enum.js';
import { AssetUploadService } from 'src/services/asset-upload.service.js';
import { AuthFactory } from 'test/factories/auth.factory.js';
import { factory } from 'test/small.factory.js';
import { ServiceMocks, makeStream, newTestService } from 'test/utils.js';

describe(AssetUploadService.name, () => {
  let sut: AssetUploadService;
  let mocks: ServiceMocks;

  beforeEach(() => {
    ({ sut, mocks } = newTestService(AssetUploadService));
  });

  describe('onStart', () => {
    const assetData = {
      originalFileName: 'test.jpg',
      fileCreatedAt: new Date('2025-01-01T00:00:00Z'),
      fileModifiedAt: new Date('2025-01-01T12:00:00Z'),
      isFavorite: false,
    };
    const checksum = Buffer.from('checksum');
    const auth = AuthFactory.create();
    const overQuota = AuthFactory.create({ quotaSizeInBytes: 2000, quotaUsageInBytes: 1500 });

    it.each([
      ['an unsupported file type', auth, { ...assetData, originalFileName: 'document.xyz' }, 'unsupported file type'],
      ['an upload over quota', overQuota, assetData, 'Quota has been exceeded!'],
      [
        'a live photo video the user cannot access',
        auth,
        { ...assetData, livePhotoVideoId: factory.uuid() },
        'Not found or no asset.update access',
      ],
    ])('should reject %s before creating the upload', async (_, auth, data, message) => {
      mocks.assetUpload.getByChecksum.mockResolvedValue(void 0);

      await expect(sut.onStart(auth, data, checksum, 1024)).rejects.toThrow(message);

      expect(mocks.assetUpload.create).not.toHaveBeenCalled();
    });

    it('should return the existing upload of the same file when over quota', async () => {
      const existing = {
        id: factory.uuid(),
        path: '/upload/existing.jpg',
        createdAt: new Date('2025-01-01T00:00:00Z'),
      };
      mocks.assetUpload.getByChecksum.mockResolvedValue(existing);

      await expect(sut.onStart(overQuota, assetData, checksum, 1024)).resolves.toBe(existing);

      expect(mocks.assetUpload.create).not.toHaveBeenCalled();
    });
  });

  describe('onComplete', () => {
    it('should notify and queue metadata extraction only after the commit and utimes finish', async () => {
      const [assetId, motionAssetId] = [factory.uuid(), factory.uuid()];
      const checksum = Buffer.from('checksum');
      const auth = AuthFactory.create();
      mocks.assetUpload.complete.mockResolvedValue({ duplicateId: null, motionId: motionAssetId });
      mocks.storage.utimes.mockResolvedValue();
      mocks.event.emit.mockImplementation(() => {
        expect(mocks.assetUpload.complete).toHaveResolved();
        return Promise.resolve();
      });
      mocks.job.queue.mockImplementation(() => {
        expect(mocks.assetUpload.complete).toHaveResolved();
        expect(mocks.storage.utimes).toHaveResolved();
        return Promise.resolve();
      });

      const path = `/upload/${assetId}.jpg`;
      await expect(sut.onComplete(auth, assetId, path, checksum, checksum, new Date())).resolves.toEqual({
        id: assetId,
        status: AssetMediaStatus.CREATED,
      });

      expect(mocks.event.emit).toHaveBeenCalledWith('AssetHide', { assetId: motionAssetId, userId: auth.user.id });
    });

    it('should leave the upload pending if setting the file time fails', async () => {
      const assetId = factory.uuid();
      const checksum = Buffer.from('checksum');
      mocks.storage.utimes.mockRejectedValue(new Error('EPERM'));

      await expect(
        sut.onComplete(AuthFactory.create(), assetId, `/upload/${assetId}.jpg`, checksum, checksum, new Date()),
      ).rejects.toThrow('EPERM');

      expect(mocks.assetUpload.complete).not.toHaveBeenCalled();
    });
  });

  describe('removeStaleUploads', () => {
    beforeAll(() => {
      vi.useFakeTimers({ now: new Date('2025-01-04T00:00:00Z') });
    });

    afterAll(() => {
      vi.useRealTimers();
    });

    it('should queue a cleanup job per upload older than the max age', async () => {
      const ids = [factory.uuid(), factory.uuid()];
      mocks.assetJob.streamForAssetUploadCleanupJob.mockReturnValue(makeStream(ids.map((id) => ({ id }))));

      await sut.removeStaleUploads();

      expect(mocks.assetJob.streamForAssetUploadCleanupJob).toHaveBeenCalledWith(new Date('2025-01-01T00:00:00Z'));
      expect(mocks.job.queueAll).toHaveBeenCalledWith(
        ids.map((id) => ({ name: JobName.AssetUploadCleanup, data: { id } })),
      );
    });
  });

  describe('removeStaleUpload', () => {
    it('should cancel a stale upload', async () => {
      const assetId = factory.uuid();
      const path = `/upload/${assetId}/file.jpg`;
      mocks.assetJob.getForAssetUploadCleanupJob.mockResolvedValue({ path });
      mocks.assetUpload.getSidecarPath.mockResolvedValue({ sidecarPath: `${path}.xmp` });
      mocks.assetUpload.delete.mockResolvedValue();

      await expect(sut.removeStaleUpload({ id: assetId })).resolves.toBe(JobStatus.Success);

      expect(mocks.storage.unlink).toHaveBeenCalledWith(path);
      expect(mocks.storage.unlink).toHaveBeenCalledWith(`${path}.xmp`);
      expect(mocks.assetUpload.delete).toHaveBeenCalledWith(assetId);
    });
  });
});
