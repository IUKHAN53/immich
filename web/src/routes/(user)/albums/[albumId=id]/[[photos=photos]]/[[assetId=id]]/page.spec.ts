import { getAlbumInfoQuery } from '#lib/queries/album.query.ts';
import { queryClient } from '#lib/queries/client.ts';
import { Route } from '#lib/route.ts';
import { factory } from '#test/unit/factories.ts';
import { test } from '#test/unit/fixtures.ts';
import { expect } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import Page from './+page.svelte';
import { load } from './+page.ts';

test('shows the album date range', async ({ data, router, render }) => {
  const assets = [
    factory.asset({ fileCreatedAt: '2026-06-20T12:00:00.000Z' }),
    factory.asset({ fileCreatedAt: '2026-06-10T12:00:00.000Z' }),
  ];
  data.addAssets(assets);
  const album = factory.album();
  data.addAlbums(album).addToAlbum(album.id, assets);
  await router.goto(Route.viewAlbum(album), { albumId: album.id });

  await render(Page, load);

  await expect.element(page.getByText('Jun 10 – 20, 2026', { exact: true })).toBeVisible();
});

test('owner saves a new description when leaving the field', async ({ data, router, render, settle, api, app }) => {
  const album = factory.album({ albumUsers: factory.albumUsers({ owner: data.user }) });
  data.addAlbums(album);
  await router.goto(Route.viewAlbum(album), { albumId: album.id });
  await render(Page, load);

  await app.album.descriptionInput.fill('A week in the mountains');
  await userEvent.keyboard('{Control>}{Enter}{/Control}');
  await settle();

  expect(api.updateAlbumInfo).toHaveBeenCalledWith({
    params: { id: album.id },
    body: { description: 'A week in the mountains' },
  });
});

test('keeps a typed description when the album is renamed', async ({ data, router, render, settle, api, app }) => {
  const album = factory.album({ albumUsers: factory.albumUsers({ owner: data.user }) });
  data.addAlbums(album);
  await router.goto(Route.viewAlbum(album), { albumId: album.id });
  await render(Page, load);
  await settle();
  await app.album.descriptionInput.fill('Typed description');

  data.updateAlbum(album.id, { albumName: 'Renamed elsewhere' });
  await queryClient.invalidateQueries({ queryKey: getAlbumInfoQuery(album.id).queryKey });
  await settle();

  await expect.element(app.album.descriptionInput).toHaveValue('Typed description');
  await userEvent.keyboard('{Control>}{Enter}{/Control}');
  await settle();
  expect(api.updateAlbumInfo).toHaveBeenCalledWith({
    params: { id: album.id },
    body: { description: 'Typed description' },
  });
});

test('keeps a typed title when a photo is added elsewhere', async ({ data, router, render, settle, api, app }) => {
  const album = factory.album({ albumName: 'Car', albumUsers: factory.albumUsers({ owner: data.user }) });
  const asset = factory.asset();
  data.addAssets(asset);
  data.addAlbums(album);
  await router.goto(Route.viewAlbum(album), { albumId: album.id });
  await render(Page, load);
  await settle();
  await app.album.titleInput.fill('Car typed');

  data.addToAlbum(album.id, asset);
  await queryClient.invalidateQueries({ queryKey: getAlbumInfoQuery(album.id).queryKey });
  await settle();

  await expect.element(app.album.titleInput).toHaveValue('Car typed');
  await userEvent.keyboard('{Enter}');
  await settle();
  expect(api.updateAlbumInfo).toHaveBeenCalledWith({ params: { id: album.id }, body: { albumName: 'Car typed' } });
});

test('shows a title renamed elsewhere when not editing it', async ({ data, router, render, settle, app }) => {
  const album = factory.album({ albumName: 'Car', albumUsers: factory.albumUsers({ owner: data.user }) });
  data.addAlbums(album);
  await router.goto(Route.viewAlbum(album), { albumId: album.id });
  await render(Page, load);
  await settle();

  data.updateAlbum(album.id, { albumName: 'Car remote' });
  await queryClient.invalidateQueries({ queryKey: getAlbumInfoQuery(album.id).queryKey });
  await settle();

  await expect.element(app.album.titleInput).toHaveValue('Car remote');
});

test('editor can edit the description', async ({ data, router, render, settle, app }) => {
  const album = factory.album({ albumUsers: factory.albumUsers({ owner: factory.user(), editors: [data.user] }) });
  data.addAlbums(album);
  await router.goto(Route.viewAlbum(album), { albumId: album.id });

  await render(Page, load);
  await settle();

  await expect.element(app.album.descriptionInput).toBeVisible();
});

test('viewer cannot edit the description', async ({ data, router, render, settle, api, app }) => {
  const album = factory.album({ albumUsers: factory.albumUsers({ owner: factory.user(), viewers: [data.user] }) });
  data.addAlbums(album);
  await router.goto(Route.viewAlbum(album), { albumId: album.id });

  await render(Page, load);
  await settle();

  await expect.element(app.album.descriptionInput).not.toBeInTheDocument();
  expect(api.updateAlbumInfo).not.toHaveBeenCalled();
});

test('deletes an album', async ({ data, router, render, settle, api, app }) => {
  const album = factory.album({ albumUsers: factory.albumUsers({ owner: data.user }) });
  data.addAlbums(album);
  await router.goto(Route.viewAlbum(album), { albumId: album.id });
  await render(Page, load);
  await settle();

  await app.album.optionsMenuButton.click();
  await app.album.deleteMenuItem.click();
  await app.cancelButton.click();
  await settle();

  expect(api.deleteAlbum).not.toHaveBeenCalled();

  await app.album.optionsMenuButton.click();
  await app.album.deleteMenuItem.click();
  await app.confirmButton.click();
  await settle();

  expect(api.deleteAlbum).toHaveBeenCalledWith({ params: { id: album.id } });
});

test('leaves an album', async ({ data, router, render, settle, api, app }) => {
  const album = factory.album({ albumUsers: factory.albumUsers({ owner: factory.user(), viewers: [data.user] }) });
  data.addAlbums(album);
  await router.goto(Route.viewAlbum(album), { albumId: album.id });
  await render(Page, load);
  await settle();

  await app.album.optionsMenuButton.click();
  await app.album.leaveMenuItem.click();
  await app.cancelButton.click();
  await settle();

  expect(api.removeUserFromAlbum).not.toHaveBeenCalled();

  await app.album.optionsMenuButton.click();
  await app.album.leaveMenuItem.click();
  await app.dialogButton('leave').click();
  await settle();

  expect(api.removeUserFromAlbum).toHaveBeenCalledWith({ params: { id: album.id, userId: data.user.id } });
});
