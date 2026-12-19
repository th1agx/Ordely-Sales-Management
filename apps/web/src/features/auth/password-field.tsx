import { Eye, EyeOff } from 'lucide-react';
import { type ComponentProps, type ReactNode, useState } from 'react';
import { Field, Input } from '@/components/ui/field';

/** Senha com o botão que a mostra. `aside` fica na linha do rótulo, à direita. */
export function PasswordField({
  label,
  hint,
  error,
  aside,
  ...input
}: Omit<ComponentProps<typeof Input>, 'type'> & {
  label: string;
  hint?: string;
  error?: string | undefined;
  aside?: ReactNode;
}) {
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  return (
    <Field
      required
      label={label}
      hint={hint}
      error={error}
      extra={
        <>
          <button
            type="button"
            aria-label={shown ? 'Ocultar senha' : 'Mostrar senha'}
            onClick={() => setShown(!shown)}
            className="absolute right-0 bottom-0 flex size-12 items-center justify-center rounded-md text-text-muted hover:text-text"
          >
            <Icon size={18} aria-hidden />
          </button>
          {aside ? <span className="absolute -top-2.5 right-0">{aside}</span> : null}
        </>
      }
    >
      <Input {...input} type={shown ? 'text' : 'password'} className="pr-12" />
    </Field>
  );
}
