import test from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../neb_core.mjs';
import {defaultProfile, editableCopy, profileSlug, profileNebOutputs, profileArtEntries} from '../naming_profiles.mjs';
import {buildPathmakerPath} from '../neb_pathmaker_core.mjs';
import {buildProfileRulesText} from '../profile_rules_text.mjs';

test('only hyphens directly between digits are removed from title text', () => {
  const profile = defaultProfile();
  for (const [input, expected] of [
    ['3-2-1', '321'],
    ['5-4-3-9-7 dog', '54397_dog'],
    ['A-Dog-Park Story', 'a_dog_park_story'],
    ['3-2-1-Dog', '321_dog'],
    ['Dog-3-2-1', 'dog_321'],
    ['3 - 2 - 1', '3_2_1'],
    ['3--2', '3_2'],
    ['3_2_1', '3_2_1'],
    ['3.2.1', '321'],
    ['3–2–1', '3_2_1'],
  ]) {
    assert.equal(core.slugify(input), expected, input);
    assert.equal(profileSlug(input, profile.rules), expected, input);
  }
});

test('numeric title cleanup reaches MOVs, captions, paths, art and custom copies', () => {
  const standard = defaultProfile(), custom = editableCopy(standard);
  const values = {...core.NEB_DEFAULTS, ...core.ART_DEFAULTS, title: '5-4-3-9-7 dog', house: 'PUR1234567', sku: 'abcdef12-3456-7890-abcd-ef1234567890'};
  for (const profile of [standard, custom]) {
    const output = profileNebOutputs(profile, 'Movie', values);
    assert(output.filename.startsWith('54397_dog_feature_'));
    for (const name of Object.values(output.companionCaptions)) assert(name.startsWith('54397_dog_feature_'));
    assert(profileArtEntries(profile, 'Movie', values).every(({filename}) => filename.startsWith('54397_dog_eng_')));
    assert(buildProfileRulesText(profile).includes('Hyphens directly between digits are removed'));
  }
  assert(buildPathmakerPath('Movie', values).includes('/54397_dog_abcdef12-3456-7890-abcd-ef1234567890/'));
  custom.rules.separator = '-';
  assert.equal(profileSlug(values.title, custom.rules), '54397-dog');
});

test('episode selection ranges are not title slugs and still expand normally', () => {
  assert.deepEqual(core.parseArtEpisodes('1-3'), ['01', '02', '03']);
  assert.deepEqual(core.parseArtEpisodes('3,7,8'), ['03', '07', '08']);
});
