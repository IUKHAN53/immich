import z from 'zod';
import { CONFIG_SECRET_KEYS } from 'src/constants.js';
import {
  AdminConfigDto,
  PublicConfigDto,
  UserConfigDto,
  configFields,
  defaults,
  mapPublicConfig,
  mapUserConfig,
} from 'src/dtos/config.dto.js';
import { getKeysDeep } from 'src/utils/misc.js';

const PUBLIC_PROPERTIES = [
  'ffmpeg.realtime.enabled',
  'map.darkStyle',
  'map.enabled',
  'map.lightStyle',
  'oauth.autoLaunch',
  'oauth.buttonText',
  'oauth.enabled',
  'passkey.enabled',
  'passwordLogin.enabled',
  'server.loginPageMessage',
];

describe('configFields', () => {
  it('should list every property with a default', () => {
    expect(configFields.map(({ key }) => key).sort()).toEqual(getKeysDeep(defaults).sort());
  });

  it('should list every secret property as a secret', () => {
    const secrets = configFields.map(({ key }) => key).filter((key) => /(secret|password)$/i.test(key));

    expect(secrets.filter((key) => !CONFIG_SECRET_KEYS.has(key))).toEqual([]);
  });
});

describe('config visibility', () => {
  it('should expose every property to admins', () => {
    const paths = getKeysDeep(defaults);

    expect(paths).toEqual(expect.arrayContaining(PUBLIC_PROPERTIES));
    expect(paths.length).toBeGreaterThan(100);
  });

  it('should expose the public properties to everyone', () => {
    expect(getKeysDeep(mapPublicConfig(defaults)).sort()).toEqual(PUBLIC_PROPERTIES);
  });

  it('should expose everything public to logged in users as well', () => {
    expect(getKeysDeep(mapUserConfig(defaults))).toEqual(expect.arrayContaining(PUBLIC_PROPERTIES));
  });

  it('should accept the defaults with the admin schema', () => {
    expect(AdminConfigDto.schema.safeParse(defaults)).toEqual(expect.objectContaining({ success: true }));
  });

  it('should map the defaults onto the user and public schemas', () => {
    expect(UserConfigDto.schema.safeParse(mapUserConfig(defaults))).toEqual(expect.objectContaining({ success: true }));
    expect(PublicConfigDto.schema.safeParse(mapPublicConfig(defaults))).toEqual(
      expect.objectContaining({ success: true }),
    );
  });

  it('should not leak admin properties into the public config', () => {
    const config = mapPublicConfig(defaults) as Record<string, any>;

    expect(config.oauth).toEqual({
      autoLaunch: defaults.oauth.autoLaunch,
      buttonText: defaults.oauth.buttonText,
      enabled: defaults.oauth.enabled,
    });
    expect(config.job).toBeUndefined();
    expect(config.image).toBeUndefined();
  });

  it('should keep the visibility metadata out of the schemas', () => {
    for (const schema of [AdminConfigDto.schema, UserConfigDto.schema, PublicConfigDto.schema]) {
      const json = JSON.stringify(z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }));
      expect(json).not.toContain('visibility');
    }
  });
});
