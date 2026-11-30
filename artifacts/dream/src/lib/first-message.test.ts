import assert from 'node:assert/strict';
import test from 'node:test';
import { openingLine } from './first-message';

test('addresses third-person, compound, modal and first-person Gives naturally', () => {
  for (const [give, expected] of [
    ['helps dental practices choose scheduling software', 'help dental practices choose scheduling software'],
    ['runs a seasonal inn and has a winter playbook', 'run a seasonal inn and have a winter playbook'],
    ['farms 2,400 acres and tests new tools', 'farm 2,400 acres and test new tools'],
    ['can introduce you to three dental office managers', 'can introduce me to three dental office managers'],
    ['I review pitch decks.', 'review pitch decks'],
    ['I can introduce you to my team', 'can introduce me to your team'],
    ['has negotiated eleven retail leases', 'have negotiated eleven retail leases'],
    ['ran operations at a dental group', 'ran operations at a dental group'],
  ]) assert(openingLine('Jonah', give, 'finding customers').includes(`because you ${expected},`), give);
});

test('quotes noun phrases and complex Gives without guessing their grammar', () => {
  for (const give of ['Two free desks on Fridays', 'Help founders who plan and run events']) {
    const line = openingLine('Jonah', give, 'finding customers');
    assert(line.includes(`“${give}”`));
    assert(!line.includes('because you'));
  }
});
