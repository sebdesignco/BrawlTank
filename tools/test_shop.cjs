// Kleine DOM-Attrappen für die Depotlogik, ohne Browser oder externe Pakete.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
class Element {
  children = [];
  parts = {};
  classList = {
    toggle: (k,v) => { this[k] = v; },
    contains: k => !!this[k]
  };
  set textContent(s) { this.children = []; this.text = s; }
  append(el) { this.children.push(el); }
  prepend(el) { this.children.unshift(el); }
  replaceChildren(...els) { this.children = els; }
  setAttribute(k,v) { this[k] = v; }
  getAttribute(k) { return this[k]; }
  scrollIntoView() { assert(!this.hidden); }
  querySelector(k) {
    if(k === '.offer:not(.hidden)') return this.children.find(el=>el.className==='card offer' && !el.hidden);
    if(k === '.shopEmpty') return this.children.at(-1);
    return this.parts[k] ||= new Element();
  }
}
const els = {};
const doc = {createElement:()=>new Element(),getElementById:id=>els[id] ||= new Element()};
doc.getElementById('shAttack')['aria-controls']='shGrid';
doc.getElementById('shDefense')['aria-controls']='shDefenseGrid';
doc.getElementById('shInventory')['aria-controls']='shInventoryGrid';
const noop = ()=>{};
const context = vm.createContext({document:doc,window:{addEventListener:noop},assert,
  drawIcon:noop,haptic:noop,SFX:{click:noop,buy:noop}});
for(const file of ['data','game','ui']) {
  vm.runInContext(fs.readFileSync(__dirname+'/../Game/js/'+file+'.js','utf8'),context);
}
vm.runInContext(`
UI.cfg=UI.defaults();
assert.equal(UI.cfg.money,50000);
UI.cfg.v=4; UI.cfg.money=100000;
UI.cleanCfg(); assert.equal(UI.cfg.money,50000);
UI.cfg.money=100000; UI.cleanCfg(); assert.equal(UI.cfg.money,100000);
const p=UI.shopPlayer={money:50000,inv:{},name:'Test'};
UI.shopLog=[];
UI.renderShop();
const offer=id=>UI.shopCards.find(o=>o.items.includes(WEAPONS[id]));
const action=id=>offer(id).card.querySelector('.purchase');
const tier=(id,i)=>offer(id).card.querySelector('.tiers').children[i];
for(const money of new Set(WEAPON_LIST.flatMap(w=>[w.price,w.price-1]))) {
  p.money=money; UI.refreshShop();
  for(const {card,items} of UI.shopCards) {
    assert.equal(card.hidden,items.every(w=>w.price>money));
    if(card.hidden) continue;
    if(items[0].tier) items.forEach((w,i)=>assert.equal(tier(w.id,i).hidden,w.price>money));
    assert(items.some(w=>w.price<=money && action(w.id)['aria-label'].includes(w.name)));
  }
}
p.money=2500; UI.renderShop();
assert(tier('mole',0).hidden && !tier('mole',1).hidden);
action('mole').onclick();
assert.equal(p.money,0);
assert(UI.shopCards.every(o=>o.card.hidden));
assert(!$('shGrid').querySelector('.shopEmpty').hidden);
UI.shopSection('defense'); UI.undoBuy();
assert.equal(p.money,2500); assert(!$('shGrid').hidden);
p.money=50000; UI.renderShop();
tier('mag2',1).onclick(); action('mag2').onclick();
assert.equal(p.money,10000);
UI.shopSection('inventory');
const stock = $('shInventoryGrid').children[0];
assert.equal(stock.querySelector('.tiers').children.length,1);
assert.equal(stock.querySelector('.nm').text,WEAPONS.mag2.name.toUpperCase());
assert(stock.querySelector('.purchase').hidden);
assert.equal(stock.querySelector('.purchase').onclick,undefined);
assert(UI.weaponValues(WEAPONS.hail2).includes('10 × 24 m'));
assert(tier('mag2',1).hidden && !tier('mag',0).hidden);
assert.equal(tier('mag',0)['aria-pressed'],'true');
UI.undoBuy();
assert.equal(tier('mag2',1)['aria-pressed'],'true');
assert(!tier('mag2',1).hidden && !$('shDefenseGrid').hidden);
assert.equal(p.money,50000);
`,context);
console.log('Startkapital, alle Preisgrenzen, Stufenwechsel und Rückgaben OK');
