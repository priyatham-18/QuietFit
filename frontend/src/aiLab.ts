import { api,getCachedUser } from "./api";
import { esc,icon } from "./ui";
import { startPose,stopPose } from "./poseCoach";
import "./ai-lab.css";

type Model={algorithm:string;source:string;trainRows:number;testRows:number;mae:number;rmse:number;r2:number;knowledgeChunks:number;exerciseCount:number};
type Forecast={forecast:{hour:number;occupancy:number}[];model:Model};
type Exercise={name:string;muscle:string;equipment:string;sets:number;reps:string;cue:string;reason:string;score:number};
type Plan={days:{day:number;group:string;exercises:Exercise[]}[]};
type Answer={answer:string;mode:string;sources:{title:string;score:number}[]};
type Trend={points:{date:string;score:number}[];weeklyChange?:number;nextWeek?:number;r2?:number;message:string};
const endpoint="/ai/lab";
const weekdays=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const currentDay=()=> (new Date().getDay()+6)%7;
const call=<T>(path:string,body?:object)=>api<T>(endpoint+path,body?{method:"POST",body:JSON.stringify(body)}:{},true);
const number=(v:number|undefined,d=1)=>Number.isFinite(v)?Number(v).toFixed(d):"—";
const options=(values:string[],selected?:string)=>values.map(v=>`<option ${v===selected?"selected":""}>${esc(v)}</option>`).join("");
function section(heading:string,sub:string,content:string,cls=""){
  return `<article class="card ai-panel ${cls}"><div class="ai-panel-head"><div><h2>${heading}</h2><p>${sub}</p></div></div>${content}</article>`;
}
export function renderAILab(){
  return `<section class="ai-intro"><div><div class="ai-eyebrow"><span class="dot"></span> Intelligent training</div><h1>AI <span>Studio</span></h1><p>Plan your workouts, understand gym patterns, and train with intelligent tools.</p></div><a href="#workouts" class="btn btn-primary">${icon("target")} Muscle explorer</a></section>
  <div class="ai-metrics" id="ai-metrics"><div class="card ai-stat"><span>Model</span><b>Random Forest</b><small>Occupancy predictions</small></div><div class="card ai-stat"><span>Model evaluation</span><b>Loading…</b><small>Held-out test set</small></div><div class="card ai-stat"><span>Knowledge base</span><b>Loading…</b><small>Searchable fitness information</small></div><div class="card ai-stat"><span>Exercise library</span><b>54</b><small>12 muscle groups</small></div></div>
  <div class="ai-grid">
    ${section("Gym occupancy forecast","Predict gym traffic by weekday with the trained model.",`<div class="ai-controls"><label>Weekday<select id="ai-day">${options(weekdays,weekdays[currentDay()])}</select></label><button class="btn btn-primary" type="button" data-ai-action="forecast">Predict</button></div><div id="ai-forecast" class="ai-result" aria-live="polite">Loading forecast…</div>`,"ai-wide")}
    ${section("Fitness assistant","Ask about workouts, technique, recovery or balanced meals.",`<form id="ai-chat"><label for="ai-question" class="ai-label">Your question</label><textarea id="ai-question" name="question" rows="3" maxlength="350" placeholder="What exercises train the chest?" required></textarea><div class="ai-suggestions"><button type="button" data-ai-question="What are some vegetarian protein meal ideas?">Vegetarian meal ideas</button><button type="button" data-ai-question="What exercises are good for pull day?">Pull day exercises</button></div><button class="btn btn-primary" type="submit">Ask QuietFit</button></form><div class="ai-result" id="ai-answer" aria-live="polite">Your answer will include relevant knowledge sources.</div>`)}
    ${section("Smart workout planner","Rank exercises using your preferences and completed workouts.",`<form id="ai-recommend"><div class="ai-form-grid"><label>Goal<select name="goal">${options(["general fitness","strength","muscle gain"])}</select></label><label>Training experience<select name="level">${options(["beginner","intermediate"])}</select></label><label>Day focus<select name="group">${options(["All","Push","Pull","Legs","Core"])}</select></label><label>Equipment<select name="equipment">${options(["Any","Bodyweight","Dumbbells","Dumbbell","Barbell","Machine","Cable","Band","EZ bar","Light dumbbells","Sliders"])}</select></label><label>Training days<select name="days">${options(["2","3","4","5"],"3")}</select></label></div><div class="ai-buttons"><button class="btn btn-primary" type="submit" name="mode" value="recommend">Find exercises</button><button class="btn btn-secondary" type="submit" name="mode" value="plan">Build weekly plan</button></div></form><div id="ai-recommendations" class="ai-result" aria-live="polite">Choose your preferences to generate recommendations.</div>`)}
    ${section("Camera exercise tracker","On-device pose estimation and repetition counting for two exercises.",`<div class="pose-stage"><video id="pose-video" playsinline muted></video><canvas id="pose-canvas"></canvas><div class="pose-count"><span>REPS</span><strong id="pose-count">0</strong></div></div><div class="ai-controls"><label>Exercise<select id="pose-exercise"><option value="squat">Bodyweight squat</option><option value="curl">Biceps curl</option></select></label><button class="btn btn-primary" data-ai-action="pose-start" type="button">Start camera</button><button class="btn btn-secondary" data-ai-action="pose-stop" type="button">Stop</button></div><p id="pose-status" class="tiny" aria-live="polite">Camera is off. Video stays on this device. Model files are downloaded on start.</p><p class="ai-note">Rep counts and joint angles are estimates, not professional form assessments. Stop if uncomfortable.</p>`)}
    ${section("Progress intelligence","Linear regression on your recorded workout scores.",`<div id="ai-trend" class="ai-result" aria-live="polite">Reviewing your progress records…</div><a class="btn btn-secondary" href="#progress">Record workout scores</a>`)}
  </div>`;
}
function result(id:string,html:string){const el=document.getElementById(id);if(el)el.innerHTML=html;}
function error(id:string,err:unknown){result(id,`<p class="ai-error">${esc(err instanceof Error?err.message:"Unable to connect.")}</p>`);}
async function showForecast(){
  const day=document.querySelector<HTMLSelectElement>("#ai-day")?.selectedIndex??currentDay();
  result("ai-forecast","Predicting occupancy…");
  try{const data=await call<Forecast>("/occupancy?day="+day);
    const useful=data.forecast.filter(h=>h.hour>=6&&h.hour<=22);
    const best=[...useful].sort((a,b)=>a.occupancy-b.occupancy).slice(0,3);
    const hour=(h:number)=>`${String(h).padStart(2,"0")}:00`;
    result("ai-forecast",`<div class="ai-forecast-meta"><div><span>Estimated quieter hours (06:00–22:00)</span><strong>${best.map(h=>hour(h.hour)).join(" · ")}</strong></div><span class="tag">${esc(data.model.source)}</span></div><div class="ai-chart" role="img" aria-label="Predicted occupancy by hour">${useful.map(h=>`<div class="ai-bar-wrap" title="${hour(h.hour)}: ${h.occupancy}%"><div class="ai-bar ${h.occupancy>65?"busy":""}" style="height:${Math.max(2,h.occupancy)}%"><span>${h.occupancy}%</span></div><small>${h.hour}</small></div>`).join("")}</div><p class="ai-note">Forecast estimates, not live capacity or confirmed opening hours. Check the live gym status before visiting. Training source: ${esc(data.model.source)}.</p>`);
  }catch(err){error("ai-forecast",err);}
}
async function showMetrics(){
  try{const m=await call<Model>("/model");
    result("ai-metrics",`<div class="card ai-stat"><span>Trained model</span><b>Random Forest</b><small>${m.trainRows} training samples</small></div><div class="card ai-stat"><span>Test MAE</span><b>${number(m.mae)} pts</b><small>R² ${number(m.r2,3)} · ${m.testRows} test rows</small></div><div class="card ai-stat"><span>Knowledge base</span><b>${m.knowledgeChunks}</b><small>Indexed fitness passages</small></div><div class="card ai-stat"><span>Exercise library</span><b>${m.exerciseCount}</b><small>Content-based ranking</small></div>`);
  }catch(err){error("ai-metrics",err);}
}
async function showTrend(){
  try{const t=await call<Trend>("/trend");
    result("ai-trend",`<div class="ai-trend-values"><div><span>Recorded days</span><b>${t.points.length}</b></div><div><span>Weekly trend</span><b>${number(t.weeklyChange)}${t.weeklyChange!==undefined?" pts":""}</b></div><div><span>Projected score</span><b>${number(t.nextWeek)}</b></div></div><p class="ai-note">${esc(t.message)}${t.r2!==undefined&&t.r2!==null?" R²: "+number(t.r2,3):""}</p>`);
  }catch(err){error("ai-trend",err);}
}
export function initAILab(){void showForecast();void showMetrics();void showTrend();}
function completed(){try{const ids=JSON.parse(localStorage.getItem("quietfit-muscle-completion-"+String(getCachedUser()?.id??"member"))||"[]");return Array.isArray(ids)?ids.filter(Number.isInteger):[];}catch{return[];}}
function exerciseCards(items:Exercise[]){return items.length?items.map(e=>`<div class="ai-exercise"><div><strong>${esc(e.name)}</strong><small>${esc(e.muscle)} · ${esc(e.equipment)} · ${e.sets} × ${esc(e.reps)}</small><p>${esc(e.cue)}</p></div><span class="tag">Match ${e.score}%</span></div>`).join(""):"<p>No matching exercises. Try another equipment option or experience level.</p>";}
document.addEventListener("submit",async e=>{
  const form=e.target as HTMLFormElement;if(!["ai-chat","ai-recommend"].includes(form.id))return;e.preventDefault();
  const submit=(e as SubmitEvent).submitter as HTMLButtonElement|null;
  const data=Object.fromEntries(new FormData(form));
  const buttons=[...form.querySelectorAll<HTMLButtonElement>("button[type=submit]")];buttons.forEach(b=>b.disabled=true);
  if(form.id==="ai-chat"){
    result("ai-answer","Finding relevant knowledge…");
    try{const a=await call<Answer>("/ask",{question:data.question});
      result("ai-answer",`<span class="tag">${esc(a.mode)}</span><p class="ai-answer-text">${esc(a.answer)}</p>${a.sources.length?`<div class="ai-source-list"><strong>Knowledge sources</strong>${a.sources.map(s=>`<span>${esc(s.title)} · ${Math.round(s.score*100)}% similarity</span>`).join("")}</div>`:""}`);
    }catch(err){error("ai-answer",err);}
  }else{
    result("ai-recommendations","Ranking eligible exercises…");
    const input={...data,days:Number(data.days),completed:completed()};
    try{
      if(submit?.value==="plan"){const plan=await call<Plan>("/plan",input);result("ai-recommendations",plan.days.map(d=>`<div class="ai-plan-day"><h3>Session ${d.day} · ${esc(d.group)}</h3>${exerciseCards(d.exercises)}</div>`).join("")+'<p class="ai-note">Space sessions across the week and adjust according to recovery.</p>');}
      else{const rec=await call<{exercises:Exercise[]}>("/recommend",input);result("ai-recommendations",exerciseCards(rec.exercises));}
    }catch(err){error("ai-recommendations",err);}
  }
  buttons.forEach(b=>b.disabled=false);
});
document.addEventListener("click",event=>{
  const button=(event.target as HTMLElement).closest<HTMLButtonElement>("[data-ai-action],[data-ai-question]");if(!button)return;
  if(button.dataset.aiQuestion){const input=document.querySelector<HTMLTextAreaElement>("#ai-question");if(input){input.value=button.dataset.aiQuestion;input.focus();}return;}
  switch(button.dataset.aiAction){
    case "forecast":void showForecast();break;
    case "pose-start":void startPose();break;
    case "pose-stop":stopPose();{const s=document.getElementById("pose-status");if(s)s.textContent="Camera stopped.";}break;
  }
});
