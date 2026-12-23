import { SystemConfig } from 'src/dtos/config.dto.js';
import type { DeepPartial } from 'src/types.js';

export const systemConfigStub = {
  backupEnabled: {
    backup: {
      database: {
        enabled: true,
        cronExpression: '0 0 * * *',
        keepLastAmount: 1,
      },
    },
  },
  machineLearningDisabled: {
    machineLearning: {
      enabled: false,
    },
  },
  machineLearningEnabled: {
    machineLearning: {
      enabled: true,
      clip: {
        modelName: 'ViT-B-16__openai',
        enabled: true,
      },
    },
  },
  publicUsersDisabled: {
    server: {
      publicUsers: false,
    },
  },
} satisfies Record<string, DeepPartial<SystemConfig>>;
