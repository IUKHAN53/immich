import { DatabaseConnectionParams } from '@immich/sql-tools';
import { RegisterQueueOptions } from '@nestjs/bullmq';
import { Inject, Injectable, Optional } from '@nestjs/common';
import { QueueOptions } from 'bullmq';
import { Request, Response } from 'express';
import { HelmetOptions } from 'helmet';
import { RedisOptions } from 'ioredis';
import { CLS_ID, ClsModuleOptions } from 'nestjs-cls';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONFIG_ENV_PREFIX, CONFIG_FILE_ENV, DEPRECATED_CONFIG_VARIABLES, IWorker, citiesFile } from 'src/constants.js';
import { EnvSchema } from 'src/dtos/env.dto.js';
import {
  DatabaseExtension,
  ImmichEnvironment,
  ImmichHeader,
  ImmichWorker,
  LogFormat,
  LogLevel,
  QueueName,
} from 'src/enum.js';
import type { VectorExtension } from 'src/types.js';
import { applyCspHashes } from 'src/utils/helmet.js';

export interface EnvData {
  host?: string;
  port: number;
  environment: ImmichEnvironment;
  configFile?: string;
  configOverrides: Record<string, string>;
  deprecatedConfigVariables: { name: string; replacement: string }[];
  logLevel?: LogLevel;
  logFormat?: LogFormat;

  buildMetadata: {
    build?: string;
    buildUrl?: string;
    buildImage?: string;
    buildImageUrl?: string;
    repository?: string;
    repositoryUrl?: string;
    sourceRef?: string;
    sourceCommit?: string;
    sourceUrl?: string;
    thirdPartySourceUrl?: string;
    thirdPartyBugFeatureUrl?: string;
    thirdPartyDocumentationUrl?: string;
    thirdPartySupportUrl?: string;
  };

  bull: {
    config: QueueOptions;
    queues: RegisterQueueOptions[];
  };

  cls: {
    config: ClsModuleOptions;
  };

  helmet: {
    config?: HelmetOptions;
  };

  database: {
    config: DatabaseConnectionParams;
    skipMigrations: boolean;
    vectorExtension?: VectorExtension;
  };

  network: {
    trustedProxies: string[];
  };

  resourcePaths: {
    lockFile: string;
    geodata: {
      dateFile: string;
      admin1: string;
      admin2: string;
      cities500: string;
      countryInfo: string;
      naturalEarthCountriesPath: string;
    };
    web: {
      root: string;
      indexHtml: string;
    };
  };

  redis: RedisOptions;

  setup: {
    allow: boolean;
  };

  storage: {
    ignoreMountCheckErrors: boolean;
    mediaLocation?: string;
  };

  workers: ImmichWorker[];

  noColor: boolean;
  nodeVersion?: string;
}

const WORKER_TYPES = new Set(Object.values(ImmichWorker));

const asSet = <T>(value: string | undefined, defaults: T[]) => {
  const values = (value || '').replaceAll(/\s/g, '').split(',').filter(Boolean);
  return new Set(values.length === 0 ? defaults : (values as T[]));
};

const resolveHelmetFile = (helmetFile: 'true' | 'false' | string | undefined, webRoot: string) => {
  if (helmetFile === 'false') {
    return;
  }

  helmetFile = !helmetFile || helmetFile === 'true' ? join(import.meta.dirname, '..', '..', 'helmet.json') : helmetFile;

  let config: HelmetOptions;
  try {
    config = JSON.parse(readFileSync(helmetFile).toString()) as HelmetOptions;
  } catch (error) {
    throw new Error(`Failed to read helmet file: ${helmetFile}`, { cause: error });
  }

  const contentSecurityPolicy = config.contentSecurityPolicy;
  if (!contentSecurityPolicy || typeof contentSecurityPolicy === 'boolean' || !contentSecurityPolicy.directives) {
    return config;
  }

  // merge with csp build-time metadata
  const manifestFile = join(webRoot, '.csp.json');

  if (!existsSync(join(webRoot, 'index.html')) || !existsSync(manifestFile)) {
    return config;
  }

  let manifest: Record<string, string[]>;
  try {
    manifest = JSON.parse(readFileSync(manifestFile).toString()) as Record<string, string[]>;
  } catch (error) {
    throw new Error(`Failed to read CSP manifest: ${manifestFile}`, { cause: error });
  }

  const directives = applyCspHashes(contentSecurityPolicy.directives, manifest);

  return { ...config, contentSecurityPolicy: { ...contentSecurityPolicy, directives } };
};

