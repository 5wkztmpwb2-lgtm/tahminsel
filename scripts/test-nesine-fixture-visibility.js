"use strict";
const assert=require("node:assert/strict");
const {hasRealNesineOdds,annotateNesineAvailability}=require("./nesine-fixture-visibility");
const odds=[
 {sourceProvider:"BSD",home:"Home",away:"Away",kickoff:"2026-12-03T18:00:00Z",bookmakers:[{key:"bsd",markets:[{outcomes:[{price:1.8}]}]}]},
 {sourceProvider:"Nesine",home:"Galatasaray",away:"Fenerbahçe",kickoff:"2026-12-03T18:00:00Z",updatedAt:"2026-12-03T17:00:00Z",bookmakers:[{key:"nesine",markets:[{outcomes:[{name:"1",price:1.95}]}]}]},
 {sourceProvider:"Nesine",home:"Trabzonspor",away:"Beşiktaş",kickoff:"2026-12-03T20:00:00Z",bookmakers:[{key:"nesine",markets:[{outcomes:[{name:"1",price:null}]}]}]}
];
assert.equal(hasRealNesineOdds(odds[0]),false,"BSD oranı tek başına yeterli olmamalı");
assert.equal(hasRealNesineOdds(odds[1]),true,"Nesine gerçek fiyatı kabul edilmeli");
assert.equal(hasRealNesineOdds(odds[2]),false,"Fiyatı olmayan pazar açık sayılmamalı");
const matches=[
 {id:"a",home:"Galatasaray",away:"Fenerbahçe",date:"2026-12-03T18:02:00Z"},
 {id:"b",home:"Trabzonspor",away:"Beşiktaş",date:"2026-12-03T20:00:00Z"},
 {id:"c",home:"Home",away:"Away",date:"2026-12-03T18:00:00Z"}
];
const result=annotateNesineAvailability(matches,odds);
assert.deepEqual(result.map(x=>x.nesineOddsOpen),[true,false,false]);
assert.equal(result[0].nesineOddsUpdatedAt,"2026-12-03T17:00:00Z");
console.log("Nesine fixture visibility tests: PASS");
