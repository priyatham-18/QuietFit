/* Export aggregate hourly occupancy (no member IDs or personal records).
   Run from backend with DB env configured: node ml/export-attendance.js > ../ml/attendance.csv
   Excludes the current partial day and the first (potentially partial) recorded day.
*/
process.env.DOTENV_CONFIG_QUIET="true";
const db=require("../config/db");
const zone=process.env.QUIETFIT_GYM_TZ||"Asia/Kolkata";
const fmt=new Intl.DateTimeFormat("en-CA",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23"});
const time=t=>{if(t instanceof Date)return +t;const str=String(t);return Date.parse(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(str)?str.replace(" ","T")+"Z":str);};
const label=ms=>{const p=Object.fromEntries(fmt.formatToParts(new Date(ms)).map(x=>[x.type,x.value]));return {date:`${p.year}-${p.month}-${p.day}`,hour:+p.hour};};
async function run(){
  const q=db.promise();
  const [[capacity]]=await q.query("SELECT max_capacity FROM gym_capacity ORDER BY id DESC LIMIT 1");
  if(!capacity||Number(capacity.max_capacity)<=0)throw Error("Capacity unavailable");
  const [rows]=await q.query("SELECT check_in, check_out FROM attendance WHERE check_out IS NOT NULL ORDER BY check_in ASC");
  const intervals=rows.map(r=>[time(r.check_in),time(r.check_out)]).filter(([a,b])=>Number.isFinite(a)&&Number.isFinite(b)&&b>a);
  if(!intervals.length)throw Error("No completed visits");
  // Convert each sample time to gym-local date/hour. Sample each hour at :00 local.
  // Using recorded completed visits only; adjust for missing check-outs before training.
  const first=intervals.reduce((min,i)=>Math.min(min,i[0]),Infinity),now=Date.now(),startDate=label(first).date,endDate=label(now).date;
  const aggregates=new Map();
  const localOffset=ms=>{
    const parts=Object.fromEntries(new Intl.DateTimeFormat("en-US",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date(ms)).map(x=>[x.type,x.value]));
    return Date.UTC(+parts.year,+parts.month-1,+parts.day,+parts.hour,+parts.minute)-Math.floor(ms/60000)*60000;
  };
  for(let ms=Math.floor(first/3600000)*3600000;ms<now;ms+=3600000){
    const local=ms+localOffset(ms);const desired=ms-(local%3600000+3600000)%3600000;
    const {date,hour}=label(desired);if(date===startDate||date===endDate)continue;
    const active=intervals.reduce((n,[a,b])=>n+(a<=desired&&b>desired?1:0),0);
    const key=date+","+hour;aggregates.set(key,Math.min(100,100*active/Number(capacity.max_capacity)));
  }
  if(new Set([...aggregates.keys()].map(k=>k.split(",")[0])).size<14)throw Error("Need at least 14 complete historical days");
  console.log("date,hour,occupancy_pct");for(const [k,v] of aggregates)console.log(k+","+v.toFixed(3));
}
run().then(()=>process.exit(0)).catch(e=>{console.error(e.message);process.exit(1);});
