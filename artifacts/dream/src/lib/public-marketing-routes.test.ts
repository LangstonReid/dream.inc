import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPublicMarketingPath } from './public-marketing-routes';

test('landing and pricing stay in the public router, including direct and trailing-slash visits', () => {
  for (const path of ['/', '/pricing', '/pricing/']) {
    assert.equal(isPublicMarketingPath(path), true, path);
  }
});

test('marketing route matching respects artifact base paths', () => {
  for (const path of ['/dream', '/dream/', '/dream/pricing', '/dream/pricing/']) {
    assert.equal(isPublicMarketingPath(path, '/dream/'), true, path);
  }
  for (const path of ['/', '/pricing', '/dreamer/pricing', '/dream/pricing/extra']) {
    assert.equal(isPublicMarketingPath(path, '/dream/'), false, path);
  }
});

test('account, invitation, demo and protected pages still use the product router', () => {
  for (const path of [
    '/signin', '/auth/callback', '/auth/email', '/join', '/i/willow-house', '/onboard',
    '/messages', '/profile', '/org', '/org/events/new', '/demo', '/demo/coliving',
    '/demo/pricing', '/pricing/extra', '/pricing-other',
  ]) {
    assert.equal(isPublicMarketingPath(path), false, path);
  }
});
