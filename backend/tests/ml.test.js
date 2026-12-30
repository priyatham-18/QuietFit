const test=require("node:test"),assert=require("node:assert/strict");
const ml=require("../services/mlService");
test("trained random forest has 24 bounded predictions and held-out metrics",()=>{
  const m=ml.metrics();assert.equal(m.algorithm,"Random Forest Regressor");assert.ok(m.trainRows>0&&m.testRows>0);assert.ok(m.mae>=0&&m.rmse>=m.mae);
  for(let d=0;d<7;d++){const values=ml.forecastDay(d);assert.equal(values.length,24);assert.ok(values.every(v=>v.occupancy>=0&&v.occupancy<=100));}
  assert.ok(ml.forecast(0,18)>ml.forecast(0,3));
});
test("TF-IDF retrieval returns relevant sources and abstains on unknown words",()=>{
  const result=ml.answer("vegetarian protein paneer dal");assert.ok(result.sources.some(s=>s.id==="vegetarian"||s.id==="nutrition"));assert.match(result.answer,/paneer|dal/);
  assert.equal(ml.retrieve("zzzxxyy qqqqqqqqq").length,0);
});
test("exercise recommendations respect equipment and group constraints",()=>{
  const list=ml.recommendations({group:"Push",level:"beginner",equipment:"Bodyweight"});assert.ok(list.length);assert.ok(list.every(i=>i.equipment==="Bodyweight"&&i.group==="Push"));
  assert.equal(ml.plan({days:4,level:"beginner"}).length,4);
});
test("progress trend uses only distinct days and estimates linear score trend",()=>{
  const records=[{recorded_at:"2026-12-01",workout_score:50},{recorded_at:"2026-12-08",workout_score:60},{recorded_at:"2026-12-15",workout_score:70}];
  const t=ml.trend(records);assert.equal(t.nextWeek,80);assert.equal(t.weeklyChange,10);assert.equal(t.r2,1);
  assert.equal(ml.trend(records.slice(0,2)).nextWeek,undefined);
});
