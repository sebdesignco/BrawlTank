// node tools/simulate_depot.cjs 1000 > results.json
const fs = require('node:fs');
const {Worker, isMainThread, workerData, parentPort} = require('node:worker_threads');
const count = Number(process.argv[2] || 1000);
if (!Number.isSafeInteger(count) || count < 1) throw Error('Positive Anzahl erforderlich');
if (isMainThread) {
  const size = Math.min(count, 5);
  const runs = Array.from({length:size}, (_,i) => new Promise((resolve,reject) => {
    new Worker(__filename,{workerData:{i,size,count},argv:process.argv.slice(2)}).on('message',resolve).on('error',reject);
  }));
  Promise.all(runs).then(parts => {
    const games = parts.flat().sort((a,b) => a.seed-b.seed);
    if (games.length !== count) throw Error('Unvollständige Simulation');
    console.log(JSON.stringify(games));
  });
} else {
  const source = ['sprites','data','gfx','game','extras'].map(n =>
    fs.readFileSync(__dirname+'/../Game/js/'+n+'.js','utf8')).join('\n');
  const run = Function('window','document',source+'\nreturn ('+simulate.toString()+')')({}, {createElement() {return {}}});
  const games = [];
  for(let i=workerData.i;i<workerData.count;i+=workerData.size) {
    games.push(run(i));
    if(workerData.i===0 && games.length%20===0) console.error(games.length*workerData.size,'/ ',workerData.count);
  }
  parentPort.postMessage(games);
}

function simulate(index) {
  // Standardmäßig den Messlauf vor der Preisänderung wiederholen.
  if (!process.argv.includes('--current')) {
    const baseline = {bunker:2500,katjuscha:4500,hail2:10500,airstrike:7500,drone:6000};
    for (const [id,price] of Object.entries(baseline)) WEAPONS[id].price=price;
  }
  const seed = 2140001 + index, level = 1 + index%3;
  Math.random = seeded(seed);
  const stats = {}, row = id => stats[id] ||= {uses:0, hits:0, damage:0};
  let shot;
  const noop = () => {};
  // Nur Ausgabe, Speicherung und Partikel entfallen.
  const ui = {speed:2, onTurn:noop, onFire:noop, onRoundStart:noop};
  const sound = new Proxy({dronegun(){row('drone').hits++;}}, {get:(obj,key)=>obj[key] || noop});
  Object.assign(globalThis,{UI:ui, SFX:sound, haptic:noop, fmt:String});
  snapCamera = updateCamera = addP = updateParticles = floatText = noop;
  X.saveTurn = X.record = X.clearSave = noop;
  S.themeSeed = Math.floor(Math.random()*5);
  const teams = process.argv.includes('--teams');
  const sides = ['ABAB','ABABAB','ABBB'][index%3];
  newMatch({rounds:5,money:teams ? 50000 : 100000,theme:'random',wind:0,walls:0,sync:teams ? index%2 : 0,trace:1,weather:0,events:0,
    players:TANKS.slice(0,teams ? sides.length : 4).map((model,i)=>({team:teams ? sides[i] : null,name:'KI'+i,ai:level,personality:process.argv.includes('--current')?'random':null,model:model.id,color:COLORS[i].hex}))},true);
  const onShot = X.onShot, onDamage = X.onDamage, originalEquip = equip, originalDeflect = deflectByMagnet;
  X.onShot = function(p) {
    shot = {owner:p, row:row(p.weapon), hit:false};
    shot.row.uses++;
    onShot.call(this,p);
  };
  X.onDamage = function(t,amount,owner) {
    if (shot && owner===shot.owner && owner!==t && amount>0) {
      if (!shot.hit) shot.row.hits++;
      shot.hit=true;
      shot.row.damage+=amount;
    }
    onDamage.call(this,t,amount,owner);
  };
  equip = (p,id) => {
    const used=originalEquip(p,id);
    if(used && ['drone','mag','mag2'].includes(id)) row(id).uses++;
    return used;
  };
  deflectByMagnet = p => {
    const before = p.bouncedBy?.size || 0;
    originalDeflect(p);
    if (p.bouncedBy?.size > before) {
      const t = Array.from(p.bouncedBy).at(-1);
      row(t.magMax===1?'mag':'mag2').hits++;
    }
  };
  try {
    for(let i=0;i<5;i++) {
      shot=null;
      S.players.forEach(aiShop);
      startRound();
      if (teams) {
        const [p,q] = S.players.filter(p => p.team === 'B');
        const hp = p.hp;
        damage(p,100,q);
        if (p.hp !== hp) throw Error('Teamschaden');
      }
      let ticks=0;
      while(S.phase!=='roundEnd') {
        if(++ticks>300000) throw Error('Timeout '+seed+' Runde '+S.round);
        update(1/60);
      }
      if (teams) {
        if (new Set(S.players.filter(p=>p.alive).map(p=>p.team)).size>1) throw Error('Vorzeitiger Abbruch');
        for (const p of S.players) {
          if (S.players.some(q=>allied(p,q) && p.wins!==q.wins)) throw Error('Teamsiege');
          const stats = Object.values(p.weaponStats || {});
          if (stats.some(s=>s.hits>s.shots) || stats.reduce((sum,s)=>sum+s.damage,0)!==p.dmgTotal) throw Error('Waffenstatistik');
        }
        teamResult();
      }
    }
    return {seed,level,rounds:S.round,stats};
  } finally {
    X.onShot=onShot; X.onDamage=onDamage; equip=originalEquip; deflectByMagnet=originalDeflect;
  }
}
