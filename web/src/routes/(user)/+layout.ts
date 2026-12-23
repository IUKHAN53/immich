import { authenticate } from '#lib/utils/auth.ts';
import { getAssetInfoFromParam } from '#lib/utils/navigation.ts';
import type { LayoutLoad } from './$types';

export const load = (async ({ url, params }) => {
  await authenticate(url);
  const asset = await getAssetInfoFromParam(params);

  return {
    asset,
  };
}) satisfies LayoutLoad;
