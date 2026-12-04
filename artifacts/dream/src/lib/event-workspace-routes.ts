export const EVENT_WORKSPACE_SECTIONS = [
  'dashboard',
  'matches',
  'analytics',
  'settings',
] as const;

export type EventWorkspaceSection = typeof EVENT_WORKSPACE_SECTIONS[number];
export type EventLegacyTab = 'people' | 'matches' | 'analytics' | 'settings';

const SECTION_FROM_TAB: Record<EventLegacyTab, EventWorkspaceSection> = {
  people: 'dashboard',
  matches: 'matches',
  analytics: 'analytics',
  settings: 'settings',
};

export function eventWorkspacePath(eventId: string, section: EventWorkspaceSection): string {
  return `/org/events/${encodeURIComponent(eventId)}/${section}`;
}

export function eventWorkspaceSection(pathname: string): EventWorkspaceSection | null {
  const match = pathname.match(/^\/org\/events\/[^/]+\/([^/]+)\/?$/);
  const section = match?.[1];
  return EVENT_WORKSPACE_SECTIONS.find((candidate) => candidate === section) ?? null;
}

export function eventWorkspaceSectionFromTab(tab: string | null): EventWorkspaceSection {
  if (tab === 'people') return SECTION_FROM_TAB.people;
  if (tab === 'matches' || tab === 'analytics' || tab === 'settings') {
    return SECTION_FROM_TAB[tab];
  }
  return 'dashboard';
}

export function eventWorkspaceTitle(section: EventWorkspaceSection): string {
  return section === 'dashboard'
    ? 'Dashboard'
    : section[0].toUpperCase() + section.slice(1);
}
