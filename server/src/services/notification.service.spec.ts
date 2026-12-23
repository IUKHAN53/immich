import { defaults } from 'src/dtos/config.dto.js';
import { JobName, JobStatus, NotificationType } from 'src/enum.js';
import { Resource } from 'src/resource-paths.js';
import { NotificationService } from 'src/services/notification.service.js';
import { AlbumFactory } from 'test/factories/album.factory.js';
import { AuthFactory } from 'test/factories/auth.factory.js';
import { UserFactory } from 'test/factories/user.factory.js';
import { notificationStub } from 'test/fixtures/notification.stub.js';
import { getForAlbum } from 'test/mappers.js';
import { newUuid } from 'test/small.factory.js';
import { ServiceMocks, expectResourceEvents, newTestService } from 'test/utils.js';

describe(NotificationService.name, () => {
  let sut: NotificationService;
  let mocks: ServiceMocks;

  beforeEach(() => {
    ({ sut, mocks } = newTestService(NotificationService));
  });

  it('should work', () => {
    expect(sut).toBeDefined();
  });

  describe('updateAll', () => {
    it('should tell only the notification owner', async () => {
      const auth = AuthFactory.create();
      const ids = [newUuid(), newUuid()];
      mocks.access.notification.checkOwnerAccess.mockResolvedValue(new Set(ids));
      mocks.notification.updateAll.mockResolvedValue();

      await sut.updateAll(auth, { ids, readAt: new Date() });

      expectResourceEvents(mocks, { userIds: [auth.user.id], changed: [Resource.notifications()] });
    });
  });

  describe('deleteAll', () => {
    it('should tell only the notification owner', async () => {
      const auth = AuthFactory.create();
      const ids = [newUuid(), newUuid()];
      mocks.access.notification.checkOwnerAccess.mockResolvedValue(new Set(ids));
      mocks.notification.deleteAll.mockResolvedValue();

      await sut.deleteAll(auth, { ids });

      expectResourceEvents(mocks, { userIds: [auth.user.id], deleted: ids.map((id) => Resource.notification({ id })) });
    });
  });

  describe('update', () => {
    it('should tell only the notification owner', async () => {
      const auth = AuthFactory.create();
      const id = newUuid();
      mocks.access.notification.checkOwnerAccess.mockResolvedValue(new Set([id]));
      mocks.notification.update.mockResolvedValue({ ...notificationStub.albumEvent, id });

      await sut.update(auth, id, { readAt: new Date() });

      expectResourceEvents(mocks, { userIds: [auth.user.id], changed: [Resource.notification({ id })] });
    });
  });

  describe('delete', () => {
    it('should tell only the notification owner', async () => {
      const auth = AuthFactory.create();
      const id = newUuid();
      mocks.access.notification.checkOwnerAccess.mockResolvedValue(new Set([id]));
      mocks.notification.delete.mockResolvedValue();

      await sut.delete(auth, id);
      expectResourceEvents(mocks, { userIds: [auth.user.id], deleted: [Resource.notification({ id })] });
    });
  });

  describe('onConfigUpdate', () => {
    it('should emit client and server events', () => {
      const update = { oldConfig: defaults, newConfig: defaults };
      expect(sut.onConfigUpdate(update)).toBeUndefined();
      expect(mocks.websocket.clientBroadcast).toHaveBeenCalledWith('on_config_update');
      expect(mocks.websocket.serverSend).toHaveBeenCalledWith('ConfigUpdate', update);
    });
  });

  describe('onAssetHide', () => {
    it('should send connected clients an event', () => {
      sut.onAssetHide({ assetId: 'asset-id', userId: 'user-id' });
      expect(mocks.websocket.clientSend).toHaveBeenCalledWith('on_asset_hidden', 'user-id', 'asset-id');
    });
  });

  describe('onAssetShow', () => {
    it('should queue the generate thumbnail job', async () => {
      await sut.onAssetShow({ assetId: 'asset-id', userId: 'user-id' });
      expect(mocks.job.queue).toHaveBeenCalledWith({
        name: JobName.AssetGenerateThumbnails,
        data: { id: 'asset-id', notify: true },
      });
    });
  });

  describe('onAlbumUpdateEvent', () => {
    it('should send a websocket event to every user and queue notify jobs for recipients', async () => {
      await sut.onAlbumUpdate({ id: 'album', userIds: ['1', '42'], recipientIds: ['42'] });
      expect(mocks.websocket.clientSend).toHaveBeenCalledWith('on_album_update', '1', 'album');
      expect(mocks.websocket.clientSend).toHaveBeenCalledWith('on_album_update', '42', 'album');
      expect(mocks.job.queue).toHaveBeenCalledExactlyOnceWith({
        name: JobName.NotifyAlbumUpdate,
        data: { id: 'album', recipientId: '42', delay: 300_000 },
      });
    });

    it('should not queue notify jobs when there are no recipients', async () => {
      await sut.onAlbumUpdate({ id: 'album', userIds: ['1'], recipientIds: [] });
      expect(mocks.websocket.clientSend).toHaveBeenCalledWith('on_album_update', '1', 'album');
      expect(mocks.job.queue).not.toHaveBeenCalled();
    });
  });

  describe('onAlbumInviteEvent', () => {
    it('should queue notify album invite event', async () => {
      await sut.onAlbumInvite({ id: '', userId: '42', senderName: 'foo' });
      expect(mocks.job.queue).toHaveBeenCalledWith({
        name: JobName.NotifyAlbumInvite,
        data: { id: '', recipientId: '42', senderName: 'foo' },
      });
    });
  });

  describe('onSessionDeleteEvent', () => {
    it('should send a on_session_delete client event', () => {
      vi.useFakeTimers();
      sut.onSessionDelete({ sessionId: 'id' });
      expect(mocks.websocket.clientSend).not.toHaveBeenCalled();

      vi.advanceTimersByTime(500);

      expect(mocks.websocket.clientSend).toHaveBeenCalledWith('on_session_delete', 'id', 'id');
    });
  });

  describe('onAssetTrash', () => {
    it('should send connected clients an websocket', () => {
      sut.onAssetTrash({ assetId: 'asset-id', userId: 'user-id' });
      expect(mocks.websocket.clientSend).toHaveBeenCalledWith('on_asset_trash', 'user-id', ['asset-id']);
    });
  });

  describe('onAssetDelete', () => {
    it('should send connected clients an event', () => {
      sut.onAssetDelete({ assetId: 'asset-id', userId: 'user-id' });
      expect(mocks.websocket.clientSend).toHaveBeenCalledWith('on_asset_delete', 'user-id', 'asset-id');
    });
  });

  describe('onAssetsTrash', () => {
    it('should send connected clients an event', () => {
      sut.onAssetsTrash({ assetIds: ['asset-id'], userId: 'user-id' });
      expect(mocks.websocket.clientSend).toHaveBeenCalledWith('on_asset_trash', 'user-id', ['asset-id']);
    });
  });

  describe('onAssetsRestore', () => {
    it('should send connected clients an event', () => {
      sut.onAssetsRestore({ assetIds: ['asset-id'], userId: 'user-id' });
      expect(mocks.websocket.clientSend).toHaveBeenCalledWith('on_asset_restore', 'user-id', ['asset-id']);
    });
  });

  describe('onStackCreate', () => {
    it('should send connected clients an event', () => {
      sut.onStackCreate({ stackId: 'stack-id', userId: 'user-id' });
      expect(mocks.websocket.clientSend).toHaveBeenCalledWith('on_asset_stack_update', 'user-id');
    });
  });

  describe('onStackUpdate', () => {
    it('should send connected clients an event', () => {
      sut.onStackUpdate({ stackId: 'stack-id', userId: 'user-id' });
      expect(mocks.websocket.clientSend).toHaveBeenCalledWith('on_asset_stack_update', 'user-id');
    });
  });

  describe('onStackDelete', () => {
    it('should send connected clients an event', () => {
      sut.onStackDelete({ stackId: 'stack-id', userId: 'user-id' });
      expect(mocks.websocket.clientSend).toHaveBeenCalledWith('on_asset_stack_update', 'user-id');
    });
  });

  describe('onStacksDelete', () => {
    it('should send connected clients an event', () => {
      sut.onStacksDelete({ stackIds: ['stack-id'], userId: 'user-id' });
      expect(mocks.websocket.clientSend).toHaveBeenCalledWith('on_asset_stack_update', 'user-id');
    });
  });

  describe('handleAlbumInvite', () => {
    it('should skip if album could not be found', async () => {
      await expect(sut.handleAlbumInvite({ id: '', recipientId: '', senderName: 'foo' })).resolves.toBe(
        JobStatus.Skipped,
      );
      expect(mocks.user.get).not.toHaveBeenCalled();
    });

    it('should skip if recipient could not be found', async () => {
      mocks.album.getById.mockResolvedValue(getForAlbum(AlbumFactory.create()));

      await expect(sut.handleAlbumInvite({ id: '', recipientId: '', senderName: 'foo' })).resolves.toBe(
        JobStatus.Skipped,
      );
      expect(mocks.notification.create).not.toHaveBeenCalled();
    });

    it('should create an in-app notification', async () => {
      const user = UserFactory.create();
      const album = AlbumFactory.create();
      mocks.album.getById.mockResolvedValue(getForAlbum(album));
      mocks.user.get.mockResolvedValue(user);
      mocks.notification.create.mockResolvedValue(notificationStub.albumEvent);

      await expect(sut.handleAlbumInvite({ id: album.id, recipientId: user.id, senderName: 'foo' })).resolves.toBe(
        JobStatus.Success,
      );
      expect(mocks.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({ userId: user.id, type: NotificationType.AlbumInvite }),
      );
      expect(mocks.websocket.clientSend).toHaveBeenCalledWith('on_notification', user.id, expect.anything());
      expect(mocks.job.queue).not.toHaveBeenCalled();
    });
  });

  describe('handleAlbumUpdate', () => {
    it('should skip if album could not be found', async () => {
      await expect(sut.handleAlbumUpdate({ id: '', recipientId: '1' })).resolves.toBe(JobStatus.Skipped);
      expect(mocks.user.get).not.toHaveBeenCalled();
    });

    it('should skip recipient that could not be looked up', async () => {
      const album = AlbumFactory.from().albumUser({ userId: 'non-existent' }).build();
      mocks.album.getById.mockResolvedValue(getForAlbum(album));

      await expect(sut.handleAlbumUpdate({ id: '', recipientId: 'non-existent' })).resolves.toBe(JobStatus.Skipped);
      expect(mocks.user.get).toHaveBeenCalledWith('non-existent', { withDeleted: false });
      expect(mocks.notification.create).not.toHaveBeenCalled();
    });

    it('should create an in-app notification', async () => {
      const user = UserFactory.create();
      const album = AlbumFactory.from().albumUser({ userId: user.id }).build();
      mocks.album.getById.mockResolvedValue(getForAlbum(album));
      mocks.user.get.mockResolvedValue(user);
      mocks.notification.create.mockResolvedValue(notificationStub.albumEvent);

      await expect(sut.handleAlbumUpdate({ id: album.id, recipientId: user.id })).resolves.toBe(JobStatus.Success);
      expect(mocks.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({ userId: user.id, type: NotificationType.AlbumUpdate }),
      );
      expect(mocks.websocket.clientSend).toHaveBeenCalledWith('on_notification', user.id, expect.anything());
      expect(mocks.job.queue).not.toHaveBeenCalled();
    });

    it('should add new recipients for new images if job is already queued', async () => {
      await sut.onAlbumUpdate({ id: '1', userIds: ['2'], recipientIds: ['2'] });
      expect(mocks.job.removeJob).toHaveBeenCalledWith(JobName.NotifyAlbumUpdate, '1/2');
      expect(mocks.job.queue).toHaveBeenCalledWith({
        name: JobName.NotifyAlbumUpdate,
        data: {
          id: '1',
          delay: 300_000,
          recipientId: '2',
        },
      });
    });
  });
});