const getEnv = (): EnvData => {
  const { configOverrides, deprecatedConfigVariables } = getConfigOverrides();
  const parseResult = EnvSchema.safeParse({
    ...process.env,
    IMMICH_CONFIG_LOGGING_LEVEL: configOverrides.IMMICH_CONFIG_LOGGING_LEVEL,
  });
  if (!parseResult.success) {
    const messages = ['Invalid environment variables: '];
    for (const issue of parseResult.error.issues) {
      const path = issue.path.join('.');
      messages.push(`  - [${path}] ${issue.message}`);
    }
    throw new Error(messages.join('\n'));
  }
  const dto = parseResult.data;

  const includedWorkers = asSet(dto.IMMICH_WORKERS_INCLUDE, [ImmichWorker.Api, ImmichWorker.Microservices]);
  const excludedWorkers = asSet(dto.IMMICH_WORKERS_EXCLUDE, []);
  const workers = [...includedWorkers.difference(excludedWorkers)];
  for (const worker of workers) {
    if (!WORKER_TYPES.has(worker)) {
      throw new Error(`Invalid worker(s) found: ${workers.join(',')}`);
    }
  }

  const environment = dto.IMMICH_ENV || ImmichEnvironment.Production;
  const buildFolder = dto.IMMICH_BUILD_DATA || '/build';
  const folders = {
    geodata: join(buildFolder, 'geodata'),
    web: join(buildFolder, 'www'),
  };

  let redisConfig = {
    host: dto.REDIS_HOSTNAME || 'redis',
    port: dto.REDIS_PORT || 6379,
    db: dto.REDIS_DBINDEX || 0,
    username: dto.REDIS_USERNAME || undefined,
    password: dto.REDIS_PASSWORD || undefined,
    path: dto.REDIS_SOCKET || undefined,
  };

  const redisUrl = dto.REDIS_URL;
  if (redisUrl && redisUrl.startsWith('ioredis://')) {
    try {
      redisConfig = JSON.parse(Buffer.from(redisUrl.slice(10), 'base64').toString());
    } catch (error) {
      throw new Error('Failed to decode redis options', { cause: error });
    }
  }

  const databaseConnection: DatabaseConnectionParams = dto.DB_URL
    ? { connectionType: 'url', url: dto.DB_URL }
    : {
        connectionType: 'parts',
        host: dto.DB_HOSTNAME || 'database',
        port: dto.DB_PORT || 5432,
        username: dto.DB_USERNAME || 'postgres',
        password: dto.DB_PASSWORD || 'postgres',
        database: dto.DB_DATABASE_NAME || 'immich',
        ssl: dto.DB_SSL_MODE || undefined,
      };

  let vectorExtension: VectorExtension | undefined;
  if (dto.DB_VECTOR_EXTENSION) {
    switch (dto.DB_VECTOR_EXTENSION) {
      case 'pgvector': {
        vectorExtension = DatabaseExtension.Vector;
        break;
      }
      case 'vectorchord': {
        vectorExtension = DatabaseExtension.VectorChord;
        break;
      }
    }
  }

  return {
    host: dto.IMMICH_HOST,
    port: dto.IMMICH_PORT || 2283,
    environment,
    configFile: dto.IMMICH_CONFIG_FILE,
    configOverrides,
    deprecatedConfigVariables,
    logLevel: dto.IMMICH_CONFIG_LOGGING_LEVEL,
    logFormat: dto.IMMICH_LOG_FORMAT || LogFormat.Console,

    buildMetadata: {
      build: dto.IMMICH_BUILD,
      buildUrl: dto.IMMICH_BUILD_URL,
      buildImage: dto.IMMICH_BUILD_IMAGE,
      buildImageUrl: dto.IMMICH_BUILD_IMAGE_URL,
      repository: dto.IMMICH_REPOSITORY,
      repositoryUrl: dto.IMMICH_REPOSITORY_URL,
      sourceRef: dto.IMMICH_SOURCE_REF,
      sourceCommit: dto.IMMICH_SOURCE_COMMIT,
      sourceUrl: dto.IMMICH_SOURCE_URL,
      thirdPartySourceUrl: dto.IMMICH_THIRD_PARTY_SOURCE_URL,
      thirdPartyBugFeatureUrl: dto.IMMICH_THIRD_PARTY_BUG_FEATURE_URL,
      thirdPartyDocumentationUrl: dto.IMMICH_THIRD_PARTY_DOCUMENTATION_URL,
      thirdPartySupportUrl: dto.IMMICH_THIRD_PARTY_SUPPORT_URL,
    },

    bull: {
      config: {
        prefix: 'immich_bull',
        connection: { ...redisConfig },
        defaultJobOptions: {
          attempts: 1,
          removeOnComplete: true,
          removeOnFail: false,
        },
      },
      queues: Object.values(QueueName).map((name) => ({ name })),
    },

    cls: {
      config: {
        middleware: {
          mount: true,
          generateId: true,
          setup: (cls, req: Request, res: Response) => {
            const cid = req.header(ImmichHeader.CorrelationId) || cls.get(CLS_ID);
            cls.set(CLS_ID, cid);
            res.header(ImmichHeader.CorrelationId, cid);
          },
        },
      },
    },

    database: {
      config: databaseConnection,
      skipMigrations: dto.DB_SKIP_MIGRATIONS ?? false,
      vectorExtension,
    },

    helmet: {
      config: resolveHelmetFile(dto.IMMICH_HELMET_FILE, folders.web),
    },

    network: {
      trustedProxies: dto.IMMICH_TRUSTED_PROXIES ?? ['linklocal', 'uniquelocal'],
    },

    redis: redisConfig,

    resourcePaths: {
      lockFile: join(buildFolder, 'build-lock.json'),
      geodata: {
        dateFile: join(folders.geodata, 'geodata-date.txt'),
        admin1: join(folders.geodata, 'admin1CodesASCII.txt'),
        admin2: join(folders.geodata, 'admin2Codes.txt'),
        cities500: join(folders.geodata, citiesFile),
        countryInfo: join(folders.geodata, 'countryInfo.txt'),
        naturalEarthCountriesPath: join(folders.geodata, 'ne_10m_admin_0_countries.geojson'),
      },
      web: {
        root: folders.web,
        indexHtml: join(folders.web, 'index.html'),
      },
    },

    setup: {
      allow: dto.IMMICH_ALLOW_SETUP ?? true,
    },

    storage: {
      ignoreMountCheckErrors: !!dto.IMMICH_IGNORE_MOUNT_CHECK_ERRORS,
      mediaLocation: dto.IMMICH_MEDIA_LOCATION,
    },

    workers,

    noColor: !!dto.NO_COLOR,
  };
};

