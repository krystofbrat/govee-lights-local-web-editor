import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addStarterLooks, STARTER_LOOKS } from '../lib/store.js';

test('the starter looks become ordinary favorites, once', () => {
  const data = { favorites: [], looksAdded: false };
  assert.equal(addStarterLooks(data), true);
  assert.deepEqual(data.favorites.map((f) => f.name), STARTER_LOOKS.map((l) => l.name));
  assert.equal(data.looksAdded, true);
  // Editing one changes the favorite, not the starter list
  data.favorites[0].action.brightness = 60;
  assert.equal(STARTER_LOOKS[0].action.brightness, 100);
  // One deleted later stays deleted
  data.favorites = data.favorites.filter((f) => f.name !== 'Movie');
  assert.equal(addStarterLooks(data), false);
  assert.ok(!data.favorites.some((f) => f.name === 'Movie'));
});

test('a favorite with the same name as a starter look is kept, not doubled', () => {
  const mine = { id: 'a1', name: 'relax', action: { color: '#ff0000', brightness: 1 } };
  const data = { favorites: [mine], looksAdded: false };
  addStarterLooks(data);
  assert.equal(data.favorites.filter((f) => f.name.toLowerCase() === 'relax').length, 1);
  assert.equal(data.favorites[0], mine);
  assert.equal(data.favorites.length, STARTER_LOOKS.length);
});
