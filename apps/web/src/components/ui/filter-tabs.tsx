'use client';

import { StageTabs } from './stage-tabs';

export interface FilterOption<T extends string> {
  value: T;
  label: string;
  count: number;
}

/** Filtros de situação com contagem: as mesmas abas do resto do app (`StageTabs`). */
export function FilterTabs<T extends string>({
  options,
  value,
  onChange,
  label,
  soft = false,
  className,
}: {
  options: FilterOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  soft?: boolean;
  className?: string;
}) {
  return (
    <StageTabs
      label={label}
      tabs={options}
      value={value}
      onChange={onChange}
      soft={soft}
      {...(className ? { className } : {})}
    />
  );
}
