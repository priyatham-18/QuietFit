import { muscleData } from "./muscleCatalog";
import { esc, icon } from "./ui";
import { getCachedUser } from "./api";
import "./muscle-explorer.css";

type MuscleKey = keyof typeof muscleData.groups;
const groups=muscleData.groups;
const keys=Object.keys(groups) as MuscleKey[];
const isMuscle=(key:unknown):key is MuscleKey=>typeof key==="string"&&Object.hasOwn(groups,key);
let selected:MuscleKey="chest";
let mode:"explorer"|"library"="explorer";
const keyForUser=()=> "quietfit-muscle-completion-"+String(getCachedUser()?.id??"member");
function completed():number[]{try{const value=JSON.parse(localStorage.getItem(keyForUser())||"[]");return Array.isArray(value)?value.filter((n:unknown)=>typeof n==="number"):[];}catch{return[];}}
function toggleDone(id:number){const ids=completed();try{localStorage.setItem(keyForUser(),JSON.stringify(ids.includes(id)?ids.filter(n=>n!==id):[...ids,id]));}catch{/* local storage disabled */}}
function renderChips(){
  return keys.map(key=>`<button type="button" class="muscle-chip ${key===selected?"selected":""}" data-muscle-key="${key}" aria-pressed="${key===selected}">${esc(groups[key].label)}</button>`).join("");
}
function renderResults(){
  const group=groups[selected],items=muscleData.catalog.filter(w=>w.muscle===selected),done=completed(),total=items.filter(w=>done.includes(w.id)).length;
  return `<section class="card result-card" id="muscle-results-panel"><div class="result-header" aria-live="polite"><div class="result-meta"><span class="muscle-detail">${esc(group.detail)}</span><span class="tag">${items.length} exercises</span></div><h2>${esc(group.label)} workouts</h2><p>${esc(group.description)}</p><div class="result-progress"><span>${total} of ${items.length} completed locally</span><div class="progress-track"><span style="width:${total/items.length*100}%"></span></div></div></div>
  <div class="muscle-results">${items.map(w=>`<article class="muscle-exercise ${done.includes(w.id)?"completed":""}"><div class="exercise-icon">${icon("workouts")}</div><div class="exercise-info"><div class="exercise-kicker">${esc(w.equipment)} · ${esc(w.type)}</div><h3>${esc(w.name)}</h3><div class="exercise-stats"><span><b>${w.sets}</b> sets</span><span><b>${esc(w.reps)}</b> ${w.reps.includes("sec")?"hold":"reps"}</span></div><p>${esc(w.cue)}</p></div><button type="button" class="exercise-done ${done.includes(w.id)?"selected":""}" data-muscle-done="${w.id}" aria-pressed="${done.includes(w.id)}" aria-label="${done.includes(w.id)?"Undo completion of ":"Mark completed: "}${esc(w.name)}">${icon(done.includes(w.id)?"check":"plus")}</button></article>`).join("")}</div>
  <div class="result-foot">${icon("info")} Suggested sets and reps are adjustable. Completion here is saved in this browser, independently of your gym account records.</div></section>`;
}
export function muscleMode(){return mode;}
export function setMuscleMode(value:"explorer"|"library"){mode=value;}
export function renderWorkoutViewToggle(){return `<div class="workout-mode" role="group" aria-label="Workout view"><button data-action="workout-view" data-value="explorer" aria-pressed="${mode==="explorer"}" class="${mode==="explorer"?"selected":""}">${icon("target")} Muscle explorer</button><button data-action="workout-view" data-value="library" aria-pressed="${mode==="library"}" class="${mode==="library"?"selected":""}">${icon("workouts")} Workout library</button></div>`;}
let rotate=false;
function bodyView(){
  const tag=rotate?"quietfit-body":"quietfit-map";
  return `<div class="body-card-head"><div><h2>Interactive muscle explorer</h2>
    <p>${rotate?"Drag to rotate and tap a muscle.":"Select a muscle on either view."}</p></div>
    <button type="button" class="btn btn-secondary small-btn" data-view-switch>${rotate?"Muscle map":"360° view"}</button></div>
    <div class="body-stage model-stage"><${tag} selected="${selected}"></${tag}><div class="stage-label"><span class="stage-indicator"></span>${esc(groups[selected].label)}</div></div>`;
}
export function renderMuscleExplorer(){
  return `<div class="muscle-layout" id="muscle-explorer"><section class="card body-card"><div class="view-container">${bodyView()}</div><div class="muscle-key"><span>Choose a muscle</span><div class="muscle-chips">${renderChips()}</div></div></section>${renderResults()}</div>`;
}
function updateSelection(key:MuscleKey,orbit:boolean){
  selected=key;
  const explorer=document.querySelector("#muscle-explorer");
  if(!explorer)return;
  explorer.querySelector("quietfit-body,quietfit-map")?.setAttribute("selected",key);
  if(orbit)(window as Window & {QuietFitModel?:{focusMuscle:(muscle:string)=>void}}).QuietFitModel?.focusMuscle(key);
  const label=explorer.querySelector(".stage-label");if(label)label.innerHTML='<span class="stage-indicator"></span>'+esc(groups[key].label);
  for(const btn of explorer.querySelectorAll<HTMLButtonElement>("[data-muscle-key]")){const active=btn.dataset.muscleKey===key;btn.classList.toggle("selected",active);btn.setAttribute("aria-pressed",String(active));}
  const current=explorer.querySelector("#muscle-results-panel");if(current)current.outerHTML=renderResults();
}
document.addEventListener("muscle-select",event=>{const detail=(event as CustomEvent<{muscle?:string}>).detail;if(isMuscle(detail?.muscle)&&document.querySelector("#muscle-explorer"))updateSelection(detail.muscle,false);});
document.addEventListener("click",event=>{
  const target=event.target as HTMLElement;
  if(target.closest("[data-view-switch]")){
    const slot=document.querySelector("#muscle-explorer .view-container");
    if(slot){
      rotate=!rotate;
      slot.innerHTML=bodyView();
      updateSelection(selected,true);
      slot.querySelector<HTMLButtonElement>("button")?.focus({preventScroll:true});
    }
    return;
  }
  const chip=target.closest<HTMLButtonElement>("[data-muscle-key]");
  if(chip&&isMuscle(chip.dataset.muscleKey)){updateSelection(chip.dataset.muscleKey,true);return;}
  const done=target.closest<HTMLButtonElement>("[data-muscle-done]");
  if(done){const id=Number(done.dataset.muscleDone);if(muscleData.catalog.some(w=>w.id===id)){toggleDone(id);updateSelection(selected,false);document.querySelector<HTMLButtonElement>('[data-muscle-done="'+id+'"]')?.focus({preventScroll:true});}}
});
