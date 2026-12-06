import {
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
  Query,
} from '@nestjs/common';
import {
  type CancelOrderInput,
  type ReturnOrderInput,
  type DeliveryInput,
  type ReleaseInput,
  type OrderData,
  type OrderNoteInput,
  type OrderQuery,
  type OrderTotalsQuery,
  type OrderUpdate,
  type PaymentInput,
  type RefundInput,
  cancelOrderSchema,
  returnOrderSchema,
  deliveryInputSchema,
  releaseSchema,
  orderInputSchema,
  orderNoteSchema,
  orderQuerySchema,
  orderTotalsQuerySchema,
  orderUpdateSchema,
  paymentInputSchema,
  refundInputSchema,
  type ResolveUnappliedInput,
  resolveUnappliedInputSchema,
} from '@ordely/contracts';
import { readKey, requireKey } from '../../infrastructure/idempotency.js';
import { resourceId } from '../../infrastructure/resource-id.js';
import { ZodPipe } from '../../infrastructure/zod.pipe.js';
import { Requires } from '../identity/access.js';
import { DeliveriesService } from './deliveries.service.js';
import { OrdersService } from './orders.service.js';
import { PaymentsService } from './payments.service.js';

@Controller('orders')
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly payments: PaymentsService,
    private readonly deliveries: DeliveriesService,
  ) {}

  @Requires('sales.read')
  @Get()
  list(@Query(new ZodPipe(orderQuerySchema)) query: OrderQuery) {
    return this.orders.list(query);
  }

  // Antes de ':orderId', para o caminho fixo não ser lido como identificador.
  @Requires('sales.read')
  @Get('overview')
  overview(@Query(new ZodPipe(orderTotalsQuerySchema)) query: OrderTotalsQuery) {
    return this.orders.overview(query);
  }

  @Requires('sales.read')
  @Get(':orderId')
  get(@Param('orderId', resourceId) id: string) {
    return this.orders.get(id);
  }

  @Requires('sales.read')
  @Get(':orderId/history')
  history(@Param('orderId', resourceId) id: string) {
    return this.orders.history(id);
  }

  @Requires('sales.write')
  @Post(':orderId/notes')
  note(
    @Param('orderId', resourceId) id: string,
    @Body(new ZodPipe(orderNoteSchema)) input: OrderNoteInput,
  ) {
    return this.orders.addNote(id, input);
  }

  @Requires('sales.write')
  @Post()
  create(
    @Body(new ZodPipe(orderInputSchema)) input: OrderData,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.orders.create(input, readKey(key));
  }

  @Requires('sales.write')
  @Patch(':orderId')
  update(
    @Param('orderId', resourceId) id: string,
    @Body(new ZodPipe(orderUpdateSchema)) input: OrderUpdate,
    @Headers('if-match') version?: string,
  ) {
    return this.orders.update(id, input, version);
  }

  @Requires('sales.write')
  @Post(':orderId/confirm')
  @HttpCode(HttpStatus.OK)
  confirm(@Param('orderId', resourceId) id: string) {
    return this.orders.confirm(id);
  }

  @Requires('sales.write')
  @Post(':orderId/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(
    @Param('orderId', resourceId) id: string,
    @Body(new ZodPipe(cancelOrderSchema)) input: CancelOrderInput,
  ) {
    return this.orders.cancel(id, input);
  }

  @Requires('sales.write')
  @Post(':orderId/returns')
  @HttpCode(HttpStatus.OK)
  giveBack(
    @Param('orderId', resourceId) id: string,
    @Body(new ZodPipe(returnOrderSchema)) input: ReturnOrderInput,
  ) {
    return this.orders.giveBack(id, input);
  }

  @Requires('sales.write')
  @Post(':orderId/payments')
  pay(
    @Param('orderId', resourceId) id: string,
    @Body(new ZodPipe(paymentInputSchema)) input: PaymentInput,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.payments.record(id, input, requireKey(key));
  }

  @Requires('sales.write')
  @Post(':orderId/payments/:paymentId/refund')
  refund(
    @Param('orderId', resourceId) id: string,
    @Param('paymentId', resourceId) paymentId: string,
    @Body(new ZodPipe(refundInputSchema)) input: RefundInput,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.payments.refund(id, paymentId, input, requireKey(key));
  }

  /** O dinheiro pago pelo link que não coube no pedido já foi devolvido ou acertado. */
  @Requires('sales.write')
  @Post(':orderId/unapplied-payments/resolve')
  @HttpCode(HttpStatus.OK)
  resolveUnapplied(
    @Param('orderId', resourceId) id: string,
    @Body(new ZodPipe(resolveUnappliedInputSchema)) input: ResolveUnappliedInput,
  ) {
    return this.payments.resolveUnapplied(id, input);
  }

  @Requires('delivery.write')
  @Post(':orderId/deliveries')
  deliver(
    @Param('orderId', resourceId) id: string,
    @Body(new ZodPipe(deliveryInputSchema)) input: DeliveryInput,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.deliveries.confirm(id, input, requireKey(key));
  }

  @Requires('delivery.write')
  @Post(':orderId/deliveries/:deliveryId/revert')
  @HttpCode(HttpStatus.OK)
  revert(
    @Param('orderId', resourceId) id: string,
    @Param('deliveryId', resourceId) deliveryId: string,
  ) {
    return this.deliveries.revert(id, deliveryId);
  }

  @Requires('delivery.write', 'purchasing')
  @Post(':orderId/items/:itemId/release')
  @HttpCode(HttpStatus.OK)
  release(
    @Param('orderId', resourceId) id: string,
    @Param('itemId', resourceId) itemId: string,
    @Body(new ZodPipe(releaseSchema)) input: ReleaseInput,
  ) {
    return this.deliveries.release(id, itemId, input);
  }

  @Requires('delivery.write', 'purchasing')
  @Post(':orderId/use-leftovers')
  @HttpCode(HttpStatus.OK)
  useLeftovers(@Param('orderId', resourceId) id: string) {
    return this.deliveries.useLeftovers(id);
  }

  @Requires('sales.write')
  @Delete(':orderId/payments/:paymentId')
  removePayment(
    @Param('orderId', resourceId) id: string,
    @Param('paymentId', resourceId) paymentId: string,
  ) {
    return this.payments.remove(id, paymentId);
  }
}
