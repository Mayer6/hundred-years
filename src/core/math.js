'use strict';
// Small mesh builder and renderer. One world unit equals one metre.
const PI=Math.PI, TAU=PI*2, {sin,cos,hypot,floor,abs,min,max}=Math, clamp=(x,a,b)=>max(a,min(b,x));
function hash(a,b=0){let v=Math.imul(a,19349663)^Math.imul(b,73856093);v=Math.imul(v^(v>>>16),0x45d9f3b);return (v^(v>>>16))>>>0}
const vec=(a,b)=>a.map((x,i)=>x-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>{let l=hypot(...a)||1;return a.map(v=>v/l)};
function rng(n) { return ()=>((n=Math.imul(1664525,n)+1013904223>>>0)/4294967296) }
