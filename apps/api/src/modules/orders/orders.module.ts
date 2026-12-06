import { Module } from '@nestjs/common';
import { FulfillmentModule } from '../fulfillment/fulfillment.module.js';
import { DeliveriesService } from './deliveries.service.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';
import { PaymentsService } from './payments.service.js';
import { ReceiptsController } from './receipts.controller.js';
import { ProviderRefunds } from './provider-refunds.js';
import { OrdersReader } from './reader.js';

@Module({
  imports: [FulfillmentModule],
  controllers: [OrdersController, ReceiptsController],
  providers: [OrdersService, PaymentsService, DeliveriesService, OrdersReader, ProviderRefunds],
  exports: [OrdersService],
})
export class OrdersModule {}
