import { expect, it } from 'vitest';
import { parseProfile, serializeProfile } from './profile';

const mastery = { direction: 0.8, intensity: 0.2, specular: 0, shading: 1 };

it('round-trips only the version and mastery', () => {
  const raw = serializeProfile(mastery);
  expect(JSON.parse(raw)).toEqual({ version: 1, mastery });
  expect(parseProfile(raw)).toEqual(mastery);
});

it.each([
  null,
  '{broken',
  'null',
  JSON.stringify({ version: 2, mastery }),
  JSON.stringify({ version: 1, mastery: { direction: 0.8 } }),
  JSON.stringify({ version: 1, mastery: { ...mastery, direction: -0.01 } }),
  JSON.stringify({ version: 1, mastery: { ...mastery, direction: 1.01 } }),
  JSON.stringify({ version: 1, mastery: { ...mastery, direction: '0.8' } }),
  serializeProfile(mastery).replace('0.8', '1e400'),
])('ignores missing or invalid profile %s', (raw) => {
  expect(parseProfile(raw)).toBeNull();
});
