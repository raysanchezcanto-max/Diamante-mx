const assert=require("node:assert/strict");
const fs=require("node:fs");
const {filterMovementRows,defaultMovementFilter,movementFilterGroups}=require("../lib/movementHistoryFilters.ts");
const row=(date,label,search,groups)=>({date,label,search,groups});
const rows=[
 row("2026-11-23","Cuerpo técnico · Nombramiento","Yadier Molina",["staff"]),
 row("2026-11-19","Traspaso o derechos","Andretty Cordero Medina · Leones",["players"]),
 row("2025-12-18","Movimientos mixtos · Jugadores y cuerpo técnico","Chris Coste; José García",["players","staff"]),
 row("2025-12-18","Actualización de plantilla","Registro oficial",["unknown"]),
 row("2026-11-19","LIBERACIÓN REGISTRADA","José A. Ferrer",["players"]),
];
const find=(changes)=>filterMovementRows(rows,{...defaultMovementFilter,...changes});
assert.equal(find({query:"jose garcia"}).length,1);
assert.equal(find({query:"FERRER jose"}).length,1);
assert.equal(find({query:"yadier"}).length,1);
assert.equal(find({query:"no existe"}).length,0);
assert.equal(find({year:"2025",group:"staff"}).length,1);
assert.equal(find({group:"players"}).length,3);
assert.equal(find({group:"staff"}).length,2);
assert.equal(find({group:"unknown"}).length,1);
assert.equal(find({label:"LIBERACIÓN REGISTRADA"}).length,1);
assert.equal(find({order:"oldest"})[0],rows[2]);
assert.equal(find({})[0],rows[0]);
assert.equal(rows[4].search,"José A. Ferrer");
assert.deepEqual(movementFilterGroups("LMP","Movimientos mixtos · Jugadores y cuerpo técnico"),["players","staff"]);
assert.deepEqual(movementFilterGroups("LMB","Cuerpo técnico · Nombramiento oficial"),["staff"]);
assert.deepEqual(movementFilterGroups("MLB","Movimiento de plantilla"),["unknown"]);
assert.deepEqual(movementFilterGroups("MLB","Movimiento de plantilla",false,"Persona"),["players"]);
assert.deepEqual(movementFilterGroups("LMB","Traspaso o derechos"),["players"]);
assert.deepEqual(movementFilterGroups("LMP","Actualización de plantilla"),["unknown"]);
for(const path of ["app/equipos/mlb/[id]/page.tsx","app/equipos/lmb/[slug]/page.tsx","app/equipos/lmb/algodoneros/page.tsx","components/LmpMovementTimeline.tsx"]){
 const source=fs.readFileSync(path,"utf8");
 assert.ok(source.includes("<MovementHistoryFilters items="),path);
 assert.ok(source.includes("className=\"clubMovementItem\""),path);
}
for(const path of ["components/LmpDirectoryClubProfile.tsx","app/equipos/lmp/algodoneros/page.tsx"])assert.ok(fs.readFileSync(path,"utf8").includes("<LmpMovementTimeline "),path);
console.log("Movement history filters: regression checks passed");
