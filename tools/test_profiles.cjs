const fs = require('node:fs');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const context = vm.createContext({window:{addEventListener(){}},document:{createElement(){return {}}},assert});
for (const name of ['sprites','data','gfx','game','extras','ui']) {
  vm.runInContext(fs.readFileSync(__dirname+'/../Game/js/'+name+'.js','utf8'),context,{filename:name+'.js'});
}
vm.runInContext(`
const cfg = UI.defaults();
assert(cfg.players.every(p=>p.personality==='random'));
assert.equal(cfg.trace,4);
assert.equal(cfg.weather,2);
assert.equal(cfg.wind,0);
Math.random = seeded(216);
const roster = cfg.players.map(p=>({...p,ai:1}));
let previous=[];
for(let i=0;i<1000;i++){
  const roles=drawPersonalities(roster, previous);
  assert.equal(new Set(roles).size,6);
  assert(roles.every((id,k)=>AI_TYPES[id] && id!==previous[k]));
  previous=roles;
}
roster[0].ai=0;
roster[1].personality='revenge';
newMatch({...cfg, players:roster},true,previous);
assert.equal(S.players[0].personality,null);
assert.equal(S.players[1].personality,'revenge');
assert.deepEqual(X.unpackPlayers(X.packPlayers()).map(p=>p.personality),S.players.map(p=>p.personality));
for(const type of Object.keys(TERRAIN_NAMES)){
  S.cfg.terrain=type;
  genTerrain();
  if(type!=='random') assert.equal(S.landform,type);
  assert(S.h.every(Number.isFinite));
  if(type==='flat') assert(Math.max(...S.h)-Math.min(...S.h)<=29);
}
S.cfg.trace=2; S.viewer=0;
assert(recordTrace({owner:S.players[0]}));
assert(!recordTrace({owner:S.players[1]}));
assert(!visibleTrace({player:1}));
assert(visibleTrace({player:0}));
S.cfg.trace=4;
assert(visibleTrace({player:1}));
X.wx.type='storm';
S.cfg.weather=2;
assert(!X.raining());
S.cfg.weather=1;
assert(X.raining());
UI.randomFlags = [];
assert(UI.roster(cfg).every(p=>!p.team));
cfg.teams=1;
newMatch({...cfg, players:UI.roster(cfg)},true);
assert.equal(S.players.map(p=>p.team).join(''),'ABAB');
assert.equal(teamResult().winner,null);
S.players[1].score=500;
assert.equal(teamResult().winner,'B');
S.players[0].wins=S.players[2].wins=1;
assert.equal(teamResult().winner,'A');
S.players[0].weaponStats={he75:{shots:4,hits:3,damage:160}};
const savedPlayers=X.unpackPlayers(JSON.parse(JSON.stringify(X.packPlayers())));
assert.equal(savedPlayers[0].team,'A');
assert(UI.weaponReport(savedPlayers[0]).includes('75 %'));
assert(UI.weaponReport(savedPlayers[0]).includes('>40<'));
`,context);
console.log('1.000 Auslosungen, feste Rollen, Spielstand, Gelände, Spuren und Wetter OK');
