"use strict";
const assert=require("node:assert/strict");
const {isMackolik,merge}=require("./separate-mackolik-archive.js");
assert.equal(isMackolik({sourceProvider:"Maçkolik"}),true);
assert.equal(isMackolik({sourceProviders:["Maçkolik","BSD"]}),true);
assert.equal(isMackolik({sourceProvider:"BSD"}),false);
assert.equal(isMackolik({sourceProvider:"unknown"}),false);
const rows=merge([{id:"m1",date:"2026-12-01",home:"A",away:"B",statistics:{available:true,corners:4}}],
 [{id:"m1",date:"2026-12-01",home:"A",away:"B",sourceProvider:"Maçkolik",statistics:{available:false}}]);
assert.equal(rows.length,1,"Duplicate Maçkolik match should be merged.");
assert.equal(rows[0].sourceProvider,"Maçkolik");
assert.equal(rows[0].statistics.available,true,"Existing richer statistics should be preserved.");
assert.equal(rows[0].fixtureSource,"Maçkolik");
console.log("Maçkolik / BSD archive separation tests passed.");
