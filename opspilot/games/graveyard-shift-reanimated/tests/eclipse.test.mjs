import test from 'node:test';
import assert from 'node:assert/strict';
import {channel,warningHits,sealTime} from '../src/eclipse.js';
import {sanitizeImportedSave,initialProfile} from '../src/profile.js';
test('seals hold their progress outside, reward close kills and cap their charge',()=>{
 assert.equal(channel(1,false,1,8),1);
 assert.equal(channel(1,true,.1,2),2.06);
 assert.equal(channel(sealTime-.1,true,.5,100),sealTime);
});
test('boss telegraphs have a dodge window and finite reach',()=>{
 assert.equal(warningHits(1.64,0),false);
 assert.equal(warningHits(1.65,2.65),true);
 assert.equal(warningHits(1.8,3),false);
});
test('existing character and gear survive imports; unknown modes and weapons never enter the game',()=>{
 const p={...initialProfile(),totalXP:345,mode:'dungeon',startWeapon:'ember'};
 assert.equal(sanitizeImportedSave(p).totalXP,345);
 assert.equal(sanitizeImportedSave(p).mode,'dungeon');
 assert.equal(sanitizeImportedSave(p).startWeapon,'ember');
 assert.equal(sanitizeImportedSave({...p,startWeapon:'oops'}).startWeapon,undefined);
});
