import { QueueName } from 'src/enum.js';

type IdParams = { id: string };

export const Resource = {
  adminConfig: () => '/admin/config',

  databaseBackups: () => '/admin/database-backups',

  integrityReport: () => '/admin/integrity/report',
  integrityReportSummary: () => '/admin/integrity/summary',

  adminUsers: () => '/admin/users',
  adminUser: ({ id }: IdParams) => `/admin/users/${id}`,
  adminUserPreferences: ({ id }: IdParams) => `/admin/users/${id}/preferences`,

  albums: () => '/albums',
  albumStatistics: () => '/albums/statistics',
  album: ({ id }: IdParams) => `/albums/${id}`,

  apiKeys: () => '/api-keys',
  apiKey: ({ id }: IdParams) => `/api-keys/${id}`,

  assetFile: ({ id }: IdParams) => `/asset-files/${id}`,

  assets: () => '/assets',
  assetStatistics: () => '/assets/statistics',
  asset: ({ id }: IdParams) => `/assets/${id}`,

  authStatus: () => '/auth/status',

  clusterGroupRequests: () => '/cluster-groups/requests',
  clusterGroup: ({ id }: IdParams) => `/cluster-groups/${id}`,
  clusterGroupRequestsForGroup: ({ id }: IdParams) => `/cluster-groups/${id}/requests`,

  duplicates: () => '/duplicates',

  faces: () => '/faces',

  jobs: () => '/jobs',

  mapMarkers: () => '/map/markers',

  memories: () => '/memories',
  memory: ({ id }: IdParams) => `/memories/${id}`,

  notifications: () => '/notifications',
  notification: ({ id }: IdParams) => `/notifications/${id}`,

  partners: () => '/partners',

  people: () => '/people',
  person: ({ id }: IdParams) => `/people/${id}`,

  queue: ({ name }: { name: QueueName }) => `/queues/${name}`,

  search: () => '/search',
  searchPerson: () => '/search/person',

  serverAbout: () => '/server/about',

  sessions: () => '/sessions',

  stacks: () => '/stacks',
  stack: ({ id }: IdParams) => `/stacks/${id}`,

  adminOnboarding: () => '/system-metadata/admin-onboarding',

  tags: () => '/tags',
  tag: ({ id }: IdParams) => `/tags/${id}`,

  myUser: () => '/users/me',
  myPreferences: () => '/users/me/preferences',
  myOnboarding: () => '/users/me/onboarding',
  user: ({ id }: IdParams) => `/users/${id}`,

  view: () => '/view',
};
