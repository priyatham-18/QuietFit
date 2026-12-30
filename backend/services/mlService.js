"use strict";
const artifact = require("../ml/model.json");
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function vectorize(text,vocab) {
  const counts={};for(const term of String(text).toLowerCase().match(/[a-z0-9]+/g)||[]) {
    if(!Object.hasOwn(vocab,term))continue;const [i,idf]=vocab[term];counts[i]=(counts[i]||0)+idf;
  }
  const norm=Math.hypot(...Object.values(counts))||1;
  return Object.fromEntries(Object.entries(counts).map(([i,v])=>[i,v/norm]));
}
function similarity(a,b){return Object.entries(a).reduce((sum,[i,v])=>sum+v*(b[i]||0),0);}
function forecast(day,hour){
  const features=[day,hour];
  const predictions=artifact.occupancy.trees.map(tree=>{
    let i=0;while(tree[i][0]>=0){const [feature,threshold,left,right]=tree[i];i=features[feature]<=threshold?left:right;}return tree[i][4];
  });
  return Math.round(clamp(predictions.reduce((a,b)=>a+b,0)/predictions.length,0,100));
}
function forecastDay(day){return Array.from({length:24},(_,hour)=>({hour,occupancy:forecast(day,hour)}));}
function retrieve(question){
  const {vocab,docs}=artifact.retrieval,q=vectorize(question,vocab);
  return docs.map(({vector,...doc})=>({...doc,score:similarity(q,vector)})).filter(d=>d.score>=.10).sort((a,b)=>b.score-a.score).slice(0,3);
}
function answer(question){
  const sources=retrieve(question);
  return {sources,answer:sources.length?sources.map(s=>s.body).join("\n\n"):"I couldn't find a reliable match in QuietFit's knowledge base. Try asking about a specific muscle, exercise, recovery, nutrition, or gym visits.",mode:"Retrieval-only (TF-IDF cosine similarity)"};
}
function recommendations({group="All",equipment="Any",level="beginner",goal="general fitness",completed=[]}={}){
  const {vocab,items}=artifact.recommendations;
  const known=new Set(completed.map(Number));const goalTerms=goal==="strength"?"compound compound":goal==="muscle gain"?"compound isolation":"compound";
  const history=items.filter(i=>known.has(i.id));const untrained=Object.fromEntries(items.map(i=>[i.muscle,0]));
  for(const item of history)untrained[item.muscle]=(untrained[item.muscle]||0)+1;
  const q=vectorize(group+" "+equipment+" "+level+" "+goalTerms,vocab);
  const ranked=items.filter(i=>(group==="All"||i.group===group)&&(equipment==="Any"||i.equipment===equipment)&&(level!=="beginner"||i.level==="beginner"))
    .map(({vector,...i})=>({...i,score:similarity(q,vector),rank:similarity(q,vector)+(known.has(i.id)?-.12:0)-.012*(untrained[i.muscle]||0)}))
    .sort((a,b)=>b.rank-a.rank||a.id-b.id);
  const seen=new Set(),first=[],extra=[];for(const item of ranked){if(!seen.has(item.muscle)){seen.add(item.muscle);first.push(item);}else extra.push(item);}
  return [...first,...extra].slice(0,6).map(({rank,...item})=>({...item,score:Math.round(item.score*100),reason:known.has(item.id)?"Previously completed; matches your preferences":"Matches your selected preferences; prioritizes exercise variety"}));
}
function plan(input){
  const days=Number(input.days)||3;
  const split=days===2?["All","All"]:days===3?["Push","Pull","Legs"]:days===4?["Push","Pull","Legs","Core"]:["Push","Pull","Legs","Core","All"];
  return split.map((group,index)=>({day:index+1,group,exercises:recommendations({...input,group}).slice(0,4)}));
}
function trend(records){
  const byDate=new Map();
  for(const r of records){if(r.workout_score===null||r.workout_score===undefined)continue;const date=new Date(r.recorded_at),score=Number(r.workout_score);if(!Number.isFinite(date.valueOf())||!Number.isFinite(score)||score<0||score>100)continue;const key=date.toISOString().slice(0,10);const values=byDate.get(key)||[];values.push(score);byDate.set(key,values);}
  const points=[...byDate].sort(([a],[b])=>a.localeCompare(b)).map(([date,values])=>({date,score:values.reduce((a,b)=>a+b,0)/values.length}));
  if(points.length<3)return {points,message:"Log workout scores on at least three different days to calculate a trend."};
  const start=Date.parse(points[0].date),x=points.map(p=>(Date.parse(p.date)-start)/864e5),y=points.map(p=>p.score),mean=a=>a.reduce((s,v)=>s+v,0)/a.length,mx=mean(x),my=mean(y);
  const slope=x.reduce((s,v,i)=>s+(v-mx)*(y[i]-my),0)/x.reduce((s,v)=>s+(v-mx)**2,0),intercept=my-slope*mx;
  const ssRes=y.reduce((s,v,i)=>s+(v-(intercept+slope*x[i]))**2,0),ssTot=y.reduce((s,v)=>s+(v-my)**2,0);
  return {points,algorithm:"Ordinary least squares linear regression",weeklyChange:Number((slope*7).toFixed(2)),nextWeek:Number(clamp(intercept+slope*(x.at(-1)+7),0,100).toFixed(1)),r2:ssTot?Number((1-ssRes/ssTot).toFixed(3)):null,message:"Descriptive score trend; not a medical or guaranteed performance prediction."};
}
function metrics(){const {trees,...model}=artifact.occupancy;return {...model,knowledgeChunks:artifact.retrieval.docs.length,exerciseCount:artifact.recommendations.items.length,modelVersion:artifact.version};}
module.exports={forecast,forecastDay,retrieve,answer,recommendations,plan,trend,metrics};
