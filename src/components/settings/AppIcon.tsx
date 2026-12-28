import type { CSSProperties } from 'react';
import { defaultAppIcon, type AppIconStyle } from '@/libraries/config/meta-tags';
import { moduleIcons } from './module-icons';

export function AppIcon({ value = defaultAppIcon, preview }: {
  value?: AppIconStyle;
  preview?: 'light' | 'dark';
}) {
  const Icon = moduleIcons[value.icon];
  const shape = {
    plain: '',
    rounded: 'rounded-lg bg-current/10',
    circle: 'rounded-full bg-current/10',
  }[value.shape];
  const colors = {
    '--app-icon-light': value.light,
    '--app-icon-dark': value.dark,
    color: preview && value[preview],
  } as CSSProperties;
  return (
    <span aria-hidden="true" style={colors} className={`flex size-8 shrink-0 items-center justify-center text-[color:var(--app-icon-light)] dark:text-[color:var(--app-icon-dark)] ${shape}`}>
      <Icon className="size-4" />
    </span>
  );
}
