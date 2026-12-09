'use client';

import type { MemberDto, MemberUpdateInput } from '@ordely/contracts';
import { canAssignRole } from '@ordely/domain';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { roleLabels, roleOptions } from '@/features/session/roles';
import { useSession } from '@/features/session/session-gate';
import { ME_KEY } from '@/features/session/use-me';
import { settingsApi } from './api';
import { ConfirmSheet } from './confirm-sheet';
import { QueryState, Section } from './section';

export function MembersSection({ currentUserId }: { currentUserId: string }) {
  const queryClient = useQueryClient();
  const notify = useToast();
  const { organization } = useSession();
  const members = useQuery({ queryKey: ['members'], queryFn: settingsApi.members });
  const [leaving, setLeaving] = useState<MemberDto | null>(null);
  // Quem não é proprietário não oferece o perfil que não pode dar.
  const options = roleOptions.filter((option) => canAssignRole(organization.role, option.value));

  // O próprio perfil pode ter mudado: a sessão é relida junto com a lista.
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['members'] }),
      queryClient.invalidateQueries({ queryKey: ME_KEY }),
    ]);
  const update = useMutation({
    mutationFn: ({ id, change }: { id: string; change: MemberUpdateInput; done: string }) =>
      settingsApi.updateMember(id, change),
    onSuccess: async (_result, { done }) => {
      setLeaving(null);
      await refresh();
      notify(done);
    },
    onError: (error) => {
      if (!leaving) notify(error.message, 'error');
    },
  });
  const active = members.data?.filter((member) => member.active);
  const inactive = members.data?.filter((member) => !member.active) ?? [];

  return (
    <>
      <Section title="Pessoas" count={active?.length}>
        {active ? (
          <ul className="row-list">
            {active.map((member) => {
              const touchable = canAssignRole(organization.role, member.role);
              return (
                <li key={member.id} className="flex flex-wrap items-center gap-2 py-2.5">
                  <Person member={member} you={member.userId === currentUserId} />
                  {touchable ? (
                    <>
                      <Select
                        label={`Perfil de ${member.name}`}
                        className="w-44!"
                        value={member.role}
                        disabled={update.isPending}
                        options={options}
                        onChange={(role) =>
                          update.mutate({
                            id: member.id,
                            change: { role },
                            done: 'Perfil atualizado.',
                          })
                        }
                      />
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => {
                          update.reset();
                          setLeaving(member);
                        }}
                      >
                        Desativar
                      </Button>
                    </>
                  ) : (
                    <span className="text-[13px] text-text-muted">{roleLabels[member.role]}</span>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <QueryState error={members.error} onRetry={() => members.refetch()} />
        )}
      </Section>
      {inactive.length > 0 ? (
        <Section title="Desativadas" count={inactive.length}>
          <ul className="row-list">
            {inactive.map((member) => (
              <li key={member.id} className="flex flex-wrap items-center gap-2 py-2.5">
                <Person member={member} you={false} />
                {canAssignRole(organization.role, member.role) ? (
                  <Button
                    size="sm"
                    disabled={update.isPending}
                    onClick={() =>
                      update.mutate({
                        id: member.id,
                        change: { active: true },
                        done: 'Acesso devolvido.',
                      })
                    }
                  >
                    Reativar
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {leaving ? (
        <ConfirmSheet
          title={`Desativar ${leaving.name}?`}
          confirmLabel="Desativar acesso"
          pending={update.isPending}
          error={update.error?.message}
          onClose={() => setLeaving(null)}
          onConfirm={() =>
            update.mutate({
              id: leaving.id,
              change: { active: false },
              done: 'Acesso desativado.',
            })
          }
        >
          A pessoa deixa de acessar esta organização imediatamente. O que ela registrou continua, e
          dá para reativar depois.
        </ConfirmSheet>
      ) : null}
    </>
  );
}

function Person({ member, you }: { member: MemberDto; you: boolean }) {
  return (
    <span className="min-w-0 flex-1 basis-48">
      <span className="block truncate font-semibold">
        {member.name}
        {you ? ' (você)' : ''}
      </span>
      <span className="block truncate text-xs text-text-muted">
        {member.email}
        {member.active ? '' : ` · era ${roleLabels[member.role]}`}
      </span>
    </span>
  );
}
