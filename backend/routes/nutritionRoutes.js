const express=require("express");
const protect=require("../middleware/authMiddleware");
const db=require("../config/db");
const schema=require("../config/nutritionSchema");
const {InputError,dayKey,shiftDay,cleanEntry,cleanPreference,summarize}=require("../services/nutritionService");
const router=express.Router();router.use(protect);
let initialized;
async function ensureTables(){
  if(!initialized)initialized=(async()=>{
    const q=db.promise();
    try{
      await q.query("SELECT id,member_id,day_key,kind FROM nutrition_entries LIMIT 0");
      await q.query("SELECT member_id,weight_kg,reference_kind FROM nutrition_preferences LIMIT 0");
    }catch(error){
      // Only attempt additive DDL for missing tables, never reset existing data.
      if(error.code!=="ER_NO_SUCH_TABLE"&&!(error.code==="SQLITE_ERROR"&&/no such table/i.test(error.message)))throw error;
      for(const sql of (db.mode==="mysql"?schema.mysql:schema.sqlite))await q.query(sql);
    }
  })().catch(error=>{initialized=undefined;throw error;});
  return initialized;
}
function route(fn){return async(req,res)=>{
  try{await ensureTables();await fn(req,res,db.promise());}
  catch(error){if(error instanceof InputError)return res.status(400).json({message:error.message});
    console.error("Nutrition API:",error.code||error.name);res.status(503).json({message:"Nutrition storage is temporarily unavailable. Please try again."});}
};}
const cols=["day_key","kind","meal","food_name","grams","calories","protein","fiber","carbs","fat","water_ml","source"];
const select="SELECT id, "+cols.join(", ")+", created_at FROM nutrition_entries";
async function memberDay(q,id,date){
  const [entries]=await q.query(select+" WHERE member_id=? AND day_key=? ORDER BY id DESC",[id,date]);
  return {date,entries,totals:summarize(entries)};
}
router.get("/day",route(async(req,res,q)=>{
  const day=dayKey(req.query.date),id=req.user.id;
  const [preferences]=await q.query("SELECT weight_kg,reference_kind FROM nutrition_preferences WHERE member_id=?",[id]);
  const [weights]=await q.query("SELECT weight FROM progress WHERE member_id=? AND weight IS NOT NULL ORDER BY recorded_at DESC,id DESC LIMIT 1",[id]);
  res.json({...await memberDay(q,id,day),preferences:preferences[0]||null,latest_weight:weights[0]?.weight??null});
}));
router.get("/history",route(async(req,res,q)=>{
  const end=dayKey(req.query.end),start=shiftDay(end,-6);
  const [entries]=await q.query(select+" WHERE member_id=? AND day_key BETWEEN ? AND ? ORDER BY day_key,id",[req.user.id,start,end]);
  res.json({days:Array.from({length:7},(_,i)=>{const date=shiftDay(start,i);return {date,...summarize(entries.filter(e=>e.day_key===date))};})});
}));
router.post("/entries",route(async(req,res,q)=>{
  const data=cleanEntry(req.body),id=req.user.id;
  const [result]=await q.query("INSERT INTO nutrition_entries (member_id,"+cols.join(",")+") VALUES ("+Array(cols.length+1).fill("?").join(",")+")",[id,...cols.map(k=>data[k])]);
  res.status(201).json({id:result.insertId,...await memberDay(q,id,data.day_key)});
}));
router.put("/entries/:id",route(async(req,res,q)=>{
  const id=Number(req.params.id);if(!Number.isSafeInteger(id)||id<=0)throw new InputError("Invalid entry.");
  const data=cleanEntry(req.body);
  const [existing]=await q.query("SELECT id FROM nutrition_entries WHERE id=? AND member_id=?",[id,req.user.id]);
  if(!existing.length)return res.status(404).json({message:"Entry not found."});
  await q.query("UPDATE nutrition_entries SET "+cols.map(k=>k+"=?").join(",")+" WHERE id=? AND member_id=?",[...cols.map(k=>data[k]),id,req.user.id]);
  res.json(await memberDay(q,req.user.id,data.day_key));
}));
router.delete("/entries/:id",route(async(req,res,q)=>{
  const id=Number(req.params.id);if(!Number.isSafeInteger(id)||id<=0)throw new InputError("Invalid entry.");
  const [deleted]=await q.query("DELETE FROM nutrition_entries WHERE id=? AND member_id=?",[id,req.user.id]);
  if(!deleted.affectedRows)return res.status(404).json({message:"Entry not found."});res.json({deleted:true});
}));
router.put("/preferences",route(async(req,res,q)=>{
  const p=cleanPreference(req.body);
  const sql=db.mode==="mysql"?"INSERT INTO nutrition_preferences(member_id,weight_kg,reference_kind) VALUES (?,?,?) ON DUPLICATE KEY UPDATE weight_kg=VALUES(weight_kg),reference_kind=VALUES(reference_kind),updated_at=CURRENT_TIMESTAMP":"INSERT INTO nutrition_preferences(member_id,weight_kg,reference_kind) VALUES (?,?,?) ON CONFLICT(member_id) DO UPDATE SET weight_kg=excluded.weight_kg,reference_kind=excluded.reference_kind,updated_at=CURRENT_TIMESTAMP";
  await q.query(sql,[req.user.id,p.weight_kg,p.reference_kind]);res.json({preferences:p});
}));
router.delete("/preferences",route(async(req,res,q)=>{await q.query("DELETE FROM nutrition_preferences WHERE member_id=?",[req.user.id]);res.json({deleted:true});}));
module.exports=router;
