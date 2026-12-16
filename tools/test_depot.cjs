// Ausführen mit node tools/test_depot.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const context = vm.createContext({
  window: { addEventListener() {} }, document: { createElement() { return {}; } },
  SFX: { armor() {}, clang() {} }, assert,
});
for (const name of ['data', 'game', 'gfx', 'extras', 'ui']) {
  vm.runInContext(fs.readFileSync(__dirname + '/../Game/js/' + name + '.js', 'utf8'), context, { filename: name + '.js' });
}
vm.runInContext(`
const groups = UI.inventoryGroups(w => w.price);
assert.deepEqual(groups.map(items => items[0].id).sort(), Object.values(DEPOT_ORDER).flat().sort());
const player = { inv: {}, money: 100000, x: 100, y: 120, alive: true, model: TANKS[0] };
for (const [id, price, qty] of [['tracer',10,20], ['smokeTrace',500,10], ['mag',10000,2], ['mag2',40000,2]]) {
  const before = player.money;
  assert(buy(player, id));
  assert.equal(player.money, before - price);
  assert.equal(player.inv[id], qty);
}
assert.equal(UI.inventoryGroups(w => player.inv[w.id]).length, 2);
S.players = [player]; S.cfg = { trace: 0 }; S.traces = [];
S.h = new Float32Array(S.W + 1).fill(120);
assert(equip(player, 'mag2'));
assert(!equip(player, 'mag'));
assert.equal(player.inv.mag, 2);
assert.equal(X.packPlayers()[0].mag, 4);
const token = id => ({ owner: { color:'#fff' }, w: WEAPONS[id], x: 80, y: 115,
  vx: 100, vy: 0, t: 0, tail: [], trail: 0, trT: 0 });
for (const id of ['tracer','smokeTrace']) {
  const obj = token(id);
  for (let i=0; i<30 && !stepProjectile(obj,.02); i++) S.time += .02;
  assert.equal(obj.tr.style, id);
  assert(obj.tr.pts.length > 2);
  assert.equal(player.mag, 4);
  assert.equal(S.blasts.length, 0);
}
assert(S.traces[0].until > S.time);
assert.equal(S.traces[1].until, undefined);
for (let remaining=3; remaining>=0; remaining--) {
  const obj = token('he75');
  stepProjectile(obj,.01);
  assert(obj.vx < 0);
  assert.equal(player.mag, remaining);
}
assert(equip(player,'mag'));
assert.equal(player.mag, 1);
const own = token('he75'); own.owner = player;
stepProjectile(own,.01);
assert.equal(player.mag, 1);
`, context);
console.log('Depot, Paketpreise, Probeschüsse und Magnetschilde OK');
