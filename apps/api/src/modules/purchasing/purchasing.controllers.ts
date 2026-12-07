import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  type CurrencyRateData,
  type CycleData,
  type ExchangeInput,
  type ExpenseData,
  type ExpenseQuery,
  type CycleOrdersInput,
  type CycleProductUpdate,
  type MoveAllocationInput,
  type PurchaseBatchInput,
  type PurchaseInput,
  type PurchaseUpdate,
  type WriteOffInput,
  currencyRateInputSchema,
  cycleInputSchema,
  exchangeInputSchema,
  expenseInputSchema,
  expenseQuerySchema,
  cycleOrdersSchema,
  cycleProductUpdateSchema,
  moveAllocationSchema,
  purchaseBatchSchema,
  purchaseInputSchema,
  purchaseUpdateSchema,
  writeOffSchema,
} from '@ordely/contracts';
import { requireKey } from '../../infrastructure/idempotency.js';
import { resourceId } from '../../infrastructure/resource-id.js';
import { ZodPipe } from '../../infrastructure/zod.pipe.js';
import { Requires } from '../identity/access.js';
import { CyclesService } from './cycles.service.js';
import { ExchangesService } from './exchanges.service.js';
import { ExpensesService } from './expenses.service.js';
import { LeftoversService } from './leftovers.service.js';
import { PurchasesService } from './purchases.service.js';

@Controller('purchase-cycles')
@Requires('purchasing')
export class CyclesController {
  constructor(
    private readonly cycles: CyclesService,
    private readonly purchases: PurchasesService,
  ) {}

  @Get()
  list() {
    return this.cycles.list();
  }

  // Antes de ':cycleId', para o caminho fixo não ser lido como identificador.
  @Get('proposal')
  proposal() {
    return this.cycles.proposal();
  }

  @Get(':cycleId')
  get(@Param('cycleId', resourceId) id: string) {
    return this.cycles.get(id);
  }

  @Post()
  create(@Body(new ZodPipe(cycleInputSchema)) input: CycleData) {
    return this.cycles.create(input);
  }

  @Post(':cycleId/orders')
  addOrders(
    @Param('cycleId', resourceId) id: string,
    @Body(new ZodPipe(cycleOrdersSchema)) input: CycleOrdersInput,
  ) {
    return this.cycles.addOrders(id, input.orderIds);
  }

  @Delete(':cycleId/orders/:orderId')
  removeOrder(
    @Param('cycleId', resourceId) id: string,
    @Param('orderId', resourceId) orderId: string,
  ) {
    return this.cycles.removeOrder(id, orderId);
  }

  @Patch(':cycleId/products/:productId')
  updateProduct(
    @Param('cycleId', resourceId) id: string,
    @Param('productId', resourceId) productId: string,
    @Body(new ZodPipe(cycleProductUpdateSchema)) input: CycleProductUpdate,
  ) {
    return this.cycles.updateProduct(id, productId, input);
  }

  @Post(':cycleId/purchases')
  buy(
    @Param('cycleId', resourceId) id: string,
    @Body(new ZodPipe(purchaseInputSchema)) input: PurchaseInput,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.purchases.record(id, input, requireKey(key));
  }

  @Post(':cycleId/purchases/batch')
  buyMany(
    @Param('cycleId', resourceId) id: string,
    @Body(new ZodPipe(purchaseBatchSchema)) input: PurchaseBatchInput,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.purchases.recordMany(id, input.purchases, requireKey(key));
  }

  @Post(':cycleId/close')
  @HttpCode(HttpStatus.OK)
  close(@Param('cycleId', resourceId) id: string) {
    return this.cycles.close(id);
  }
}

@Controller()
@Requires('purchasing')
export class PurchasesController {
  constructor(private readonly purchases: PurchasesService) {}

  /** Compra avulsa: unidades que a pessoa já tinha, fora de qualquer lista. */
  @Post('purchases')
  record(
    @Body(new ZodPipe(purchaseInputSchema)) input: PurchaseInput,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.purchases.record(null, input, requireKey(key));
  }

  @Patch('purchases/:purchaseId')
  @HttpCode(HttpStatus.NO_CONTENT)
  update(
    @Param('purchaseId', resourceId) id: string,
    @Body(new ZodPipe(purchaseUpdateSchema)) input: PurchaseUpdate,
  ) {
    return this.purchases.update(id, input);
  }

  @Delete('purchases/:purchaseId')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('purchaseId', resourceId) id: string) {
    return this.purchases.remove(id);
  }

  @Post('allocations/move')
  @HttpCode(HttpStatus.NO_CONTENT)
  move(@Body(new ZodPipe(moveAllocationSchema)) input: MoveAllocationInput) {
    if (input.fromItemId === input.toItemId) {
      throw new BadRequestException({ code: 'SAME_ITEM', message: 'Escolha outro pedido.' });
    }
    return this.purchases.move(input.fromItemId, input.toItemId, input.quantity);
  }
}

@Controller('leftovers')
@Requires('purchasing')
export class LeftoversController {
  constructor(private readonly leftovers: LeftoversService) {}

  @Get()
  list() {
    return this.leftovers.list();
  }

  @Post(':productId/allocate')
  @HttpCode(HttpStatus.NO_CONTENT)
  allocate(@Param('productId', resourceId) productId: string) {
    return this.leftovers.allocate(productId);
  }

  @Post(':productId/write-off')
  @HttpCode(HttpStatus.NO_CONTENT)
  writeOff(
    @Param('productId', resourceId) productId: string,
    @Body(new ZodPipe(writeOffSchema)) input: WriteOffInput,
  ) {
    return this.leftovers.writeOff(productId, input);
  }
}

@Controller('expenses')
@Requires('purchasing')
export class ExpensesController {
  constructor(private readonly expenses: ExpensesService) {}

  @Get()
  list(@Query(new ZodPipe(expenseQuerySchema)) query: ExpenseQuery) {
    return this.expenses.list(query);
  }

  @Post()
  create(
    @Body(new ZodPipe(expenseInputSchema)) input: ExpenseData,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.expenses.create(input, requireKey(key));
  }

  @Delete(':expenseId')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('expenseId', resourceId) id: string) {
    return this.expenses.remove(id);
  }
}

@Controller('currency-rates')
export class CurrencyRatesController {
  constructor(private readonly expenses: ExpensesService) {}

  @Get()
  @Requires('cost.read')
  list() {
    return this.expenses.rates();
  }

  /** Só a taxa do dólar: quem vê pedidos vê o valor em dólar, mesmo sem ver custos. */
  @Get('usd')
  @Requires('sales.read')
  usd() {
    return this.expenses.usdRate();
  }

  @Put()
  @Requires('store.manage')
  set(@Body(new ZodPipe(currencyRateInputSchema)) input: CurrencyRateData) {
    return this.expenses.setRate(input);
  }
}

@Controller()
@Requires('purchasing')
export class ExchangesController {
  constructor(private readonly exchanges: ExchangesService) {}

  @Post('purchase-cycles/:cycleId/exchanges')
  create(
    @Param('cycleId', resourceId) cycleId: string,
    @Body(new ZodPipe(exchangeInputSchema)) input: ExchangeInput,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.exchanges.create(cycleId, input, requireKey(key));
  }

  @Delete('exchanges/:exchangeId')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('exchangeId', resourceId) id: string) {
    return this.exchanges.remove(id);
  }
}