const getConfigOverrides = () => {
  const configOverrides: Record<string, string> = {};
  const deprecatedConfigVariables = Object.entries(DEPRECATED_CONFIG_VARIABLES)
    .filter(([name]) => process.env[name])
    .map(([name, replacement]) => ({ name, replacement }));

  for (const { name, replacement } of deprecatedConfigVariables) {
    configOverrides[replacement] = process.env[name]!;
  }

  if (process.env.IMMICH_LOG_LEVEL) {
    configOverrides.IMMICH_CONFIG_LOGGING_ENABLED = 'true';
  }

  for (const [name, value] of Object.entries(process.env)) {
    if (name.startsWith(CONFIG_ENV_PREFIX) && name !== CONFIG_FILE_ENV && value) {
      configOverrides[name] = value;
    }
  }

  return { configOverrides, deprecatedConfigVariables };
};

let cached: EnvData | undefined;

@Injectable()
export class ConfigRepository {
  constructor(@Inject(IWorker) @Optional() private worker?: ImmichWorker) {}

  getEnv() {
    if (!cached) {
      cached = getEnv();
    }

    return cached;
  }

  isDev() {
    return this.getEnv().environment === ImmichEnvironment.Development;
  }

  getWorker() {
    return this.worker;
  }
}

export const clearEnvCache = () => (cached = undefined);
