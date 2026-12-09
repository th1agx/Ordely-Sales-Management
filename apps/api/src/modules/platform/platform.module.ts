import { Global, Module } from '@nestjs/common';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';
import { AuditLog } from './audit-log.service.js';
import { ConsoleService } from './console.service.js';
import { HealthController } from './health.controller.js';
import { PlansAdminService } from './plans-admin.service.js';
import { TrialNoticeController } from './trial-notice.controller.js';
import { TrialNoticeService } from './trial-notice.service.js';

@Global()
@Module({
  controllers: [HealthController, AdminController, TrialNoticeController],
  providers: [AuditLog, AdminService, ConsoleService, PlansAdminService, TrialNoticeService],
  exports: [AuditLog],
})
export class PlatformModule {}
