// node tools/price_depot.cjs results.json
const fs = require('node:fs');
const assert = require('node:assert/strict');
const weapons = Function('window', fs.readFileSync(__dirname+'/../Game/js/data.js','utf8')+'\nreturn WEAPON_LIST')({});
const games = JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
assert.equal(new Set(games.map(g => g.seed)).size,games.length);
assert(games.every(g => g.rounds === 5 && [1,2,3].includes(g.level)));
const totals = {};
let shots = 0;
for (const {level,stats} of games) {
  for (const [id,r] of Object.entries(stats)) {
    const rows = totals[id] ||= Array.from({length:3}, () => ({uses:0,hits:0,damage:0}));
    const row = rows[level-1];
    row.uses += r.uses; row.hits += r.hits; row.damage += r.damage;
    if (!['mag','mag2','drone'].includes(id)) shots += r.uses;
  }
}
const mean = (a,fn) => a.reduce((s,v)=>s+fn(v),0)/a.length;
const rows = weapons.filter(w => totals[w.id]).map(w => {
  const levels = totals[w.id];
  assert(levels.every(l => l.uses > 0));
  const rate = mean(levels,l=>l.hits/l.uses);
  // Trefferquote × Schaden je Treffer, pro KI-Stärke gleich gewichtet.
  const value = mean(levels,l=>l.hits ? (l.hits/l.uses)*(l.damage/l.hits) : 0);
  return {id:w.id, bonus:w.bonus, levels, rate, value, unit:w.price/w.qty};
});
// Potenzkurve der bezahlten Referenzartikel. Die Startmunition ist fast kostenlos.
const refs = rows.filter(r=>!r.bonus && r.value>0 && r.id!=='he75');
const x = r=>Math.log(r.value), y = r=>Math.log(r.unit);
const mx = mean(refs,x), my = mean(refs,y);
const slope = mean(refs,r=>(x(r)-mx)*(y(r)-my))/mean(refs,r=>(x(r)-mx)**2);
const mag = rows.find(r=>r.id==='mag');
for (const r of rows.filter(r=>r.bonus)) {
  const estimate = r.id==='drone' ? mag.unit*r.rate/mag.rate : Math.exp(my+slope*(x(r)-mx));
  r.proposed = Math.round(estimate/100)*100;
}
console.log(JSON.stringify({games:games.length,rounds:games.length*5,shots,
  gamesByLevel:[1,2,3].map(l=>games.filter(g=>g.level===l).length),
  referenceIds:refs.map(r=>r.id),factor:Math.exp(my-slope*mx),slope,rows},null,2));
