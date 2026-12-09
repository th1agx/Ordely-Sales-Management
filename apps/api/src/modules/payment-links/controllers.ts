import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import {
  type ActiveProviderInput,
  type InfinitePayInput,
  type PaymentLinkInput,
  activeProviderInputSchema,
  infinitePayInputSchema,
  paymentLinkInputSchema,
} from '@ordely/contracts';
import type { Response } from 'express';
import { resourceId } from '../../infrastructure/resource-id.js';
import { ZodPipe } from '../../infrastructure/zod.pipe.js';
import { Public, Requires, Webhook } from '../identity/access.js';
import { LimitRequests } from '../identity/request-limit.js';
import { PaymentLinksService } from './links.service.js';
import { PaymentProvidersService } from './providers.service.js';
import { PublicPaymentsService } from './public.service.js';

/** Para onde vai o dinheiro dos links: só o Proprietário mexe. */
@Controller('payment-providers')
export class PaymentProvidersController {
  constructor(private readonly providers: PaymentProvidersService) {}

  @Get()
  @Requires('organization.own')
  view() {
    return this.providers.view();
  }

  @Put('infinitepay')
  @Requires('organization.own')
  connectInfinitePay(@Body(new ZodPipe(infinitePayInputSchema)) input: InfinitePayInput) {
    return this.providers.connectInfinitePay(input);
  }

  @Put('ton')
  @Requires('organization.own')
  connectTon() {
    return this.providers.connectTon();
  }

  @Post('mercadopago/authorization')
  @Requires('organization.own')
  authorizeMercadoPago() {
    return this.providers.mercadoPagoAuthorization();
  }

  /** O Mercado Pago devolve o navegador aqui; quem é a loja está no `state` assinado. */
  @Get('mercadopago/callback')
  @Public()
  async mercadoPagoCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Res() response: Response,
  ) {
    response.redirect(HttpStatus.FOUND, await this.providers.completeMercadoPago(code, state));
  }

  @Put('active')
  @Requires('organization.own')
  setActive(@Body(new ZodPipe(activeProviderInputSchema)) input: ActiveProviderInput) {
    return this.providers.setActive(input.provider);
  }

  @Delete('mercadopago')
  @Requires('organization.own')
  disconnectMercadoPago() {
    return this.providers.disconnect('mercadopago');
  }

  @Delete('infinitepay')
  @Requires('organization.own')
  disconnectInfinitePay() {
    return this.providers.disconnect('infinitepay');
  }

  @Delete('ton')
  @Requires('organization.own')
  disconnectTon() {
    return this.providers.disconnect('ton');
  }
}

/** O link de um pedido, para quem registra pagamentos. */
@Controller('orders/:orderId/payment-link')
@Requires('sales.write')
export class OrderPaymentLinkController {
  constructor(private readonly links: PaymentLinksService) {}

  @Get()
  get(@Param('orderId', resourceId) orderId: string) {
    return this.links.get(orderId);
  }

  @Post()
  create(
    @Param('orderId', resourceId) orderId: string,
    @Body(new ZodPipe(paymentLinkInputSchema)) input: PaymentLinkInput,
  ) {
    return this.links.create(orderId, input);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  revoke(@Param('orderId', resourceId) orderId: string) {
    return this.links.revoke(orderId);
  }
}

/** Abrir a página carrega o logo e as fotos: o limite cobre vários clientes atrás de um IP. */
const VIEW_LIMIT = { bucket: 'payment-link-view', max: 300, windowSeconds: 60 } as const;

const token = (value: string) => {
  if (!/^[A-Za-z0-9_-]{12,64}$/.test(value)) return 'invalido';
  return value;
};

/** O que o cliente abre, sem conta. */
@Controller('public/payment-links/:token')
@Public()
export class PublicPaymentLinkController {
  constructor(private readonly payments: PublicPaymentsService) {}

  @LimitRequests(VIEW_LIMIT)
  @Get()
  page(@Param('token') value: string) {
    return this.payments.page(token(value));
  }

  @LimitRequests(VIEW_LIMIT)
  @Get('logo')
  async logo(@Param('token') value: string): Promise<StreamableFile> {
    const { contentType, data } = await this.payments.logo(token(value));
    return new StreamableFile(data, { type: contentType });
  }

  @LimitRequests(VIEW_LIMIT)
  @Get('items/:index/photo')
  async itemPhoto(
    @Param('token') value: string,
    @Param('index') index: string,
  ): Promise<StreamableFile> {
    if (!/^\d{1,3}$/.test(index)) throw new NotFoundException();
    const { contentType, data } = await this.payments.itemPhoto(token(value), Number(index));
    return new StreamableFile(data, { type: contentType });
  }

  // Cada tentativa de pagar cria uma cobrança no provedor.
  @Post('checkout')
  @LimitRequests({ bucket: 'payment-link-checkout', max: 10, windowSeconds: 60 })
  checkout(@Param('token') value: string) {
    return this.payments.checkout(token(value));
  }
}

/** O provedor repete o aviso e várias cobranças saem do mesmo endereço: o limite é folgado. */
const WEBHOOK_LIMIT = { bucket: 'payment-webhook', max: 300, windowSeconds: 60 } as const;

/** Avisos dos provedores. A resposta é sempre 200, salvo falha que vale repetir. */
@Controller('webhooks')
export class PaymentWebhooksController {
  constructor(private readonly payments: PublicPaymentsService) {}

  @Post('mercadopago/:checkoutId')
  @Webhook()
  @LimitRequests(WEBHOOK_LIMIT)
  @HttpCode(HttpStatus.OK)
  async mercadoPago(
    @Param('checkoutId') checkoutId: string,
    @Query() query: Record<string, string | undefined>,
    @Body() body: { type?: string; topic?: string; data?: { id?: string | number } } | undefined,
  ) {
    const type = body?.type ?? query['type'] ?? query['topic'];
    if (type !== 'payment') return { received: true };
    const id = body?.data?.id ?? query['data.id'] ?? query['id'];
    await this.payments.mercadoPagoNotice(checkoutId, id === undefined ? undefined : String(id));
    return { received: true };
  }

  @Post('infinitepay/:checkoutId')
  @Webhook()
  @LimitRequests(WEBHOOK_LIMIT)
  @HttpCode(HttpStatus.OK)
  async infinitePay(
    @Param('checkoutId') checkoutId: string,
    @Body() body: { transaction_nsu?: unknown; invoice_slug?: unknown } | undefined,
  ) {
    const text = (value: unknown) =>
      typeof value === 'string' && value.length <= 200 ? value : undefined;
    await this.payments.infinitePayNotice(checkoutId, {
      transactionNsu: text(body?.transaction_nsu),
      slug: text(body?.invoice_slug),
    });
    return { received: true };
  }
}
