'use client';

import { useSession } from '@/features/session/session-gate';
import { roleDescriptions, roleLabels } from '@/features/session/roles';
import { ROLES } from '@ordely/domain';
import { InvitationsSection } from './invitations-section';
import { MembersSection } from './members-section';
import { Section } from './section';
import { SettingsLayout } from './settings-layout';

export function TeamScreen() {
  const { me } = useSession();
  return (
    <SettingsLayout>
      <MembersSection currentUserId={me.user.id} />
      <InvitationsSection />
      <Section title="O que cada perfil faz">
        <dl className="flex flex-col gap-2">
          {ROLES.map((role) => (
            <div key={role} className="rounded-md border border-border px-3 py-2.5 first:pt-0">
              <dt className="font-semibold">{roleLabels[role]}</dt>
              <dd className="text-[13px] text-text-muted">{roleDescriptions[role]}</dd>
            </div>
          ))}
        </dl>
      </Section>
    </SettingsLayout>
  );
}
