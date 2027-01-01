import { api, ApiError } from "./api";
import { esc, icon } from "./ui";
import "./training.css";

type Lift = { exercise:string; kg:number; reps:number };
type Session = {
  id:number; day:string; title:string; state:"planned"|"active"|"completed";
  started?:number; finished?:number; revision:number; sets:Lift[]; notes:string;
};
const pad = (n:number) => String(n).padStart(2,"0");
const dateKey = (d=new Date()) => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const local = (day:string) => new Date(day+"T12:00:00");
const shift = (day:string,n:number) => {
  const d=local(day);
  d.setDate(d.getDate()+n);
  return dateKey(d);
};
const pretty = (day:string) => local(day).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"});
const total = (rows:Session[]) => rows.flatMap(r=>r.sets).reduce((sum,l)=>sum+l.reps*l.kg,0);
const format = (n:number) => n.toLocaleString("en-IN",{maximumFractionDigits:2});
const clock = (sec:number) => `${pad(Math.floor(sec/60))}:${pad(sec%60)}`;
const button = (act:string,label:string,cls="btn-secondary",value:string|number="") =>
  `<button type="button" class="btn ${cls}" data-log="${act}" data-value="${esc(value)}">${label}</button>`;
const routines = {
  Push:["Bench press","Shoulder press","Triceps extension"],
  Pull:["Lat pulldown","Seated row","Biceps curl"],
  Legs:["Squat","Romanian deadlift","Calf raise"],
  Core:["Dead bug","Cable crunch","Reverse crunch"]
};
export function trainingPage() {
  return '<section id="training" aria-label="Training log"><p role="status">Loading your training log…</p></section>';
}
let preset="";
export function prefillWorkout(name:string) {preset=name;}

