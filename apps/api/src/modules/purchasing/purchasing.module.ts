import { Module } from '@nestjs/common';
import { FulfillmentModule } from '../fulfillment/fulfillment.module.js';
import { CyclesService } from './cycles.service.js';
import { ExchangesService } from './exchanges.service.js';
import { ExpensesService } from './expenses.service.js';
import { LeftoversService } from './leftovers.service.js';
import {
  CurrencyRatesController,
  CyclesController,
  ExchangesController,
  ExpensesController,
  LeftoversController,
  PurchasesController,
} from './purchasing.controllers.js';
import { PurchasesService } from './purchases.service.js';

@Module({
  imports: [FulfillmentModule],
  controllers: [
    CyclesController,
    PurchasesController,
    LeftoversController,
    ExpensesController,
    ExchangesController,
    CurrencyRatesController,
  ],
  providers: [CyclesService, PurchasesService, LeftoversService, ExpensesService, ExchangesService],
})
export class PurchasingModule {}
