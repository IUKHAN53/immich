import { Mocked, vitest } from 'vitest';
import { AccessRepository } from 'src/repositories/access.repository.js';
import type { RepositoryInterface } from 'src/types.js';

type IAccessRepository = { [K in keyof AccessRepository]: RepositoryInterface<AccessRepository[K]> };

export type IAccessRepositoryMock = {
  [K in keyof IAccessRepository]: Mocked<IAccessRepository[K]>;
};

export const newAccessRepositoryMock = (): IAccessRepositoryMock => {
  return {
    clusterGroup: {
      checkOwnerAccess: vitest.fn().mockResolvedValue(new Set()),
      checkInviteAccess: vitest.fn().mockResolvedValue(new Set()),
    },

    clusterGroupRequest: {
      checkOwnerAccess: vitest.fn().mockResolvedValue(new Set()),
      checkGroupAccess: vitest.fn().mockResolvedValue(new Set()),
    },

    asset: {
      checkOwnerAccess: vitest.fn().mockResolvedValue(new Set()),
      checkAlbumAccess: vitest.fn().mockResolvedValue(new Set()),
      checkPartnerAccess: vitest.fn().mockResolvedValue(new Set()),
    },

    assetFile: {
      checkOwnerAccess: vitest.fn().mockResolvedValue(new Set()),
    },

    album: {
      checkOwnerAccess: vitest.fn().mockResolvedValue(new Set()),
      checkSharedAlbumAccess: vitest.fn().mockResolvedValue(new Set()),
    },

    authDevice: {
      checkOwnerAccess: vitest.fn().mockResolvedValue(new Set()),
    },

    duplicate: {
      checkOwnerAccess: vitest.fn().mockResolvedValue(new Set()),
    },

    memory: {
      checkOwnerAccess: vitest.fn().mockResolvedValue(new Set()),
    },

    notification: {
      checkOwnerAccess: vitest.fn().mockResolvedValue(new Set()),
    },

    person: {
      checkFaceOwnerAccess: vitest.fn().mockResolvedValue(new Set()),
      checkAccess: vitest.fn().mockResolvedValue(new Set()),
    },

    partner: {
      checkUpdateAccess: vitest.fn().mockResolvedValue(new Set()),
    },

    session: {
      checkOwnerAccess: vitest.fn().mockResolvedValue(new Set()),
    },

    stack: {
      checkOwnerAccess: vitest.fn().mockResolvedValue(new Set()),
    },

    timeline: {
      checkPartnerAccess: vitest.fn().mockResolvedValue(new Set()),
    },

    tag: {
      checkOwnerAccess: vitest.fn().mockResolvedValue(new Set()),
    },
  };
};
