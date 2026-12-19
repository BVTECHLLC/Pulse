import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {openStore,identity} from '../backend/store.mjs';
import {migrate} from '../backend/import-legacy.mjs';

test('Read-only legacy preview and insert-only migration preserve the original file',()=>{
  const root=mkdtempSync(join(tmpdir(),'lumina-migrate-'));
  const source=join(root,'backup.sqlite'),directory=join(root,'new');
  const issuer='test-portal',owner=identity(issuer,'u1');
  try {
    const old=new DatabaseSync(source);
    old.exec(`PRAGMA application_id=0x56535052; PRAGMA user_version=5;
      CREATE TABLE portal_identities(issuer,subject_hash,player_id);
      CREATE TABLE players(id,username,job,level,xp,gear,gold,potion,fish,ore,pearl,scale,essence,shard,mission_state);
      CREATE TABLE character_slots(owner_id,slot,character_id);
      INSERT INTO character_slots VALUES(1,2,2);
      INSERT INTO players VALUES(2,'Ivo',1,5,0,2,125,5,0,0,0,0,0,0,'{}');
      INSERT INTO players VALUES(3,'Skip',1,3,0,3,80,2,0,0,0,0,0,0,'{}');`);
    const task={homestead:{v:1,farm:{coins:41,bag:{carrotSeed:3,koi:7,lantern:1},bonds:{mira:3},
      skills:{Gardening:12},plots:[{crop:'turnip',age:1,water:true}]}},tides:{bag:{Prism:2}}};
    old.prepare("INSERT INTO players VALUES(1,'Lark',0,4,55,1,60,3,2,1,0,2,3,4,?)").run(JSON.stringify(task));
    const link=old.prepare('INSERT INTO portal_identities VALUES(?,?,?)');
    link.run(issuer,owner,1);
    link.run('other-issuer',identity('other-issuer','u3'),3);
    old.close();
    const before=readFileSync(source);
    assert.equal(migrate({source,directory,issuer}).eligible,1);
    assert.equal(existsSync(directory),false);
    assert.equal(migrate({source,directory,issuer,write:true}).imported,1);
    assert.equal(migrate({source,directory,issuer,write:true,slot:2}).alreadyExists,1);
    const current=openStore(directory);
    const hero=current.hero(owner).saved;
    current.close();
    assert.equal(hero.name,'Lark');
    assert.equal(hero.level,4);
    assert.equal(hero.job,'Mage');
    assert.equal(hero.inv.crystal,101);
    assert.equal(hero.inv.fish,9);
    assert.equal(hero.inv.shard,6);
    assert.equal(hero.inv.carrotSeed,3);
    assert.equal(hero.bonds.mira,3);
    assert.equal(hero.skills.gardening,12);
    assert.equal(hero.plots[0].ready,true);
    assert.deepEqual(readFileSync(source),before);
  } finally {rmSync(root,{recursive:true,force:true});}
});
