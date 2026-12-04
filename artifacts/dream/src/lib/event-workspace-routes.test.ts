import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  eventWorkspacePath,
  eventWorkspaceSection,
  eventWorkspaceSectionFromTab,
  eventWorkspaceTitle,
} from './event-workspace-routes';

test('event workspace links are independent, event-scoped paths', () => {
  assert.equal(eventWorkspacePath('evt-1', 'dashboard'), '/org/events/evt-1/dashboard');
  assert.equal(eventWorkspacePath('event/one', 'matches'), '/org/events/event%2Fone/matches');
  assert.equal(eventWorkspacePath('evt-2', 'analytics'), '/org/events/evt-2/analytics');
  assert.equal(eventWorkspacePath('evt-3', 'settings'), '/org/events/evt-3/settings');
});

test('event workspace identifies only supported page routes', () => {
  assert.equal(eventWorkspaceSection('/org/events/evt-1/dashboard'), 'dashboard');
  assert.equal(eventWorkspaceSection('/org/events/evt-1/matches/'), 'matches');
  assert.equal(eventWorkspaceSection('/org/events/evt-1/analytics'), 'analytics');
  assert.equal(eventWorkspaceSection('/org/events/evt-1/settings'), 'settings');
  for (const path of ['/org/events/evt-1', '/org/events/new', '/org/events/evt-1/billing', '/org/analytics']) {
    assert.equal(eventWorkspaceSection(path), null, path);
  }
});

test('legacy event tabs map to the matching standalone workspace page', () => {
  assert.equal(eventWorkspaceSectionFromTab('people'), 'dashboard');
  assert.equal(eventWorkspaceSectionFromTab('matches'), 'matches');
  assert.equal(eventWorkspaceSectionFromTab('analytics'), 'analytics');
  assert.equal(eventWorkspaceSectionFromTab('settings'), 'settings');
  assert.equal(eventWorkspaceSectionFromTab(null), 'dashboard');
  assert.equal(eventWorkspaceSectionFromTab('unknown'), 'dashboard');
});

test('workspace page headings use the same section names as navigation', () => {
  assert.deepEqual(
    ['dashboard', 'matches', 'analytics', 'settings'].map((section) =>
      eventWorkspaceTitle(section as 'dashboard' | 'matches' | 'analytics' | 'settings')),
    ['Dashboard', 'Matches', 'Analytics', 'Settings'],
  );
});
