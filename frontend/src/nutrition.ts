import {api,ApiError} from "./api";
import {esc,icon} from "./ui";
import {foods,nutrientKeys,scaleNutrients,proteinReference,type Food,type Nutrients,type NutrientKey} from "./nutritionFoods";
import "./nutrition.css";

type Entry=Nutrients&{id:number;day_key:string;kind:"food"|"water";meal:string;food_name:string;grams:number|null;water_ml:number|null;source:string};
type Totals=Record<NutrientKey,number>&{water_ml:number;food_count:number;water_count:number;missing:Record<NutrientKey,number>};
type Preference={weight_kg:number;reference_kind:"adult"|"training"};
type Day={date:string;entries:Entry[];totals:Totals;preferences:Preference|null;latest_weight:number|null};
type History={days:(Totals&{date:string})[]};
type Diet={plan_name:string;daily_calories?:number;protein_grams?:number;carbs_grams?:number;fats_grams?:number;dietary_preference?:string;description?:string};
const meals=["Breakfast","Lunch","Dinner","Snack"];
const labels:Record<NutrientKey,string>={calories:"Calories (kcal)",protein:"Protein (g)",fiber:"Fiber (g)",carbs:"Carbohydrates (g)",fat:"Fat (g)"};
const dateKey=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
const offsetDay=(d:string,offset:number)=>{const date=new Date(d+"T12:00:00");date.setDate(date.getDate()+offset);return dateKey(date);};
const dateLabel=(d:string)=>new Date(d+"T12:00:00").toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short",year:"numeric"});
const num=(v:number|null|undefined,d=1)=>v==null||!Number.isFinite(Number(v))?"—":Number(Number(v).toFixed(d)).toLocaleString("en-IN",{maximumFractionDigits:d});
const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T|null;
const update=(id:string,html:string)=>{const n=el(id);if(n)n.innerHTML=html;};
const request=<T>(route:string,method="GET",body?:object)=>api<T>("/nutrition"+route,{method,...(body?{body:JSON.stringify(body)}:{})},true);
let day=dateKey(),current:Day|null=null,revision=0,viewGeneration=0,saveBusy=false,active=false,filter:"veg"|"nonveg"|"all"="veg",editing:Entry|null=null,selectedFood:Food|null=null,selectedSource="manual";
let photo:Blob|null=null,photoURL="",camera:MediaStream|null=null,cameraGeneration=0,worker:Worker|null=null,visionID=0,visionBusy=false;
const unknownLabel="a mixed dish, packaged food, or a non-food photo";
function showMessage(message:string,error=false){const n=el("nutrition-message");if(n){n.textContent=message;n.classList.toggle("nut-error",error);}}
function errorText(error:unknown){if(error instanceof ApiError&&error.status===401)return "Your session has expired. Sign in again to continue.";return error instanceof Error?error.message:"Unable to complete the request.";}
const loading=()=>'<div class="nut-loading"><span class="spinner"></span><span>Loading your diary…</span></div>';
const empty=(title:string,description:string,i="nutrition")=>`<div class="nut-empty">${icon(i)}<strong>${title}</strong><p>${description}</p></div>`;
function btn(action:string,text:string,cls="btn btn-secondary",extra=""){return `<button class="${cls}" type="button" data-nut-action="${action}" ${extra}>${text}</button>`;}
export function renderNutrition(){
 return `<section class="nutrition-hub" id="nutrition-hub">
  <header class="nut-header"><div><h1>Nutrition</h1><p>Log your meals, find protein-rich foods and keep track of what you eat and drink.</p></div><div class="nut-header-actions">${btn("open-scan",icon("camera")+" Scan food","btn btn-secondary")}${btn("open-food",icon("plus")+" Log food","btn btn-primary")}</div></header>
  <div class="nut-date-row"><div><h2>Daily scorecard</h2><p id="nut-date-label">${esc(dateLabel(day))}</p></div><div class="nut-date-controls">${btn("prev","‹","btn nut-date-arrow",'aria-label="Previous day"')}<input id="nut-date" type="date" value="${day}" max="${dateKey()}" aria-label="Choose diary date">${btn("next","›","btn nut-date-arrow",'aria-label="Next day"')} ${btn("today","Today","btn btn-ghost")}</div></div>
  <div id="nut-scorecard" class="nut-score-grid" aria-live="polite">${loading()}</div>
  <div id="nutrition-message" class="nut-message" role="status" aria-live="polite"></div>
  <div class="nut-main-grid">
    <article class="card nut-card nut-diary"><div class="nut-card-title"><div><h2>Food diary</h2><p>Your meals for the selected day</p></div>${btn("open-food",icon("plus")+" Add meal","btn btn-primary")}</div><div id="nut-diary" aria-live="polite">${loading()}</div></article>
    <div class="nut-sidebar">
      <article class="card nut-card nut-water"><div class="nut-card-title"><div><h2>Hydration</h2><p>Keep a record of water you drink.</p></div><div class="nut-feature-icon water">${icon("droplet")}</div></div><div id="nut-water-total" class="nut-water-total">— <span>ml logged</span></div><div class="nut-water-actions">${btn("water","＋ 250 ml","btn btn-secondary",'data-amount="250"')}${btn("water","＋ 500 ml","btn btn-secondary",'data-amount="500"')}</div><form id="nut-water-form" class="nut-water-form"><label for="nut-water-amount">Custom amount (ml)</label><div><input id="nut-water-amount" type="number" min="1" max="5000" step="1" placeholder="e.g. 300" required><button type="submit" class="btn btn-primary">Add</button></div></form><div id="nut-water-entries"></div></article>
      <article class="card nut-card nut-reference"><div class="nut-card-title"><div><h2>Protein guidance</h2><p>Estimate an adult reference based on body weight.</p></div><div class="nut-feature-icon protein">${icon("target")}</div></div><div id="nut-protein-preview" class="nut-protein-preview">Enter your weight to view a reference.</div><form id="nut-protein-form"><label>Body weight (kg)<input name="weight" id="nut-weight" type="number" min="20" max="400" step=".1" placeholder="e.g. 70" required></label><label>Activity<select name="reference" id="nut-reference-kind"><option value="adult">General adult reference</option><option value="training">Regular athletic training</option></select></label><label class="nut-check"><input type="checkbox" name="adult" id="nut-adult" required> <span>I am 18+ and want a general reference.</span></label><button type="submit" class="btn btn-primary">Save protein reference</button></form><button class="text-action nut-clear-pref" type="button" data-nut-action="clear-reference" hidden>Remove reference</button><p class="nut-note">Not an individualized prescription. Needs vary with health, pregnancy, training and other factors. Ask a clinician or dietitian about special requirements.</p></article>
    </div>
  </div>
  <article class="card nut-card nut-food-library"><div class="nut-card-title"><div><h2>Protein-rich food suggestions</h2><p>Explore ingredients and add an actual portion to your diary.</p></div><div class="nut-food-tabs" role="group" aria-label="Food preference">${["veg","nonveg","all"].map(t=>`<button type="button" data-nut-filter="${t}" aria-pressed="${filter===t}">${t==="veg"?"Vegetarian":t==="nonveg"?"Non-vegetarian":"All foods"}</button>`).join("")}</div></div><div id="nut-food-cards" class="nut-food-grid"></div><p class="nut-note">Approximate per-100-g ingredient values. Recipes, oils and brands vary. Use your actual package label where available. <a href="https://fdc.nal.usda.gov/" target="_blank" rel="noopener noreferrer">Food composition reference</a>.</p></article>
  <article class="card nut-card nut-history"><div class="nut-card-title"><div><h2>Last 7 days</h2><p>Review recorded intake and hydration. Unlogged days aren't measured intake.</p></div></div><div id="nut-history" aria-live="polite">${loading()}</div></article>
  <details class="card nut-card nut-assigned"><summary>Assigned nutrition plan</summary><div id="nut-assigned-plan">${loading()}</div></details>
  <dialog id="nut-log-dialog" class="nut-dialog" aria-labelledby="nut-dialog-title"><div class="nut-dialog-head"><div><h2 id="nut-dialog-title">Log food</h2><p id="nut-dialog-date">${esc(dateLabel(day))}</p></div>${btn("close-food",icon("close"),"btn btn-ghost",'aria-label="Close"')}</div>
   <div class="nut-scan"><div class="nut-scan-copy"><div class="nut-feature-icon">${icon("camera")}</div><div><strong>Add using a photo</strong><p>Identify possible food matches; confirm before logging.</p></div></div><div class="nut-scan-buttons">${btn("open-camera",icon("camera")+" Camera","btn btn-secondary")}<label class="btn btn-secondary nut-upload">${icon("upload")} Upload photo<input id="nut-photo-input" type="file" accept="image/*" aria-label="Upload a food photo"></label></div><div id="nut-camera-box" hidden><video id="nut-camera-video" playsinline muted autoplay></video><div class="nut-scan-buttons">${btn("capture","Capture photo","btn btn-primary")}${btn("stop-camera","Close camera")}</div></div><div id="nut-photo-box" hidden><img id="nut-photo-preview" alt="Food photo selected for local recognition"><div class="nut-scan-buttons">${btn("identify",icon("ai")+" Identify food","btn btn-primary")}${btn("clear-photo","Remove photo")}</div></div><div id="nut-photo-results" class="nut-photo-results" role="status"></div><p class="nut-note">Recognition runs on your device after the model downloads. One food at a time; photos are not saved to your account. A photo cannot measure weight, hidden ingredients or exact nutrients.</p></div>
   <form id="nut-food-form"><label>Find a food<input id="nut-food-search" type="search" placeholder="e.g. paneer, dal, chicken, rice" autocomplete="off"></label><div id="nut-food-matches" role="group" aria-label="Matching foods"></div><div class="nut-form-grid"><label class="nut-full">Food name<input name="food_name" id="nut-food-name" maxlength="160" placeholder="Choose or enter a food" required></label><label>Meal<select name="meal" id="nut-meal">${meals.map(m=>`<option>${m}</option>`).join("")}</select></label><label>Portion weight (g)<input name="grams" id="nut-grams" type="number" min="1" max="10000" step=".1" placeholder="Optional if totals known"></label><label class="nut-full">Nutrient values refer to<select id="nut-basis"><option value="portion">Entire portion</option><option value="100">Per 100 g</option></select></label></div><div class="nut-values">${nutrientKeys.map(k=>`<label>${labels[k]}<input type="number" name="${k}" id="nut-val-${k}" min="0" max="${k==="calories"?100000:10000}" step=".01" placeholder="Unknown"></label>`).join("")}</div><p class="nut-note">Enter a package label or known nutrients. Leave unknown values blank; they won't be counted as zero.</p><div id="nut-portion-result" class="nut-portion-result" aria-live="polite"></div><div id="nut-form-message" class="nut-message" role="status"></div><div class="nut-form-actions">${btn("close-food","Cancel","btn btn-secondary")}<button class="btn btn-primary" type="submit" id="nut-save-food">Save food entry</button></div></form>
  </dialog>
 </section>`;
}
function renderScore(){
 if(!current)return;
 const t=current.totals,pref=current.preferences,ref=pref?proteinReference(Number(pref.weight_kg),pref.reference_kind):null;
 const score=(i:string,name:string,value:string,unit:string,sub:string,style:string,bar?:number)=>`<article class="card nut-score ${style}"><div class="nut-score-top"><span>${name}</span><div class="nut-score-icon">${icon(i)}</div></div><div class="nut-score-value">${value}<small>${unit}</small></div><div class="nut-score-bottom">${bar!==undefined?`<div class="nut-meter" role="progressbar" aria-label="Logged protein relative to reference" aria-valuenow="${Math.round(Math.min(100,bar))}" aria-valuemin="0" aria-valuemax="100"><span style="width:${Math.max(0,Math.min(100,bar))}%"></span></div>`:""}<span>${sub}</span></div></article>`;
 const recorded=(k:NutrientKey)=>!t.food_count?"No food logged":t.missing[k]===t.food_count?"Not recorded":t.missing[k]?"Known values only":"Logged today";
 const amount=(k:NutrientKey)=>t.food_count===0||t.missing[k]===t.food_count?"—":num(t[k],k==="calories"?0:1);
 const completeProtein=t.food_count>0&&t.missing.protein===0;
 const protLabel=ref?`Reference: ${ref.low}${ref.high!==null?"–"+ref.high:""} g/day${t.missing.protein?" · Partial total":""}`:recorded("protein");
 update("nut-scorecard",score("flame","Energy",amount("calories"),"kcal",recorded("calories"),"energy")+score("target","Protein",amount("protein"),"g",protLabel,"protein",ref&&completeProtein?100*t.protein/ref.low:undefined)+score("leaf","Fiber",amount("fiber"),"g",recorded("fiber"),"fiber")+score("droplet","Water",t.water_count?num(t.water_ml/1000,2):"—","L",t.water_count?`${num(t.water_ml,0)} ml logged`:"No water logged","water"));
 const w=el("nut-water-total");if(w)w.innerHTML=`${t.water_count?num(t.water_ml,0):"—"} <span>ml logged</span>`;
 update("nut-water-entries",current.entries.filter(e=>e.kind==="water").map(e=>`<div class="nut-water-entry"><span>${num(e.water_ml,0)} ml</span>${btn("delete",icon("trash"),"btn nut-icon-button",`data-entry-id="${e.id}" aria-label="Remove water entry"`)}</div>`).join(""));
 update("nut-protein-preview",ref?`<span>General daily reference</span><strong>${ref.low}${ref.high!==null?"–"+ref.high:""} <small>g</small></strong><p>For your saved weight of ${num(pref!.weight_kg)} kg. ${pref!.reference_kind==="training"?"Athletic reference range.":"Adult reference allowance."}</p>`:"Enter your weight to view a reference.");
 const clear=document.querySelector<HTMLButtonElement>('[data-nut-action="clear-reference"]');if(clear)clear.hidden=!pref;
}
function renderDiary(){
 if(!current)return;
 const entries=current.entries.filter(e=>e.kind==="food");
 if(!entries.length){update("nut-diary",empty("No meals logged yet","Add a meal using a food search, nutrition label or food photo."));return;}
 const groups=meals.filter(m=>entries.some(e=>e.meal===m)).map(m=>`<div class="nut-meal"><h3>${m}</h3>${entries.filter(e=>e.meal===m).map(e=>`<div class="nut-entry"><div class="nut-entry-icon">${icon("nutrition")}</div><div class="nut-entry-copy"><strong>${esc(e.food_name)}</strong><small>${e.grams!==null?num(e.grams)+" g portion":"Portion totals"} · ${e.source==="reference"||e.source==="photo"?"Estimate":"Entered values"}</small><div class="nut-entry-nutrients"><span>Protein <b>${num(e.protein)} g</b></span><span>Fiber <b>${num(e.fiber)} g</b></span><span>Carbs <b>${num(e.carbs)} g</b></span><span>Fat <b>${num(e.fat)} g</b></span></div></div><div class="nut-entry-end"><b>${num(e.calories,0)} <small>kcal</small></b><div>${btn("edit",icon("edit"),"btn nut-icon-button",`data-entry-id="${e.id}" aria-label="Edit food entry"`)}${btn("delete",icon("trash"),"btn nut-icon-button",`data-entry-id="${e.id}" aria-label="Remove food entry"`)}</div></div></div>`).join("")}</div>`).join("");
 const t=current.totals;
 update("nut-diary",groups+`<div class="nut-diary-footer"><span>${entries.length} food entries</span><span>Carbs: <b>${t.missing.carbs===t.food_count?"—":num(t.carbs)} g</b> · Fat: <b>${t.missing.fat===t.food_count?"—":num(t.fat)} g</b></span></div>`);
}
function syncPreferenceForm(force=false){
 if(!current)return;
 const weight=el<HTMLInputElement>("nut-weight"),kind=el<HTMLSelectElement>("nut-reference-kind"),adult=el<HTMLInputElement>("nut-adult");
 if(weight&&(force||!weight.value))weight.value=current.preferences?String(current.preferences.weight_kg):current.latest_weight?String(current.latest_weight):"";
 if(kind&&current.preferences)kind.value=current.preferences.reference_kind;
 if(adult&&current.preferences)adult.checked=true;
}
function renderFoods(){
 const filtered=foods.filter(f=>filter==="all"||f.diet===filter).sort((a,b)=>(b.nutrients.protein||0)-(a.nutrients.protein||0));
 const selected=filtered.filter(f=>(f.nutrients.protein||0)>=7).slice(0,filter==="all"?12:10);
 update("nut-food-cards",selected.map(f=>`<article class="nut-food-card"><div class="nut-food-card-top"><span class="nut-food-category"><i class="${f.diet}"></i>${f.category}</span><span class="nut-food-protein">${num(f.nutrients.protein)} g <small>protein</small></span></div><h3>${esc(f.name)}</h3><p>${esc(f.state)} · 100 g</p><div class="nut-food-card-bottom"><span>${num(f.nutrients.fiber)} g fiber · ${num(f.nutrients.calories,0)} kcal</span>${btn("suggest",icon("plus"),"btn nut-add-food",`data-food-id="${f.id}" aria-label="Log ${esc(f.name)}"`)}</div></article>`).join(""));
 document.querySelectorAll<HTMLButtonElement>("[data-nut-filter]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.nutFilter===filter)));
}
function renderHistory(history:History){
 const max=Math.max(1,...history.days.map(d=>d.protein));
 update("nut-history",`<div class="nut-history-chart"><div class="nut-history-heading"><strong>Logged protein</strong><span>grams per day</span></div><div class="nut-history-bars">${history.days.map(d=>`<div class="nut-history-column" title="${esc(dateLabel(d.date))}: ${d.food_count&&d.missing.protein<d.food_count?num(d.protein)+" g":"No protein logged"}"><div class="nut-history-bar-area"><div class="nut-history-bar ${d.food_count&&d.missing.protein<d.food_count?"":"unlogged"}" style="height:${d.food_count&&d.missing.protein<d.food_count?Math.max(3,d.protein/max*100):3}%"><span>${d.food_count&&d.missing.protein<d.food_count?num(d.protein):"—"}</span></div></div><span>${new Date(d.date+"T12:00:00").toLocaleDateString("en-IN",{weekday:"short"})}</span></div>`).join("")}</div></div><div class="nut-table-scroll"><table class="nut-history-table"><thead><tr><th>Date</th><th>Energy</th><th>Protein</th><th>Fiber</th><th>Water</th></tr></thead><tbody>${[...history.days].reverse().map(d=>`<tr><td>${esc(dateLabel(d.date))}</td>${(["calories","protein","fiber"] as NutrientKey[]).map(k=>`<td>${!d.food_count||d.missing[k]===d.food_count?"—":num(d[k],k==="calories"?0:1)+(k==="calories"?" kcal":" g")}${d.missing[k]&&d.missing[k]<d.food_count?"*":""}</td>`).join("")}<td>${d.water_count?num(d.water_ml/1000,2)+" L":"—"}</td></tr>`).join("")}</tbody></table></div><p class="nut-note">* Partial total where a meal is missing that nutrient. Dashes indicate no recorded value.</p>`);
}
async function loadDay(){
 if(!active)return;
 const ticket=++revision;const date=day;current=null;
 const label=el("nut-date-label");if(label)label.textContent=dateLabel(day);
 const input=el<HTMLInputElement>("nut-date");if(input)input.value=day;
 const next=document.querySelector<HTMLButtonElement>('[data-nut-action="next"]');if(next)next.disabled=day>=dateKey();
 update("nut-scorecard",loading());update("nut-diary",loading());update("nut-history",loading());update("nut-water-entries","");update("nut-water-total","— <span>ml logged</span>");
 try{
   const data=await request<Day>("/day?date="+date);
   if(ticket!==revision||!active)return;
   current=data;renderScore();renderDiary();syncPreferenceForm();
 }catch(error){if(ticket!==revision||!active)return;update("nut-scorecard",empty("Could not load diary",esc(errorText(error)),"info"));update("nut-diary",`<div class="nut-empty"><p>Try again when storage is available.</p>${btn("reload","Retry","btn btn-primary")}</div>`);}
 try{const h=await request<History>("/history?end="+date);if(ticket===revision&&active)renderHistory(h);}
 catch(error){if(ticket===revision&&active)update("nut-history",empty("History unavailable",esc(errorText(error)),"info"));}
}
async function loadAssigned(){
 const generation=viewGeneration;
 try{const d=(await api<{dietPlan:Diet}>("/diet",{},true)).dietPlan;if(!active||generation!==viewGeneration)return;update("nut-assigned-plan",`<div class="nut-assigned-content"><strong>${esc(d.plan_name)}</strong><p>${esc(d.dietary_preference||"Assigned plan")}</p><p>${esc(d.description||"")}</p><div class="nut-entry-nutrients"><span>Energy <b>${num(d.daily_calories)} kcal</b></span><span>Protein <b>${num(d.protein_grams)} g</b></span><span>Carbs <b>${num(d.carbs_grams)} g</b></span><span>Fat <b>${num(d.fats_grams)} g</b></span></div></div>`);}
 catch(error){if(active&&generation===viewGeneration)update("nut-assigned-plan",`<p class="nut-note">${error instanceof ApiError&&error.status===404?"No assigned plan. Your food diary is available independently.":esc(errorText(error))}</p>`);}
}
export function initNutrition(){viewGeneration++;active=true;day=dateKey();renderFoods();void loadDay();void loadAssigned();}
function formMessage(message:string,error=true){const n=el("nut-form-message");if(n){n.textContent=message;n.classList.toggle("nut-error",error);}}
function currentValues():Nutrients{
 return Object.fromEntries(nutrientKeys.map(k=>{const v=el<HTMLInputElement>("nut-val-"+k)?.value??"";return [k,v===""?null:Number(v)];})) as Nutrients;
}
function portionValues():Nutrients|null{
 const values=currentValues(),basis=el<HTMLSelectElement>("nut-basis")?.value;
 const weight=Number(el<HTMLInputElement>("nut-grams")?.value);
 if(basis==="100"&&(!Number.isFinite(weight)||weight<=0))return null;
 return basis==="100"?scaleNutrients(values,weight):values;
}
function previewPortion(){
 const values=portionValues();
 if(!values){update("nut-portion-result","Enter the portion weight to calculate your nutrients.");return;}
 if(nutrientKeys.every(k=>values[k]===null)){update("nut-portion-result","Your portion totals will appear here.");return;}
 update("nut-portion-result",`<span>Portion totals</span><div><b>${num(values.calories,0)} kcal</b><b>${num(values.protein)} g protein</b><b>${num(values.fiber)} g fiber</b></div>`);
}
function setField(id:string,value:string|number|null){const n=el<HTMLInputElement|HTMLSelectElement>(id);if(n)n.value=value==null?"":String(value);}
function pickFood(f:Food,source="reference"){
 selectedFood=f;selectedSource=source;setField("nut-food-name",f.name+" ("+f.state+")");setField("nut-grams",f.portion);setField("nut-basis","100");
 for(const key of nutrientKeys)setField("nut-val-"+key,f.nutrients[key]);
 setField("nut-food-search",f.name);update("nut-food-matches",`<div class="nut-selected-food">${icon("check")} ${esc(f.name)} · ${esc(f.state)}</div>`);previewPortion();formMessage("");
}
function findFoods(query:string){
 selectedFood=null;selectedSource="manual";
 const q=query.trim().toLowerCase();
 if(!q){update("nut-food-matches","");return;}
 const matches=foods.filter(f=>(f.name+" "+f.aliases+" "+f.state).toLowerCase().includes(q)).slice(0,6);
 update("nut-food-matches",matches.length?matches.map(f=>`<button type="button" class="nut-search-result" data-nut-action="pick-food" data-food-id="${f.id}"><span><b>${esc(f.name)}</b><small>${esc(f.state)}</small></span><span>${num(f.nutrients.protein)} g protein / 100 g</span></button>`).join(""):`<p class="nut-note">Not found? Enter the food name and the nutrient values below.</p>`);
}
function openFood(food?:Food,entry?:Entry){
 const dialog=el<HTMLDialogElement>("nut-log-dialog");if(!dialog)return;
 stopPhotoCamera();clearPhoto();
 editing=entry||null;selectedFood=null;selectedSource=entry?.source||"manual";
 el<HTMLFormElement>("nut-food-form")?.reset();update("nut-food-matches","");formMessage("");
 const title=el("nut-dialog-title");if(title)title.textContent=entry?"Edit food entry":"Log food";
 const date=el("nut-dialog-date");if(date)date.textContent=dateLabel(day);
 if(entry){setField("nut-food-name",entry.food_name);setField("nut-meal",entry.meal);setField("nut-grams",entry.grams);setField("nut-basis","portion");for(const k of nutrientKeys)setField("nut-val-"+k,entry[k]);}
 if(food)pickFood(food);
 previewPortion();if(!dialog.open)dialog.showModal();
}
function stopPhotoCamera(){
 cameraGeneration++;camera?.getTracks().forEach(t=>t.stop());camera=null;
 const video=el<HTMLVideoElement>("nut-camera-video");if(video)video.srcObject=null;
 const box=el("nut-camera-box");if(box)box.hidden=true;
}
function clearPhoto(){
 visionID++;visionBusy=false;worker?.terminate();worker=null;
 if(photoURL)URL.revokeObjectURL(photoURL);photoURL="";photo=null;const box=el("nut-photo-box");if(box)box.hidden=true;
 const img=el<HTMLImageElement>("nut-photo-preview");if(img)img.removeAttribute("src");
 const input=el<HTMLInputElement>("nut-photo-input");if(input)input.value="";
 update("nut-photo-results","");
 const button=document.querySelector<HTMLButtonElement>('[data-nut-action="identify"]');if(button)button.disabled=false;
}
async function setPhoto(blob:Blob){
 clearPhoto();const n=el("nut-photo-results");
 if(!blob.type.startsWith("image/")||blob.size>20*1024*1024){if(n)n.textContent="Choose an image smaller than 20 MB.";return;}
 const ticket=visionID;
 try{
   const bitmap=await createImageBitmap(blob);
   const canvas=document.createElement("canvas"),ratio=Math.min(1,768/Math.max(bitmap.width,bitmap.height));
   canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
   const ctx=canvas.getContext("2d");if(!ctx){bitmap.close();throw Error("Image preview unavailable.");}
   ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
   const compressed=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/jpeg",.88));
   if(ticket!==visionID||!active||!el<HTMLDialogElement>("nut-log-dialog")?.open)return;
   if(!compressed)throw Error("Unable to read photo.");
   photo=compressed;photoURL=URL.createObjectURL(photo);
   const img=el<HTMLImageElement>("nut-photo-preview");if(img)img.src=photoURL;
   const box=el("nut-photo-box");if(box)box.hidden=false;
 }catch{if(n)n.textContent="Unable to read this photo. Try a JPEG or PNG image.";}
}
async function openCamera(){
 stopPhotoCamera();const token=cameraGeneration;const box=el("nut-camera-box"),video=el<HTMLVideoElement>("nut-camera-video");
 update("nut-photo-results","Requesting camera access…");
 try{
   if(!navigator.mediaDevices?.getUserMedia)throw Error("Camera access needs a secure browser.");
   const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:1280}},audio:false});
   if(token!==cameraGeneration||!active||!video?.isConnected){stream.getTracks().forEach(t=>t.stop());return;}
   camera=stream;video.srcObject=stream;if(box)box.hidden=false;await video.play();update("nut-photo-results","");
 }catch(error){if(token===cameraGeneration)update("nut-photo-results",esc(errorText(error))+" You can upload a photo instead.");}
}
async function capture(){
 const v=el<HTMLVideoElement>("nut-camera-video");if(!v||!v.videoWidth||!v.videoHeight){update("nut-photo-results","Camera is still starting.");return;}
 const c=document.createElement("canvas");c.width=v.videoWidth;c.height=v.videoHeight;c.getContext("2d")?.drawImage(v,0,0);
 const blob=await new Promise<Blob|null>(resolve=>c.toBlob(resolve,"image/jpeg",.9));stopPhotoCamera();if(blob)await setPhoto(blob);
}
function identify(){
 if(!photo||visionBusy)return;
 const id=++visionID;visionBusy=true;
 const button=document.querySelector<HTMLButtonElement>('[data-nut-action="identify"]');if(button)button.disabled=true;
 update("nut-photo-results",'<div class="nut-loading compact"><span class="spinner"></span> Preparing food recognition…</div>');
 try{
   worker??=new Worker(new URL("./nutritionVision.worker.ts",import.meta.url),{type:"module"});
   worker.onmessage=(event:MessageEvent<{id:number;status?:string;error?:string;predictions?:{label:string;score:number}[]}>)=>{
     const r=event.data;if(r.id!==visionID||!active)return;
     if(r.status){update("nut-photo-results",`<div class="nut-loading compact"><span class="spinner"></span>${esc(r.status)}</div>`);return;}
     visionBusy=false;if(button)button.disabled=false;
     if(r.error){update("nut-photo-results",esc(r.error));return;}
     const possible=(r.predictions||[]).filter(p=>p.label!==unknownLabel).map(p=>foods.find(f=>f.vision===p.label)).filter((f):f is Food=>Boolean(f)).slice(0,3);
     const unknown=r.predictions?.[0]?.label===unknownLabel;
     if(unknown||!possible.length){update("nut-photo-results","The photo may contain a mixed meal or an unknown food. Search and log each ingredient separately.");return;}
     update("nut-photo-results",`<strong>Possible food matches</strong><p class="nut-note">Confirm one match or search manually. Enter the actual portion weight.</p>${possible.map(f=>`<button type="button" class="nut-search-result" data-nut-action="pick-photo" data-food-id="${f.id}"><span><b>${esc(f.name)}</b><small>${esc(f.state)}</small></span><span>Select</span></button>`).join("")}`);
   };
   worker.onerror=()=>{if(id===visionID){visionBusy=false;if(button)button.disabled=false;update("nut-photo-results","Recognition couldn't start. Search for the food or enter its label instead.");worker?.terminate();worker=null;}};
   worker.postMessage({id,blob:photo,labels:[...foods.map(f=>f.vision),unknownLabel]});
 }catch{visionBusy=false;if(button)button.disabled=false;update("nut-photo-results","Recognition is unavailable. Search for the food instead.");}
}
async function saveFood(form:HTMLFormElement){
 if(saveBusy)return;const values=portionValues();
 if(!values){formMessage("Enter the portion weight for per-100-g values.");return;}
 const d=new FormData(form),name=String(d.get("food_name")||"").trim(),grams=String(d.get("grams")||"");
 if(!name||nutrientKeys.every(k=>values[k]===null)){formMessage("Enter a food and at least one known nutrient.");return;}
 if(nutrientKeys.some(k=>values[k]!==null&&(!Number.isFinite(values[k])||values[k]!<0))){formMessage("Enter valid non-negative nutrient amounts.");return;}
 saveBusy=true;const button=el<HTMLButtonElement>("nut-save-food");if(button)button.disabled=true;
 const edited=editing;const date=day;const payload={date,kind:"food",food_name:name,meal:String(d.get("meal")),grams:grams?Number(grams):null,...values,source:selectedSource};
 try{await request(edited?"/entries/"+edited.id:"/entries",edited?"PUT":"POST",payload);if(active){el<HTMLDialogElement>("nut-log-dialog")?.close();showMessage(edited?"Food entry updated.":"Food logged successfully.");void loadDay();}}
 catch(error){if(active)formMessage(errorText(error));}
 finally{saveBusy=false;if(button)button.disabled=false;}
}
async function addWater(amount:number){
 if(saveBusy)return;saveBusy=true;
 if(!Number.isFinite(amount)||amount<=0||amount>5000){showMessage("Enter a valid amount of water.",true);saveBusy=false;return;}
 try{await request("/entries","POST",{date:day,kind:"water",water_ml:amount});if(active){showMessage("Water logged.");el<HTMLFormElement>("nut-water-form")?.reset();void loadDay();}}
 catch(error){if(active)showMessage(errorText(error),true);}
 finally{saveBusy=false;}
}
async function removeEntry(id:number){
 if(saveBusy||!current?.entries.some(e=>e.id===id))return;
 if(!window.confirm("Remove this entry from your diary?"))return;
 saveBusy=true;try{await request("/entries/"+id,"DELETE");if(active){showMessage("Entry removed.");void loadDay();}}catch(error){if(active)showMessage(errorText(error),true);}finally{saveBusy=false;}
}
export function stopNutrition(){active=false;viewGeneration++;revision++;stopPhotoCamera();clearPhoto();editing=null;current=null;}
document.addEventListener("close",e=>{if((e.target as HTMLElement)?.id==="nut-log-dialog"){stopPhotoCamera();clearPhoto();editing=null;}},true);
document.addEventListener("change",e=>{
 const n=e.target as HTMLInputElement;if(!active)return;
 if(n.id==="nut-date"&&/^\d{4}-\d{2}-\d{2}$/.test(n.value)&&n.value<=dateKey()){day=n.value;showMessage("");void loadDay();}
 if(n.id==="nut-photo-input"&&n.files?.[0]){stopPhotoCamera();void setPhoto(n.files[0]);}
 if(n.id==="nut-basis"){selectedSource="manual";previewPortion();}
});
document.addEventListener("input",e=>{
 if(!active)return;const n=e.target as HTMLInputElement;
 if(n.id==="nut-food-search")findFoods(n.value);
 if(n.id==="nut-food-name"&&selectedFood)selectedSource="manual";
 if(n.id.startsWith("nut-val-")){selectedSource="label";previewPortion();}
 if(n.id==="nut-grams")previewPortion();
});
document.addEventListener("submit",async e=>{
 if(!active)return;const f=e.target as HTMLFormElement;
 if(f.id==="nut-food-form"){e.preventDefault();void saveFood(f);}
 else if(f.id==="nut-water-form"){e.preventDefault();void addWater(Number(el<HTMLInputElement>("nut-water-amount")?.value));}
 else if(f.id==="nut-protein-form"){
   e.preventDefault();if(saveBusy)return;saveBusy=true;const submit=f.querySelector<HTMLButtonElement>('[type="submit"]');if(submit)submit.disabled=true;
   const data=new FormData(f);
   try{const r=await request<{preferences:Preference}>("/preferences","PUT",{weight_kg:Number(data.get("weight")),reference_kind:String(data.get("reference")),adult:data.has("adult")});if(active&&current){current.preferences=r.preferences;renderScore();showMessage("Protein reference saved.");}else if(active)void loadDay();}
   catch(error){if(active)showMessage(errorText(error),true);}finally{saveBusy=false;if(submit)submit.disabled=false;}
 }
});
document.addEventListener("click",async e=>{
 if(!active)return;const b=(e.target as HTMLElement).closest<HTMLButtonElement>("[data-nut-action],[data-nut-filter]");if(!b)return;
 if(b.dataset.nutFilter){filter=b.dataset.nutFilter as typeof filter;renderFoods();return;}
 const food=b.dataset.foodId?foods.find(f=>f.id===b.dataset.foodId):undefined,entry=current?.entries.find(r=>r.id===Number(b.dataset.entryId));
 switch(b.dataset.nutAction){
  case "open-food":openFood();break;
  case "open-scan":openFood();void openCamera();break;
  case "suggest":if(food)openFood(food);break;
  case "close-food":el<HTMLDialogElement>("nut-log-dialog")?.close();break;
  case "pick-food":if(food)pickFood(food);break;
  case "pick-photo":if(food){pickFood(food,"photo");setField("nut-grams","");previewPortion();}break;
  case "open-camera":void openCamera();break;
  case "capture":void capture();break;
  case "stop-camera":stopPhotoCamera();break;
  case "clear-photo":clearPhoto();break;
  case "identify":identify();break;
  case "water":void addWater(Number(b.dataset.amount));break;
  case "edit":if(entry&&entry.kind==="food")openFood(undefined,entry);break;
  case "delete":if(entry)void removeEntry(entry.id);break;
  case "prev":case "next":case "today":{const date=b.dataset.nutAction==="today"?dateKey():offsetDay(day,b.dataset.nutAction==="prev"?-1:1);if(date<=dateKey()){day=date;showMessage("");void loadDay();}break;}
  case "reload":void loadDay();break;
  case "clear-reference":
    if(saveBusy||!window.confirm("Remove your saved protein reference?"))break;saveBusy=true;
    try{await request("/preferences","DELETE");if(active&&current){current.preferences=null;el<HTMLFormElement>("nut-protein-form")?.reset();renderScore();showMessage("Reference removed.");}}catch(error){if(active)showMessage(errorText(error),true);}finally{saveBusy=false;}break;
 }
});
