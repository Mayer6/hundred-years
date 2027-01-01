'use strict';
const assert=require('node:assert/strict'),C=require('../server/live-clock.cjs');
let c=C.initial(100000);let a=C.tick(c,100250);assert.equal(a.seconds,0);assert.equal(a.clock.carryMs,250);a=C.tick(a.clock,101100);assert.equal(a.seconds,1);assert.equal(a.clock.carryMs,100);
const late=C.tick(a.clock,99000);assert.equal(late.seconds,0);assert.equal(late.clock.anchorMs,101100);assert.equal(late.clock.carryMs,100);assert.equal(C.tick(late.clock,102000).seconds,1);
assert(!C.move(c,100000,0.01).allowed);let m=C.move(c,100220,.8);assert(m.allowed);assert(!C.move(m.clock,100220,.8).allowed);assert(C.move(m.clock,100440,.8).allowed);assert(!C.move(m.clock,100000,0.1).allowed);assert(!C.move(m.clock,1000000,2).allowed);assert(C.move(m.clock,1000000,1.8).allowed);assert.strictEqual(C.move(m.clock,100221,0).clock,m.clock);
assert.equal(C.finishing({dead:false,day:20},36000),0);assert.equal(C.finishing({dead:true,day:12000},36000),24000);assert.equal(C.finishing({dead:true,day:36000},36000),0);
console.log('PASS server-owned clock, milliseconds, rollback rejection, bounded movement, no idle credit and dead-only final calculation.');
