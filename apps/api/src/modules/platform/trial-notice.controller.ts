import {
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, timingSafeEqual } from 'node:crypto';
import { ENV, type Env } from '../../infrastructure/env.js';
import { Webhook } from '../identity/access.js';
import { LimitRequests } from '../identity/request-limit.js';
import { billingActive } from '../plans/billing.js';
import { TrialNoticeService } from './trial-notice.service.js';

const digest = (value: string) => createHash('sha256').update(value).digest();

/**
 * Disparado uma vez por dia pelo GitHub Actions (`trial-notices.yml`). Não há sessão: quem chama
 * prova que é o agendamento com o `CRON_SECRET`. Sem o segredo configurado, a rota não existe.
 */
@Controller('billing')
export class TrialNoticeController {
  constructor(
    private readonly notices: TrialNoticeService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Post('trial-notices')
  @Webhook()
  @LimitRequests({ bucket: 'trial-notices', max: 10, windowSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  run(@Headers('authorization') authorization: string | undefined) {
    const secret = this.env.CRON_SECRET;
    if (!secret) throw new NotFoundException();
    const sent = authorization?.startsWith('Bearer ') ? authorization.slice(7) : '';
    // Compara os resumos: o tamanho do segredo não vaza pelo tempo da comparação.
    if (!timingSafeEqual(digest(sent), digest(secret))) {
      throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'Segredo inválido.' });
    }
    return this.notices.run({ billingActive: billingActive(), now: new Date() });
  }
}
