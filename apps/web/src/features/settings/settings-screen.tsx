'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { asCurrency } from '@/features/orders/labels';
import { RatesSection } from '@/features/results/rates-section';
import { useSession } from '@/features/session/session-gate';
import { AccountScreen } from './account-screen';
import { EmailSection } from './email-section';
import { IntegrationsSection } from './integrations-section';
import { Section } from './section';
import { OrganizationSection } from './organization-section';
import { PaymentsSection } from './payments-section';
import { type SettingsArea, settingsArea } from './settings-area';
import { SettingsHeader } from './settings-header';
import { LogoSection, StoreSections } from './store-sections';

/** Quem cuida da loja começa por ela; os demais, pela própria conta. */
export function SettingsScreen() {
  const { organization, can, hasFeature } = useSession();
  const params = useSearchParams();
  // Lido só na entrada: a volta do Mercado Pago limpa o endereço depois de avisar.
  const [active, setActive] = useState<SettingsArea>(() => settingsArea(params));
  if (!can('store.manage')) return <AccountScreen />;
  return (
    <>
      <SettingsHeader />
      <div className="grid items-start gap-6 lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-8">
        <nav aria-label="Áreas da loja" className="lg:sticky lg:top-6">
          <div className="grid border-l border-border sm:grid-cols-3 sm:border-b sm:border-l-0 lg:grid-cols-1 lg:border-b-0 lg:border-l">
            {(
              [
                {
                  id: 'identidade',
                  label: 'Identidade da loja',
                  detail: 'Organização e logo',
                },
                {
                  id: 'operacao',
                  label: 'Operação e mensagens',
                  detail: 'Contato, vendas e mensagens',
                },
                {
                  id: 'integracoes',
                  label: 'Integrações e taxas',
                  detail: 'Site, recebimentos e câmbio',
                },
              ] as const
            ).map(({ id, label, detail }) => (
              <button
                type="button"
                key={id}
                aria-pressed={active === id}
                aria-controls={id}
                onClick={() => setActive(id)}
                className={`-ml-px flex min-h-16 w-full flex-col justify-center border-l-2 px-4 py-2.5 text-left transition-colors sm:-mb-px sm:ml-0 sm:border-b-2 sm:border-l-0 lg:-ml-px lg:mb-0 lg:border-b-0 lg:border-l-2 ${active === id ? 'border-accent bg-surface-subtle text-text' : 'border-transparent text-text-muted hover:bg-surface-subtle hover:text-text'}`}
              >
                <span className="block text-[14px] font-semibold">{label}</span>
                <span className="mt-0.5 block text-xs font-normal text-text-muted">{detail}</span>
              </button>
            ))}
          </div>
        </nav>
        <div className="min-w-0 max-w-4xl border-t border-border pt-6 lg:border-t-0 lg:pt-0">
          <section
            id="identidade"
            aria-labelledby="identidade-titulo"
            hidden={active !== 'identidade'}
          >
            <h2 id="identidade-titulo" className="text-lg font-semibold">
              Identidade da loja
            </h2>
            <p className="mt-1 mb-6 border-b border-border pb-5 text-[13px] text-text-muted">
              Dados e identidade usados na operação da sua loja.
            </p>
            <div className="grid items-start gap-x-8 xl:grid-cols-2">
              <OrganizationSection key={organization.id} />
              <LogoSection />
            </div>
          </section>
          <section id="operacao" aria-labelledby="operacao-titulo" hidden={active !== 'operacao'}>
            <h2 id="operacao-titulo" className="text-lg font-semibold">
              Operação e mensagens
            </h2>
            <p className="mt-1 mb-6 border-b border-border pb-5 text-[13px] text-text-muted">
              Defina como sua loja vende e se comunica com clientes.
            </p>
            <StoreSections key={`dados-${organization.id}`} />
          </section>
          <section
            id="integracoes"
            aria-labelledby="integracoes-titulo"
            hidden={active !== 'integracoes'}
          >
            <h2 id="integracoes-titulo" className="text-lg font-semibold">
              Integrações e taxas
            </h2>
            <p className="mt-1 mb-6 border-b border-border pb-5 text-[13px] text-text-muted">
              Configure conexões, recebimentos e taxas usadas pela loja.
            </p>
            {hasFeature('siteOrders') ? <IntegrationsSection /> : <SiteOrdersLocked />}
            {can('organization.own') ? <EmailSection /> : null}
            {can('organization.own') ? <PaymentsSection /> : null}
            <RatesSection
              key={organization.baseCurrency}
              base={asCurrency(organization.baseCurrency)}
            />
          </section>
        </div>
      </div>
    </>
  );
}

/** O plano da loja não inclui os pedidos do site: a chave nem é oferecida. */
function SiteOrdersLocked() {
  return (
    <Section title="Pedidos do site">
      <p className="pb-3 text-[13px] text-text-muted">
        Receber na Ordely os pedidos feitos no site da loja é um recurso do plano Equipe.
      </p>
    </Section>
  );
}
