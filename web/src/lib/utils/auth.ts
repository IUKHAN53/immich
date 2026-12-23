import { authManager } from '#lib/managers/auth-manager.svelte.ts';
import { Route } from '#lib/route.ts';
import { redirect } from '@sveltejs/kit';

interface AuthOptions {
  admin?: true;
}

export const authenticate = async (url: URL, options?: AuthOptions) => {
  const { admin: adminRoute } = options || {};
  await authManager.load();

  if (!authManager.authenticated) {
    redirect(307, Route.login({ continue: url.pathname + url.search }));
  }

  if (adminRoute && !authManager.user.isAdmin) {
    redirect(307, Route.photos());
  }
};