export function initTraining(onExpired:()=>void) {
  const root=document.querySelector<HTMLElement>("#training")!;
  let rows:Session[]=[];
  let day=dateKey();
  let selected=0;
  let busy=false;
  let restUntil=0;
  let timer:number|undefined;
  let historyLimit=6;
  let draftName=preset;
  preset="";

  const current=()=>rows.find(r=>r.id===selected);
  const completed=()=>rows.filter(r=>r.state==="completed").sort((a,b)=>b.day.localeCompare(a.day)||b.id-a.id);
  function chart() {
    const start=shift(day,-((local(day).getDay()+6)%7));
    const days=Array.from({length:7},(_,i)=>shift(start,i));
    const week=completed().filter(r=>days.includes(r.day));
    const values=days.map(d=>week.filter(r=>r.day===d).reduce((sum,r)=>sum+r.sets.length,0));
    const peak=Math.max(1,...values);
    const allSets=week.flatMap(r=>r.sets);
    return `<section class="log-week">
      <header><div><span class="log-kicker">Weekly performance</span><h2>${pretty(start).slice(0,-5)} – ${pretty(days[6])}</h2></div>
        <div class="log-controls">${button("prev","←","btn-ghost")}${button("today","Today","btn-ghost")}${button("next","→","btn-ghost")}</div>
      </header>
      <div class="log-summary">
        <div><b>${week.length}</b>Workouts</div><div><b>${allSets.length}</b>Sets</div>
        <div><b>${format(allSets.reduce((n,l)=>n+l.reps,0))}</b>Reps</div>
        <div title="Sum of weight times reps"><b>${format(total(week))}</b>Volume (kg)</div>
      </div>
      <div class="log-days">${days.map((d,i)=>{
        const plans=rows.filter(r=>r.day===d&&r.state!=="completed").length;
        const label=`${pretty(d)}, ${values[i]} sets, ${plans} unfinished sessions`;
        return `<button data-log="day" data-value="${d}" aria-label="${label}" title="${label}" aria-pressed="${d===day}">
          <span>${["Mon","Tue","Wed","Thu","Fri","Sat","Sun"][i]}</span>
          <span class="log-track"><i style="height:${values[i]/peak*100}%"></i></span>
          <strong>${Number(d.slice(-2))}</strong><i class="log-pin ${plans?"planned":""}"></i></button>`;
      }).join("")}</div>
      <div class="log-legend"><span>Completed sets</span><span>Planned or active</span></div>
    </section>`;
  }

  function item(r:Session) {
    return `<button class="log-item" data-log="select" data-value="${r.id}" aria-pressed="${selected===r.id}">
      <span>${icon(r.state==="completed"?"check":r.state==="active"?"activity":"calendar")}</span>
      <span><strong>${esc(r.title)}</strong><small>${pretty(r.day)} · ${r.state} · ${r.sets.length} sets</small></span>
      ${icon("chevron")}</button>`;
  }
  function planner() {
    return `<form id="log-plan">
      <span class="log-kicker">New session</span><h2>What are you training?</h2>
      <div class="log-controls">${Object.keys(routines).map(name=>button("routine",name,"btn-secondary",name)).join("")}</div>
      <label>Session name<input name="title" required maxlength="80" pattern=".*\\S.*" value="${esc(draftName)}" placeholder="e.g. Upper body"></label>
      <label>Training date<input name="day" type="date" required min="2000-01-01" max="2099-12-31" value="${day}"></label>
      <label>Session notes<textarea name="notes" maxlength="500" rows="3" placeholder="Exercises, targets or equipment"></textarea></label>
      <div class="log-controls"><button class="btn btn-primary" name="intent" value="planned">Save plan</button>
      <button class="btn btn-secondary" name="intent" value="active">Start now</button></div>
      <small>Start now records the session under today’s date.</small>
    </form>`;
  }

  function detail(r:Session) {
    const active=r.state==="active";
    const last=r.sets.at(-1);
    const options=[...new Set([r.title,...Object.values(routines).flat(),...rows.flatMap(x=>x.sets.map(l=>l.exercise))])];
    return `<div class="log-detail">
      <span class="log-kicker">${r.state} / ${pretty(r.day)}</span><h2>${esc(r.title)}</h2>
      ${r.notes?`<p class="log-notes">${esc(r.notes)}</p>`:""}
      ${r.started?`<div class="log-timers"><div>${r.finished?"Duration":"Elapsed"}<b id="log-elapsed"></b></div>
        <div>Volume<b>${format(total([r]))} kg</b></div>
        ${active?'<div>Rest<b id="log-rest" role="timer"></b></div>':""}</div>`:""}
      ${r.sets.length?`<ol class="log-sets">${r.sets.map((l,i)=>`<li><span>${i+1}</span><strong>${esc(l.exercise)}</strong>
        <span>${l.kg?format(l.kg)+" kg":"Bodyweight"} × ${l.reps}</span>
        ${active?button("remove",`<span aria-label="Remove set ${i+1}">×</span>`,"btn-ghost",i):""}</li>`).join("")}</ol>`:""}
      ${active?`<form id="log-lift">
        <label>Exercise<input list="log-options" name="exercise" value="${esc(last?.exercise||routines[r.title as keyof typeof routines]?.[0]||r.title)}" maxlength="80" required></label>
        <datalist id="log-options">${options.map(v=>`<option value="${esc(v)}"></option>`).join("")}</datalist>
        <div class="log-inputs"><label>Weight (kg)<input type="number" name="kg" min="0" max="2000" step="0.01" required value="${last?.kg??0}"></label>
        <label>Reps<input type="number" name="reps" min="1" max="1000" required value="${last?.reps??10}"></label>
        <label>Rest<select name="rest">${[0,30,60,90,120,180].map(n=>`<option value="${n}" ${n===restTime?"selected":""}>${n?n+"s":"Off"}</option>`).join("")}</select></label></div>
        <small>Use 0 kg for bodyweight exercises.</small>
        <button class="btn btn-primary" ${r.sets.length>=100?"disabled":""}>${icon("plus")} Log set</button>
      </form>`:""}
      <div class="log-controls">
        ${r.state==="planned"?button("start","Start today","btn-primary"):active?
          (r.sets.length?button("finish","Finish session"):"")+button("skip","Skip rest"):button("repeat","Plan again","btn-primary")}
        ${button("delete","Delete","btn-ghost log-delete")}
      </div></div>`;
  }
  let restTime=90;

  function tick() {
    const r=current();
    const elapsed=root.querySelector("#log-elapsed");
    const rest=root.querySelector("#log-rest");
    if(r?.started && elapsed) elapsed.textContent=clock(Math.max(0,Math.floor(((r.finished||Date.now())-r.started)/1000)));
    if(rest) rest.textContent=restUntil>Date.now()?clock(Math.ceil((restUntil-Date.now())/1000)):"Ready";
  }
  function draw() {
    const r=current();
    const list=rows.filter(x=>x.day===day);
    const open=rows.filter(x=>x.day!==day&&x.state!=="completed").sort((a,b)=>a.day.localeCompare(b.day));
    const history=completed();
    const records=new Map<string,number>();
    for(const set of history.flatMap(x=>x.sets)) {
      const key=set.exercise.toLowerCase();
      if(set.kg>0) records.set(key,Math.max(records.get(key)||0,set.kg));
    }
    root.innerHTML=`<div class="page-intro"><div><h1>Training log</h1><p>Plan your week, record each set and review your lifts.</p></div>
      ${button("new",icon("plus")+" New session","btn-primary")}</div>
      <div class="log-layout"><div class="log-stack">
        ${chart()}
        <section class="card log-list"><h2>${pretty(day)}</h2>
          ${list.length?list.map(item).join(""):'<p>No sessions for this day. Select a date and create a plan.</p>'}
          ${open.length?`<h3>Other open sessions</h3>${open.map(item).join("")}`:""}
        </section>
      </div><div class="log-stack"><section class="card log-editor">${r?detail(r):planner()}
        <div id="log-error" role="alert"></div></section>
        <section class="card log-list"><h2>Personal bests</h2><p>Heaviest completed set per exercise</p>
        ${records.size?[...records].sort((a,b)=>b[1]-a[1]).map(([exercise,kg])=>`<div class="log-best"><span>${esc(exercise)}</span><b>${format(kg)} kg</b></div>`).join(""):"<p>Finish a weighted session to see your first record.</p>"}</section>
      </div></div>
      <section class="card log-list log-history"><header><h2>Session history</h2>${history.length?button("export","Export CSV"):""}</header>
        ${history.length?history.slice(0,historyLimit).map(item).join(""):"<p>Completed sessions will appear here.</p>"}
        ${history.length>historyLimit?button("more","Show more"):""}
      </section>`;
    tick();
  }
  function download() {
    const cell=(v:string|number)=>{
      const value=String(v);
      return '"'+(/^[\s]*[=+@\-]/.test(value)?"'":"")+value.replaceAll('"','""')+'"';
    };
    const lines=[["Date","Session","Exercise","Reps","Weight (kg)","Volume (kg)"],
      ...completed().flatMap(r=>r.sets.map(l=>[r.day,r.title,l.exercise,l.reps,l.kg,Number((l.reps*l.kg).toFixed(2))]))];
    const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob([lines.map(line=>line.map(cell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
    link.download="quietfit-"+dateKey()+".csv";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }
  function focusPanel() {
    const panel=root.querySelector<HTMLElement>(".log-editor");
    if(panel && window.innerWidth<=960) panel.scrollIntoView({block:"start"});
  }
  async function sync(method="GET",entry?:Partial<Session>,rest?:number) {
    if(busy) return;
    busy=true;
    root.setAttribute("aria-busy","true");
    root.querySelectorAll<HTMLButtonElement>("button:not(:disabled)").forEach(b=>{b.disabled=true;b.dataset.pending="1";});
    try {
      if(method==="GET") {
        rows=await api<Session[]>("/training",{},true);
        selected=draftName?0:rows.find(r=>r.state==="active")?.id||0;
        day=current()?.day||dateKey();
      } else if(entry) {
        const path=entry.id?"/"+entry.id:"";
        if(method==="DELETE"){
          await api("/training"+path+"?revision="+entry.revision,{method},true);
          rows=rows.filter(r=>r.id!==entry.id);
          selected=0;
          restUntil=0;
        } else {
          const result=await api<Session>("/training"+path,{method,body:JSON.stringify(entry)},true);
          rows=[result,...rows.filter(r=>r.id!==result.id)];
          selected=result.id;
          day=result.day;
          if(rest!==undefined){restTime=rest;restUntil=Date.now()+rest*1000;}
          else restUntil=0;
        }
        draftName="";
        
      }
      if(root.isConnected) draw();
    } catch(error) {
      if(!root.isConnected)return;
      if(error instanceof ApiError && error.status===401){onExpired();return;}
      const message=error instanceof Error?error.message:"Could not update your log.";
      const target=root.querySelector("#log-error");
      const retry=button("reload","Reload log");
      if(target) target.innerHTML=esc(message)+(error instanceof ApiError&&error.status===409?retry:"");
      else root.innerHTML=`<p role="alert">${esc(message)}</p>${retry}`;
    } finally {
      root.removeAttribute("aria-busy");
      root.querySelectorAll<HTMLButtonElement>("[data-pending]").forEach(b=>{b.disabled=false;delete b.dataset.pending;});
      busy=false;
    }
  }
  root.addEventListener("submit",e=>{
    e.preventDefault();
    if(busy)return;
    const form=e.target as HTMLFormElement;
    const data=new FormData(form);
    const r=current();
    if(form.id==="log-plan"){
      const start=(e.submitter as HTMLButtonElement)?.value==="active";
      void sync("POST",{title:String(data.get("title")),day:start?dateKey():String(data.get("day")),state:start?"active":"planned",notes:String(data.get("notes")),sets:[]});
    } else if(r && form.id==="log-lift"){
      const lift={exercise:String(data.get("exercise")),kg:Number(data.get("kg")),reps:Number(data.get("reps"))};
      void sync("PUT",{...r,sets:[...r.sets,lift]},Number(data.get("rest")));
    }
  });
  root.addEventListener("click",e=>{
    const el=(e.target as Element).closest<HTMLElement>("[data-log]");
    if(!el||busy)return;
    const {log,value=""}=el.dataset;
    const r=current();
    switch(log){
      case "reload": void sync();return;
      case "routine":{
        const form=root.querySelector<HTMLFormElement>("#log-plan")!;
        (form.elements.namedItem("title") as HTMLInputElement).value=value;
        const notes=form.elements.namedItem("notes") as HTMLTextAreaElement;
        if(!notes.value||Object.values(routines).some(v=>v.join(" · ")===notes.value))notes.value=routines[value as keyof typeof routines].join(" · ");
        return;
      }
      case "export":download();return;
      case "skip":restUntil=0;tick();return;
      case "more":historyLimit+=10;draw();return;
      case "start":if(r)void sync("PUT",{...r,state:"active",day:dateKey()});return;
      case "finish":if(r)void sync("PUT",{...r,state:"completed"});return;
      case "remove":if(r)void sync("PUT",{...r,sets:r.sets.filter((_,i)=>i!==Number(value))});return;
      case "delete":if(r&&confirm("Delete this session and all its sets?"))void sync("DELETE",r);return;
      case "select":selected=Number(value);day=current()!.day;break;
      case "repeat":draftName=r?.title||"";day=dateKey();selected=0;break;
      case "new":draftName="";selected=0;break;
      default:
        day=log==="day"?value:log==="today"?dateKey():shift(day,log==="prev"?-7:7);
        selected=0;
    }
    restUntil=0;
    
    draw();
    if(["new","repeat","select"].includes(log||""))focusPanel();
    if(log==="repeat"&&r)root.querySelector<HTMLTextAreaElement>("textarea")!.value=r.notes;
  });
  timer=window.setInterval(tick,1000);
  void sync();
  return ()=>window.clearInterval(timer);
}
