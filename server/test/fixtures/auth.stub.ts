import { AuthSession } from 'src/database.js';
import { AuthDto } from 'src/dtos/auth.dto.js';

const authUser = {
  admin: {
    id: 'admin_id',
    name: 'admin',
    email: 'admin@test.com',
    isAdmin: true,
    quotaSizeInBytes: null,
    quotaUsageInBytes: 0,
  },
  user1: {
    id: 'user-id',
    name: 'User 1',
    email: 'immich@test.com',
    isAdmin: false,
    quotaSizeInBytes: null,
    quotaUsageInBytes: 0,
  },
};

export const authStub = {
  admin: Object.freeze<AuthDto>({ user: authUser.admin }),
  user1: Object.freeze<AuthDto>({
    user: authUser.user1,
    session: {
      id: 'token-id',
    } as AuthSession,
  }),
  adminWithElevatedPermission: Object.freeze<AuthDto>({
    user: authUser.admin,
    session: {
      id: 'token-id-elevated',
      hasElevatedPermission: true,
    } as AuthSession,
  }),
};
