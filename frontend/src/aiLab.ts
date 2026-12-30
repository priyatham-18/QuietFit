import { api,getCachedUser } from "./api";
import { esc,icon } from "./ui";
import { startPose,stopPose } from "./poseCoach";
import "./ai-lab.css";

type Forecast={forecast:{hour:number;occupancy:number}[];model:{source:string}};
type Exercise={name:string;muscle:string;equipment:string;sets:number;reps:string;cue:string};
type Plan={days:{day:number;group:string;exercises:Exercise[]}[]};
type Answer={answer:string;sources:{title:string}[]};
type Trend={points:{date:string;score:number}[];weeklyChange?:number;nextWeek?:number;message:string};
const endpoint="/ai/lab";
const weekdays=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const currentDay=()=> (new Date().getDay()+6)%7;
const call=<T>(path:string,body?:object)=>api<T>(endpoint+path,body?{method:"POST",body:JSON.stringify(body)}:{},true);
const number=(v:number|undefined,d=1)=>Number.isFinite(v)?Number(v).toFixed(d):"—";
const options=(values:string[],selected?:string)=>values.map(v=>`<option value="${esc(v)}" ${v===selected?"selected":""}>${esc(v.charAt(0).toUpperCase()+v.slice(1))}</option>`).join("");
const tabs=[["forecast","clock","Gym forecast"],["planner","workouts","Workout planner"],["assistant","ai","Fitness assistant"],["tracker","activity","Exercise tracker"],["trend","progress","Progress insights"]] as const;
type StudioTab=typeof tabs[number][0];
let activeTab:StudioTab="forecast";
function panel(id:StudioTab,title:string,subtitle:string,body:string){
  return `<section class="studio-panel" id="studio-${id}" data-studio-panel="${id}" role="tabpanel" aria-labelledby="studio-tab-${id}" ${activeTab===id?"":"hidden"}><header class="studio-panel-heading"><h2>${title}</h2><p>${subtitle}</p></header>${body}</section>`;
}
export function renderAILab(){
  return `<div class="studio"><section class="ai-intro"><div class="studio-intro-copy"><h1>AI Studio</h1><p>Find the right time to train, build a workout, and get guidance along the way.</p><a href="#workouts" class="studio-hero-link">${icon("target")} Explore muscle map <span aria-hidden="true">↗</span></a></div></section>
  <div class="studio-nav" role="tablist" aria-label="Training tools">${tabs.map(([id,i,label])=>`<button type="button" role="tab" id="studio-tab-${id}" aria-selected="${activeTab===id}" aria-controls="studio-${id}" tabindex="${activeTab===id?0:-1}" data-studio-tab="${id}">${icon(i)}<span>${label}</span></button>`).join("")}</div>
  ${panel("forecast","Find your quieter training window","Compare expected gym occupancy throughout the day.",`
    <div class="card studio-forecast-card">
      <div class="studio-card-top"><div><h3>Expected occupancy</h3><p>Choose a day to plan your visit.</p></div><div class="ai-controls forecast-controls"><label for="ai-day">Day<select id="ai-day">${options(weekdays,weekdays[currentDay()])}</select></label><button class="btn btn-primary" type="button" data-ai-action="forecast">Update forecast</button></div></div>
      <div id="ai-forecast" class="studio-forecast-output" aria-live="polite"><div class="studio-loading"><span class="spinner"></span> Checking quieter hours…</div></div>
    </div>`)}
  ${panel("planner","Build your training plan","Find exercises that suit your goal, experience and available equipment.",`
    <div class="studio-split"><article class="card studio-card"><h3>Training preferences</h3><form id="ai-recommend"><div class="ai-form-grid"><label>Goal<select name="goal">${options(["general fitness","strength","muscle gain"])}</select></label><label>Experience<select name="level">${options(["beginner","intermediate"])}</select></label><label>Muscle focus<select name="group">${options(["All","Push","Pull","Legs","Core"])}</select></label><label>Equipment<select name="equipment">${options(["Any","Bodyweight","Dumbbells","Dumbbell","Barbell","Machine","Cable","Band","EZ bar","Light dumbbells","Sliders"])}</select></label><label>Training days per week<select name="days">${options(["2","3","4","5"],"3")}</select></label></div><div class="ai-buttons"><button class="btn btn-primary" type="submit" name="mode" value="plan">Build weekly plan</button><button class="btn btn-secondary" type="submit" name="mode" value="recommend">Find exercises</button></div></form></article>
    <article class="card studio-card"><h3>Your workout</h3><div id="ai-recommendations" class="ai-result" aria-live="polite"><div class="studio-empty">${icon("workouts")}<strong>Ready when you are</strong><p>Set your preferences to see your exercises or a weekly plan.</p></div></div></article></div>`)}
  ${panel("assistant","Your fitness assistant","Get guidance on workouts, technique, recovery and balanced meals.",`
    <article class="card studio-card studio-chat"><div id="ai-answer" class="ai-result" aria-live="polite"><div class="studio-empty chat-empty"><div class="studio-assistant-icon">${icon("ai")}</div><strong>What can I help you with?</strong><p>Ask a fitness question, or try one of the prompts below.</p></div></div><form id="ai-chat"><div class="ai-suggestions"><button type="button" data-ai-question="What are some vegetarian protein meal ideas?">${icon("nutrition")} Vegetarian meal ideas</button><button type="button" data-ai-question="What exercises are good for pull day?">${icon("workouts")} Pull day exercises</button></div><label for="ai-question" class="ai-label">Your question</label><div class="studio-composer"><textarea id="ai-question" name="question" rows="2" maxlength="350" placeholder="Try asking about chest workouts…" required></textarea><button class="btn btn-primary" type="submit">Send <span aria-hidden="true">↗</span></button></div></form></article>`)}
  ${panel("tracker","Track your exercise repetitions","Use your camera for hands-free repetition counting.",`
    <div class="studio-split tracker-layout"><article class="card studio-card"><div class="pose-stage"><div class="pose-placeholder">${icon("eye")}<strong>Camera preview</strong><span>Start the camera to begin</span></div><video id="pose-video" playsinline muted></video><canvas id="pose-canvas"></canvas><div class="pose-count"><span>Reps</span><strong id="pose-count">0</strong></div></div><p id="pose-status" class="pose-status" aria-live="polite">Camera is off.</p></article>
    <article class="card studio-card"><h3>Session setup</h3><div class="ai-controls tracker-controls"><label>Exercise<select id="pose-exercise"><option value="squat">Bodyweight squat</option><option value="curl">Biceps curl</option></select></label><div class="ai-buttons"><button class="btn btn-primary" data-ai-action="pose-start" type="button">Start camera</button><button class="btn btn-secondary" data-ai-action="pose-stop" type="button">Stop</button></div></div><div class="studio-privacy">${icon("lock")}<div><strong>Private by design</strong><p>Video stays on your device. Allow camera access only when you're ready.</p></div></div><p class="ai-note">Rep counts and joint angles are estimates, not professional form assessments. Stop if uncomfortable.</p></article></div>`)}
  ${panel("trend","See how your training is progressing","Review your logged workout scores and recent direction.",`<article class="card studio-card"><div class="studio-card-top"><div><h3>Workout progress</h3><p>Based on your recorded workout scores.</p></div><a class="btn btn-primary" href="#progress">Log progress</a></div><div id="ai-trend" class="ai-result" aria-live="polite"><div class="studio-loading"><span class="spinner"></span> Loading progress…</div></div></article>`)}
  </div>`;
}
function result(id:string,html:string){const el=document.getElementById(id);if(el)el.innerHTML=html;}
function error(id:string,err:unknown){result(id,`<div class="studio-empty ai-error">${icon("info")}<strong>Couldn't load this information</strong><p>${esc(err instanceof Error?err.message:"Please try again.")}</p></div>`);}
const hour=(h:number)=>`${String(h).padStart(2,"0")}:00`;
const crowd=(pct:number)=>pct<=35?"quiet":pct<=65?"moderate":"busy";
let forecastRequest=0;
async function showForecast(){
  const day=document.querySelector<HTMLSelectElement>("#ai-day")?.selectedIndex??currentDay();
  const request=++forecastRequest;
  const button=document.querySelector<HTMLButtonElement>('[data-ai-action="forecast"]');if(button)button.disabled=true;
  result("ai-forecast",'<div class="studio-loading"><span class="spinner"></span> Checking quieter hours…</div>');
  try{
    const data=await call<Forecast>("/occupancy?day="+day);
    if(request!==forecastRequest)return;
    const useful=data.forecast.filter(h=>h.hour>=6&&h.hour<=22);
    const best=[...useful].sort((a,b)=>a.occupancy-b.occupancy||a.hour-b.hour).slice(0,3);
    const demo=/synthetic|demo|illustrat/i.test(data.model?.source||"");
    result("ai-forecast",`<div class="forecast-layout"><div class="forecast-chart-section"><div class="forecast-heading"><h4>${weekdays[day]} · 06:00–22:00</h4><div class="forecast-legend"><span><i class="quiet"></i> Quiet</span><span><i class="moderate"></i> Moderate</span><span><i class="busy"></i> Busy</span></div></div><div class="forecast-plot"><div class="forecast-axis"><span>100%</span><span>75%</span><span>50%</span><span>25%</span><span>0%</span></div><div class="forecast-bars" role="img" aria-label="Estimated gym occupancy from 6 AM to 10 PM">${useful.map(h=>`<div class="forecast-column" title="${hour(h.hour)}: ${h.occupancy}%"><div class="forecast-bar ${crowd(h.occupancy)}" style="height:${Math.max(2,Math.min(100,h.occupancy))}%"><span>${h.occupancy}%</span></div><small>${h.hour%2===0?String(h.hour).padStart(2,"0"):""}</small></div>`).join("")}</div></div></div><aside class="forecast-best"><div class="best-title">${icon("clock")}<h4>Best times to visit</h4></div>${best.length?best.map((h,i)=>`<div class="best-time ${i===0?"best-first":""}"><div><strong>${hour(h.hour)}</strong><span>${i===0?"Lowest expected occupancy":"Alternative window"}</span></div><b>${h.occupancy}%</b></div>`).join(""):"<p>No times available.</p>"}<a class="text-action" href="#attendance">Check live availability →</a></aside></div><p class="forecast-disclaimer">${icon("info")} <span>${demo?"Illustrative estimates based on sample gym patterns, not actual attendance. ":"Forecasts are estimates. "}Check live availability and gym opening hours before visiting.</span></p>`);
  }catch(err){if(request===forecastRequest)error("ai-forecast",err);}
  finally{if(button&&request===forecastRequest)button.disabled=false;}
}
async function showTrend(){
  try{const t=await call<Trend>("/trend");
    const n=t.points.length;
    result("ai-trend",n<3?`<div class="studio-empty">${icon("progress")}<strong>Build your workout history</strong><p>Log workout scores on at least three separate days to see your progress trend.</p><span class="trend-days">${n} / 3 days logged</span></div>`:`<div class="ai-trend-values"><div><span>Days logged</span><b>${n}</b></div><div><span>Weekly score change</span><b>${t.weeklyChange!==undefined&&t.weeklyChange>0?"+":""}${number(t.weeklyChange)}<small> pts</small></b></div><div><span>Expected score next week</span><b>${number(t.nextWeek)}<small> / 100</small></b></div></div><p class="ai-note">Your projected score is an estimate based on past entries, not a guaranteed outcome.</p>`);
  }catch(err){error("ai-trend",err);}
}
export function initAILab(){void showForecast();void showTrend();}
function setTab(id:StudioTab,focus=false){
  if(activeTab==="tracker"&&id!=="tracker"){stopPose();const status=document.getElementById("pose-status");if(status)status.textContent="Camera is off.";}
  activeTab=id;
  document.querySelectorAll<HTMLElement>("[data-studio-panel]").forEach(el=>el.hidden=el.dataset.studioPanel!==id);
  document.querySelectorAll<HTMLButtonElement>("[data-studio-tab]").forEach(el=>{const selected=el.dataset.studioTab===id;el.setAttribute("aria-selected",String(selected));el.tabIndex=selected?0:-1;if(selected&&focus)el.focus();});
}
function completed(){try{const ids=JSON.parse(localStorage.getItem("quietfit-muscle-completion-"+String(getCachedUser()?.id??"member"))||"[]");return Array.isArray(ids)?ids.filter(Number.isInteger):[];}catch{return[];}}
function exerciseCards(items:Exercise[]){return items.length?items.map(e=>`<div class="ai-exercise"><div class="exercise-icon">${icon("workouts")}</div><div><strong>${esc(e.name)}</strong><small>${esc(e.muscle)} · ${esc(e.equipment)}</small><p>${esc(e.cue)}</p></div><div class="exercise-volume"><b>${e.sets} × ${esc(e.reps)}</b><span>sets × reps</span></div></div>`).join(""):"<p>No matching exercises. Try another equipment option or experience level.</p>";}
document.addEventListener("submit",async e=>{
  const form=e.target as HTMLFormElement;if(!["ai-chat","ai-recommend"].includes(form.id))return;e.preventDefault();
  const submit=(e as SubmitEvent).submitter as HTMLButtonElement|null;
  const data=Object.fromEntries(new FormData(form));
  const buttons=[...form.querySelectorAll<HTMLButtonElement>("button[type=submit]")];buttons.forEach(b=>b.disabled=true);
  if(form.id==="ai-chat"){
    result("ai-answer",`<div class="chat-question">${esc(data.question)}</div><div class="studio-loading"><span class="spinner"></span> Preparing your answer…</div>`);
    try{const a=await call<Answer>("/ask",{question:data.question});
      if(form.isConnected)result("ai-answer",`<div class="chat-question">${esc(data.question)}</div><div class="chat-response"><div class="chat-avatar">${icon("ai")}</div><div><strong>QuietFit</strong><p class="ai-answer-text">${esc(a.answer)}</p></div></div>${a.sources.length?`<details class="ai-source-list"><summary>References</summary>${[...new Set(a.sources.map(s=>s.title))].map(title=>`<span>${esc(title)}</span>`).join("")}</details>`:""}`);
    }catch(err){if(form.isConnected)error("ai-answer",err);}
  }else{
    result("ai-recommendations",'<div class="studio-loading"><span class="spinner"></span> Preparing your workout…</div>');
    const input={...data,days:Number(data.days),completed:completed()};
    try{
      if(submit?.value==="plan"){const plan=await call<Plan>("/plan",input);if(form.isConnected)result("ai-recommendations",plan.days.map(d=>`<div class="ai-plan-day"><h4>Session ${d.day} <span>${esc(d.group)}</span></h4>${exerciseCards(d.exercises)}</div>`).join("")+'<p class="ai-note">Space sessions across the week and adjust based on recovery.</p>');}
      else{const rec=await call<{exercises:Exercise[]}>("/recommend",input);if(form.isConnected)result("ai-recommendations",exerciseCards(rec.exercises));}
    }catch(err){if(form.isConnected)error("ai-recommendations",err);}
  }
  buttons.forEach(b=>b.disabled=false);
});
document.addEventListener("click",event=>{
  const button=(event.target as HTMLElement).closest<HTMLButtonElement>("[data-ai-action],[data-ai-question],[data-studio-tab]");if(!button)return;
  if(button.dataset.studioTab){setTab(button.dataset.studioTab as StudioTab);return;}
  if(button.dataset.aiQuestion){const input=document.querySelector<HTMLTextAreaElement>("#ai-question");if(input){input.value=button.dataset.aiQuestion;input.focus();}return;}
  switch(button.dataset.aiAction){
    case "forecast":void showForecast();break;
    case "pose-start":void startPose();break;
    case "pose-stop":stopPose();{const s=document.getElementById("pose-status");if(s)s.textContent="Camera stopped.";}break;
  }
});
document.addEventListener("keydown",event=>{
  const target=(event.target as HTMLElement).closest<HTMLButtonElement>("[data-studio-tab]");if(!target)return;
  const i=tabs.findIndex(t=>t[0]===target.dataset.studioTab);
  const next=event.key==="ArrowRight"?(i+1)%tabs.length:event.key==="ArrowLeft"?(i+tabs.length-1)%tabs.length:event.key==="Home"?0:event.key==="End"?tabs.length-1:-1;
  if(next!==-1){event.preventDefault();setTab(tabs[next][0],true);}
});
