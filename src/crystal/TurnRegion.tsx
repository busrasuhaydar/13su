import type { ReactNode } from 'react';

/** The part of a screen that turns like a page on its own when only its sub-address changes (tabs, views, a page in a list). */
export function TurnRegion({ scope, tabs, className = '', children }: { scope: string; tabs?: string[]; className?: string; children: ReactNode }) {
  return <div className={`turn-region ${className}`} data-turn-scope={scope} data-turn-tabs={tabs?.join(',')}>{children}</div>;
}
