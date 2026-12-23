import { GrantAdminCommand, PromptEmailQuestion, RevokeAdminCommand } from 'src/commands/grant-admin.js';
import { ListUsersCommand } from 'src/commands/list-users.command.js';
import { DisableMaintenanceModeCommand, EnableMaintenanceModeCommand } from 'src/commands/maintenance-mode.js';
import {
  ChangeMediaLocationCommand,
  PromptConfirmMoveQuestions,
  PromptMediaLocationQuestions,
} from 'src/commands/media-location.command.js';
import { PromptPasswordResetQuestions, ResetAdminPasswordCommand } from 'src/commands/reset-admin-password.command.js';
import { SchemaCheck } from 'src/commands/schema-check.js';
import { DisableSetupCommand, EnableSetupCommand } from 'src/commands/setup.js';
import { VersionCommand } from 'src/commands/version.command.js';

export const commandsAndQuestions = [
  ResetAdminPasswordCommand,
  PromptPasswordResetQuestions,
  PromptEmailQuestion,
  EnableMaintenanceModeCommand,
  DisableMaintenanceModeCommand,
  ListUsersCommand,
  VersionCommand,
  GrantAdminCommand,
  RevokeAdminCommand,
  ChangeMediaLocationCommand,
  PromptMediaLocationQuestions,
  PromptConfirmMoveQuestions,
  SchemaCheck,
  EnableSetupCommand,
  DisableSetupCommand,
];
