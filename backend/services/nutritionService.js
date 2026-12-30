const NUTRIENTS=["calories","protein","fiber","carbs","fat"];
const MEALS=["Breakfast","Lunch","Dinner","Snack"];
const SOURCES=["reference","label","manual","photo"];
class InputError extends Error {}
function dayKey(value) {
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw new InputError("Choose a valid date.");
  const date=new Date(value+"T00:00:00Z");
  if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==value||value<"1900-01-01"||value>"2100-12-31")throw new InputError("Choose a valid date.");
  return value;
}
function shiftDay(value,offset){const d=new Date(dayKey(value)+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10);}
function numeric(value,name,min,max,nullable=false){
  if(nullable&&(value===null||value===undefined||value===""))return null;
  if(typeof value!=="number"||!Number.isFinite(value)||value<min||value>max)throw new InputError("Enter a valid "+name+".");
  return Math.round(value*100)/100;
}
function cleanEntry(body={}){
  const day=dayKey(body.date);
  if(body.kind==="water"){
    return {day_key:day,kind:"water",meal:"",food_name:"Water",grams:null,calories:null,protein:null,fiber:null,carbs:null,fat:null,water_ml:numeric(body.water_ml,"water amount",1,5000),source:"manual"};
  }
  if(body.kind!=="food")throw new InputError("Choose food or water.");
  const name=typeof body.food_name==="string"?body.food_name.trim():"";
  if(!name||name.length>160)throw new InputError("Enter a food name (up to 160 characters).");
  if(!MEALS.includes(body.meal))throw new InputError("Choose a meal.");
  const grams=numeric(body.grams,"portion weight",1,10000,true);
  const values={};
  for(const k of NUTRIENTS)values[k]=numeric(body[k],k,0,k==="calories"?100000:10000,true);
  if(NUTRIENTS.every(k=>values[k]===null))throw new InputError("Enter at least one known nutrient.");
  return {day_key:day,kind:"food",meal:body.meal,food_name:name,grams,...values,water_ml:null,source:SOURCES.includes(body.source)?body.source:"manual"};
}
function cleanPreference(body={}){
  if(!["adult","training"].includes(body.reference_kind)||body.adult!==true)throw new InputError("Confirm the adult protein reference and activity type.");
  return {weight_kg:numeric(body.weight_kg,"body weight in kg",20,400),reference_kind:body.reference_kind};
}
function summarize(entries){
  const totals={calories:0,protein:0,fiber:0,carbs:0,fat:0,water_ml:0,food_count:0,water_count:0,missing:{calories:0,protein:0,fiber:0,carbs:0,fat:0}};
  for(const e of entries){
    if(e.kind==="water"){totals.water_count++;totals.water_ml+=Number(e.water_ml)||0;continue;}
    if(e.kind!=="food")continue;
    totals.food_count++;
    for(const k of NUTRIENTS){if(e[k]===null||e[k]===undefined)totals.missing[k]++;else totals[k]+=Number(e[k])||0;}
  }
  for(const k of [...NUTRIENTS,"water_ml"])totals[k]=Math.round(totals[k]*100)/100;
  return totals;
}
module.exports={NUTRIENTS,MEALS,InputError,dayKey,shiftDay,cleanEntry,cleanPreference,summarize};
