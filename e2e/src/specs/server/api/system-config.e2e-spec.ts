import { LoginResponseDto, ValidationIssueCode, getConfig } from '@immich/sdk';
import { errorDto } from 'src/responses.js';
import { app, asBearerAuth, utils } from 'src/utils.js';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';

const getSystemConfig = (accessToken: string) => getConfig({ headers: asBearerAuth(accessToken) });

describe('/system-config', () => {
  let admin: LoginResponseDto;

  beforeAll(async () => {
    await utils.resetDatabase();
    admin = await utils.adminSetup();
  });

  describe('PUT /system-config', () => {
    it('should always return the new config', async () => {
      const config = await getSystemConfig(admin.accessToken);

      const response1 = await request(app)
        .put('/system-config')
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send({ ...config, trash: { ...config.trash, enabled: false } });

      expect(response1.status).toBe(200);
      expect(response1.body).toEqual({ ...config, trash: { ...config.trash, enabled: false } });

      const response2 = await request(app)
        .put('/system-config')
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send({ ...config, trash: { ...config.trash, enabled: true } });

      expect(response2.status).toBe(200);
      expect(response2.body).toEqual({ ...config, trash: { ...config.trash, enabled: true } });
    });

    it('should reject an invalid config entry', async () => {
      const { status, body } = await request(app)
        .put('/system-config')
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send({
          ...(await getSystemConfig(admin.accessToken)),
          storageTemplate: { enabled: true, hashVerificationEnabled: true, template: '{{foo}}' },
        });

      expect(status).toBe(400);
      expect(body).toEqual(errorDto.badRequest(expect.stringContaining('Invalid storage template')));
    });

    it('should report validation issues without echoing the input', async () => {
      const config = await getSystemConfig(admin.accessToken);
      const secret = 'e2e-secret-value';

      const { status, body } = await request(app)
        .put('/system-config')
        .set('Authorization', `Bearer ${admin.accessToken}`)
        .send({
          ...config,
          trash: { ...config.trash, days: -1 },
          server: { ...config.server, externalDomain: secret },
        });

      expect(status).toBe(400);
      expect(body).toEqual(
        errorDto.validationError([
          { code: ValidationIssueCode.TooSmall, path: ['trash', 'days'], minimum: 0, inclusive: true },
          { code: ValidationIssueCode.Custom, path: ['server', 'externalDomain'] },
        ]),
      );
      expect(JSON.stringify(body)).not.toContain(secret);
    });
  });
});
