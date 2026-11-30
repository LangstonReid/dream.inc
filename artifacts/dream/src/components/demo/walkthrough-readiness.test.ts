import assert from 'node:assert/strict';
import test from 'node:test';
import { stableTourContainer, tourTargetLoaded } from './walkthrough-readiness';

test('redesigned screen rings bind only to their seven stable containers', () => {
  for (const name of ['messages-list', 'messages-thread', 'messages-privacy', 'messages-composer', 'week-panel', 'week-attention', 'week-helpers']) {
    assert.equal(stableTourContainer({ dataset: { tour: name } } as unknown as HTMLElement), true, name);
  }
  for (const name of ['guide-composer', 'guide-attention', 'row-attention', 'guide-contributors', '']) {
    assert.equal(stableTourContainer({ dataset: { tour: name } } as unknown as HTMLElement), false, name);
  }
});

test('a target must be connected and finish loading before guidance binds', () => {
  const target = (connected: boolean, busy: boolean, skeleton: boolean) => ({
    isConnected: connected, closest: () => busy ? {} : null, querySelector: () => skeleton ? {} : null,
  }) as unknown as HTMLElement;
  assert.equal(tourTargetLoaded(target(false, false, false)), false);
  assert.equal(tourTargetLoaded(target(true, true, false)), false);
  assert.equal(tourTargetLoaded(target(true, false, true)), false);
  assert.equal(tourTargetLoaded(target(true, false, false)), true);
});
