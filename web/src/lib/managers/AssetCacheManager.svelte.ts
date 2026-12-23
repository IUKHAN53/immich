import { eventManager } from '#lib/managers/event-manager.svelte.ts';
import { getAssetInfoQuery, type AssetInfoParams } from '#lib/queries/asset.query.ts';
import { queryClient } from '#lib/queries/client.ts';

const defaultSerializer = <K>(params: K) => JSON.stringify(params);

class AsyncCache<K, V> {
  #cache = new Map<string, V>();

  constructor(private fetcher: (params: K) => Promise<V>) {}

  async getOrFetch(params: K, updateCache: boolean): Promise<V> {
    const cacheKey = defaultSerializer(params);

    const cached = this.#cache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const value = await this.fetcher(params);
    if (value && updateCache) {
      this.#cache.set(cacheKey, value);
    }

    return value;
  }

  clearKey(params: K) {
    const cacheKey = defaultSerializer(params);
    this.#cache.delete(cacheKey);
  }

  clear() {
    this.#cache.clear();
  }
}

class AssetCacheManager {
  #assetCache = new AsyncCache((params: AssetInfoParams) => queryClient.query(getAssetInfoQuery(params)));

  constructor() {
    eventManager.on({
      AssetEditsApplied: (assetId) => {
        this.invalidateAsset(assetId);
      },
      AssetUpdate: (asset) => {
        this.invalidateAsset(asset.id);
      },
    });
  }

  async getAsset({ id }: { id: string }, updateCache = true) {
    return this.#assetCache.getOrFetch({ id }, updateCache);
  }

  invalidateAsset(id: string) {
    this.#assetCache.clearKey({ id });
  }

  clearAssetCache() {
    this.#assetCache.clear();
  }

  invalidate() {
    this.clearAssetCache();
  }
}

export const assetCacheManager = new AssetCacheManager();
