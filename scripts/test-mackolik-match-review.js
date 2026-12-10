"use strict";
const assert=require("node:assert/strict");
const normalize=value=>String(value||"").toLocaleLowerCase("tr-TR").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/ı/g,"i").replace(/[^a-z0-9]/g,"");
function sameFixture(a,b){if(!a||!b||String(a.leagueSlug||"")!==String(b.leagueSlug||""))return false;if(normalize(a.home)!==normalize(b.home)||normalize(a.away)!==normalize(b.away))return false;const x=Date.parse(a.date||""),y=Date.parse(b.date||"");return Number.isFinite(x)&&Number.isFinite(y)&&Math.abs(x-y)<=300000;}
const base={leagueSlug:"tur.1",home:"Beşiktaş",away:"Galatasaray",date:"2026-12-10T18:00:00Z"};
assert.equal(sameFixture(base,{...base,home:"Besiktas"}),true);
assert.equal(sameFixture(base,{...base,away:"Beşiktaş",home:"Galatasaray"}),false);
assert.equal(sameFixture(base,{...base,leagueSlug:"uefa.champions"}),false);
assert.equal(sameFixture(base,{...base,date:"2026-12-10T18:06:00Z"}),false);
assert.equal(sameFixture(base,{...base,date:"not-a-date"}),false);
console.log("OK: Maçkolik fixture identity strict matching tests passed.");
