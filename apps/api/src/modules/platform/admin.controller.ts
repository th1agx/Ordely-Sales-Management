import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  type AdminContactInput,
  type AdminEntryInput,
  type AdminSubscriptionUpdate,
  adminContactSchema,
  adminEntryInputSchema,
  adminPeriodSchema,
  adminSubscriptionUpdateSchema,
  type PlanCatalogDto,
  planCatalogSchema,
} from '@ordely/contracts';
import { resourceId } from '../../infrastructure/resource-id.js';
import { ZodPipe } from '../../infrastructure/zod.pipe.js';
import { type AuthenticatedSession, CurrentSession } from '../identity/access.js';
import { PlatformAdmin } from '../identity/platform-admin.js';
import { LimitRequests } from '../identity/request-limit.js';
import { AdminService } from './admin.service.js';
import { ConsoleService } from './console.service.js';
import { PlansAdminService } from './plans-admin.service.js';

const adminLimit = () =>
  LimitRequests({ bucket: 'admin', max: 120, windowSeconds: 60, by: 'user' });

const period = new ZodPipe(adminPeriodSchema);

/** O console da plataforma, só para quem cuida dela. */
@Controller('admin')
@PlatformAdmin()
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly console: ConsoleService,
    private readonly plans: PlansAdminService,
  ) {}

  @Get('plans')
  @adminLimit()
  catalog() {
    return this.plans.read();
  }

  @Put('plans')
  @HttpCode(204)
  @adminLimit()
  async saveCatalog(
    @Body(new ZodPipe(planCatalogSchema)) input: PlanCatalogDto,
    @CurrentSession() session: AuthenticatedSession,
  ) {
    await this.plans.save(input, session.user.id);
  }

  /** A tela pergunta aqui se a sessão já pode administrar. */
  @Get('session')
  @adminLimit()
  session(@CurrentSession() session: AuthenticatedSession) {
    return { email: session.user.email };
  }

  @Get('overview')
  @adminLimit()
  overview(@Query(period) query: { days: number }) {
    return this.console.overview(query.days);
  }

  @Get('organizations')
  @adminLimit()
  stores() {
    return this.console.stores();
  }

  @Get('organizations/:organizationId')
  @adminLimit()
  store(@Param('organizationId', resourceId) organizationId: string) {
    return this.console.store(organizationId);
  }

  @Post('organizations/:organizationId/contacts')
  @HttpCode(204)
  @adminLimit()
  async contact(
    @Param('organizationId', resourceId) organizationId: string,
    @Body(new ZodPipe(adminContactSchema)) input: AdminContactInput,
    @CurrentSession() session: AuthenticatedSession,
  ) {
    await this.console.contact(organizationId, input, session.user.id);
  }

  @Get('users')
  @adminLimit()
  users() {
    return this.console.users();
  }

  @Get('technical')
  @adminLimit()
  technical(@Query(period) query: { days: number }) {
    return this.console.technical(query.days);
  }

  @Get('audit')
  @adminLimit()
  audit() {
    return this.console.auditTrail();
  }

  @Get('finance')
  @adminLimit()
  finance() {
    return this.console.finance();
  }

  @Post('finance/entries')
  @HttpCode(204)
  @adminLimit()
  async addEntry(
    @Body(new ZodPipe(adminEntryInputSchema)) input: AdminEntryInput,
    @CurrentSession() session: AuthenticatedSession,
  ) {
    await this.console.addEntry(input, session.user.id);
  }

  @Delete('finance/entries/:entryId')
  @HttpCode(204)
  @adminLimit()
  async removeEntry(
    @Param('entryId', resourceId) entryId: string,
    @CurrentSession() session: AuthenticatedSession,
  ) {
    await this.console.removeEntry(entryId, session.user.id);
  }

  @Get('subscriptions')
  @adminLimit()
  list() {
    return this.admin.list();
  }

  @Patch('subscriptions/:organizationId')
  @adminLimit()
  update(
    @Param('organizationId', resourceId) organizationId: string,
    @Body(new ZodPipe(adminSubscriptionUpdateSchema)) input: AdminSubscriptionUpdate,
    @CurrentSession() session: AuthenticatedSession,
  ) {
    return this.admin.update(organizationId, input, session.user.id);
  }
}
