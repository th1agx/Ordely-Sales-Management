import { Global, Module } from '@nestjs/common';
import { PlanCatalogReader } from '../identity/plan-catalog.js';
import { SubscriptionController } from './plans.controller.js';
import { PlansService } from './plans.service.js';

@Global()
@Module({
  controllers: [SubscriptionController],
  providers: [PlansService, PlanCatalogReader],
  exports: [PlansService],
})
export class PlansModule {}
