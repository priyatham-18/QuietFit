import "./style.css";
import { renderAILab, initAILab } from "./aiLab";
import { stopPose } from "./poseCoach";
import { renderNutrition,initNutrition,stopNutrition } from "./nutrition";
import { muscleMode, setMuscleMode, renderMuscleExplorer, renderWorkoutViewToggle } from "./muscleExplorer";
import { showLogin } from "./login";
import { api, ApiError, clearSession, getCachedUser, getToken, type User } from "./api";
import { brand, icon, esc, fmtDate, numberValue as num } from "./ui";
import "./premium.css";

type Availability = { maxCapacity: number; currentOccupancy: number; availableSpots: number; occupancyPercentage: number; status: string };
type Workout = { id: number; name: string; description?: string; difficulty?: string; duration_minutes?: number; calories_burned?: number; category?: string; set_count?: number; rep_range?: string; equipment?: string; target_muscles?: string };
type Progress = { id: number; weight?: number | null; bmi?: number | null; body_fat?: number | null; waist_cm?: number | null; chest_cm?: number | null; workout_score?: number | null; recorded_at: string };
type Visit = { id:number; check_in:string; check_out:string|null };
type Attendance = { activeVisit:Visit|null; visits:Visit[] };
type Membership = { membership_type: string; start_date: string; end_date: string; status: string };
type Resource<T> = { data: T | null; status: "idle"|"loading"|"ready"|"empty"|"error"; message: string };
const resource = <T>(): Resource<T> => ({ data:null, status:"idle", message:"" });
const availability = resource<Availability>();
const workouts = resource<Workout[]>();
const progress = resource<Progress[]>();
const attendance = resource<Attendance>();
let attendanceBusy = false;
const membership = resource<Membership>();
const profile = resource<User>();
const app = document.querySelector<HTMLDivElement>("#app")!;
const pages = [
  ["dashboard","Overview"], ["attendance","Gym visits"], ["workouts","Workouts"], ["ai","AI Studio"], ["progress","Progress"], ["nutrition","Nutrition"], ["membership","Membership"], ["profile","Profile"],
] as const;
type Page = typeof pages[number][0];
let activeRoute = "";
let workoutFilter = "all";
let workoutSearch = "";
let activeWorkout: Workout | null = null;
let startedAt: number | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
let updatedAt: Date | null = null;
let toastTimer: ReturnType<typeof setTimeout> | undefined;

function toast(message: string) {
  document.querySelector(".toast")?.remove();
  const el = document.createElement("div");
  el.className = "toast";
  el.setAttribute("role", "status");
  el.textContent = message;
  document.body.append(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), 3200);
}
function logout() {
  clearSession();
  location.replace("#home");
  location.reload();
}
function authLost() {
  clearSession();
  location.replace("#signin");
  location.reload();
}
function loggedIn() { return Boolean(getToken()); }
function currentUser() { return profile.data || getCachedUser() || { name:"Member", email:"", role:"member" }; }
function isPage(value: string): value is Page { return pages.some(([key]) => key === value); }
function statusText(value: string) { return value ? value.charAt(0).toUpperCase() + value.slice(1).toLowerCase() : "Unknown"; }
function loadingBlock(label: string) { return `<div class="empty loading-state"><span class="spinner"></span><p>Loading ${esc(label)}…</p></div>`; }
function emptyBlock(label: string, detail: string, action?: string) {
  return `<div class="empty state-box">${icon("info")}<strong>${esc(label)}</strong><p>${esc(detail)}</p>${action ? `<button class="btn btn-secondary" data-action="${action}">${icon("refresh")} Retry</button>` : ""}</div>`;
}
function showResource<T>(r: Resource<T>, label: string, retry: string, draw: (data:T)=>string) {
  if ((r.status === "loading" && !r.data) || r.status === "idle") return loadingBlock(label);
  if (r.status === "error") return emptyBlock(`Couldn't load ${label}`, r.message || "Please try again.", retry);
  if (!r.data) return emptyBlock(`No ${label} found`, r.message || "Your information will appear here when available.");
  return draw(r.data);
}
function refreshContent() {
  if (activeRoute === "home") {
    const peek = document.querySelector("#home-occupancy");
    if (peek) {
      const restoreFocus = peek.contains(document.activeElement);
      peek.innerHTML = homePeek();
      if (restoreFocus) peek.querySelector("button")?.focus({preventScroll:true});
    }
  } else if (isPage(activeRoute) && activeRoute!=="ai" && activeRoute!=="nutrition") {
    const region = document.querySelector<HTMLElement>("#page-body");
    if (region && !(activeRoute==="workouts" && muscleMode()==="explorer" && region.querySelector("#muscle-explorer"))) region.innerHTML = renderPage(activeRoute);
    const sidebarName = document.querySelector("#sidebar-name");
    if (sidebarName) sidebarName.textContent = currentUser().name;
  }
}
async function load<T>(r: Resource<T>, request:()=>Promise<T>, authenticated = false, force = false) {
  if (r.status === "loading" || (!force && r.status !== "idle")) return;
  r.status = "loading";
  r.message = "";
  refreshContent();
  try {
    r.data = await request();
    r.status = "ready";
  } catch (error) {
    if (authenticated && error instanceof ApiError && error.status === 401) {
      authLost(); return;
    }
    r.data = null;
    if (error instanceof ApiError && error.status === 404) {
      r.status = "empty";
      r.message = error.message;
    } else {
      r.status = "error";
      r.message = error instanceof Error ? error.message : "Unable to connect to QuietFit.";
    }
  }
  refreshContent();
}
function loadAvailability(force=false) {
  return load(availability, async () => {
    const data = await api<Availability>("/availability");
    if (!Number.isFinite(Number(data.occupancyPercentage)) || !Number.isFinite(Number(data.currentOccupancy))) {
      throw new Error("The gym has not provided valid occupancy information.");
    }
    updatedAt = new Date();
    return data;
  }, false, force);
}
function loadWorkouts(force=false) {
  return load(workouts, async () => {
    const response = await api<{workouts: Workout[]}|Workout[]>("/workouts");
    return Array.isArray(response) ? response : response.workouts || [];
  }, false, force);
}
function loadProgress(force=false) {
  return load(progress, async () => {
    const data = await api<{progress: Progress[]}>("/progress", {}, true);
    return Array.isArray(data.progress) ? data.progress : [];
  }, true, force);
}
function loadAttendance(force=false) {
  return load(attendance, () => api<Attendance>("/attendance", {}, true), true, force);
}
function loadMembership(force=false) {
  return load(membership, async () => (await api<{membership:Membership}>("/membership", {}, true)).membership, true, force);
}
function loadProfile(force=false) {
  return load(profile, async () => {
    const result = await api<{user:User}>("/users/profile", {}, true);
    localStorage.setItem("quietfit_user", JSON.stringify(result.user));
    return result.user;
  }, true, force);
}
function ring(value?: number) {
  const n = value !== undefined && Number.isFinite(Number(value)) ? Number(value) : null;
  const display = n === null ? "—" : `${Math.round(n)}%`;
  const fill = n === null ? 0 : Math.min(100, Math.max(0, n));
  return `<div class="ring" style="--pct:${fill}%"><div class="ringinner"><strong>${display}</strong><small>occupied</small></div></div>`;
}
function homePeek() {
  const { data, status } = availability;
  const pending = status === "loading" || status === "idle";
  const label = pending ? "Checking…" : data ? "Live" : "Offline";
  const checked = updatedAt?.toLocaleTimeString("en-IN", {hour:"numeric", minute:"2-digit", second:"2-digit"});
  return `<div class="peek-top"><span>Gym occupancy</span>
    <span class="tag ${data ? "" : "unavailable"}">${data && !pending ? '<span class="dot"></span>' : ""}${label}</span></div>
    <div class="peek-row">${ring(data?.occupancyPercentage)}
      <div>${data ? `<strong>${num(data.availableSpots)} free</strong><p>${num(data.currentOccupancy)} of ${num(data.maxCapacity)} inside<br>${esc(statusText(data.status))}</p>` :
        pending ? "<strong>Checking capacity</strong>" : "<strong>Status unavailable</strong><p>Try again in a moment.</p>"}</div>
    </div>
    <div class="capacity-foot"><span>${data && checked ? "Updated " + checked : "Updates every 30s"}</span>
      <button type="button" class="text-action" data-action="refresh-availability" aria-disabled="${pending}">${icon("refresh")} Refresh</button>
    </div>`;
}

const highlights = [
  ["attendance", "Gym visits", "Check capacity before you leave and keep a record of your visits."],
  ["workouts", "Workout library", "Choose a training day and explore exercises by muscle group."],
  ["ai", "AI Studio", "Use the camera coach to review your form as you train."],
  ["nutrition", "Daily nutrition", "Log meals and water, then check your protein and fibre totals."],
  ["progress", "Body measurements", "Compare your latest measurements with previous entries."],
  ["membership", "Membership", "Check your plan and see when your membership expires."]
] as const;

function home() {
  const account = loggedIn();
  return `<header class="topnav"><nav class="wrap navinner" aria-label="Main">${brand()}
    <div class="navlinks"><a href="#home" data-scroll="home-occupancy">Gym occupancy</a><a href="#home" data-scroll="features">Features</a></div>
    <div class="navactions"><a class="btn btn-ghost" href="${account?"#dashboard":"#signin"}">${account?"Dashboard":"Sign in"}</a><a class="btn btn-primary" href="${account?"#workouts":"#register"}">${account?"Workouts":"Get started"}</a></div>
  </nav></header>
  <main class="public-main">
    <section class="hero wrap" id="availability">
      <div class="hero-frame">
        <div class="hero-photo"></div>
        <div class="hero-text">
          <div class="eyebrow">QuietFit / Gym planner</div>
          <h1>Find your<br><span>quiet hour.</span></h1>
          <p>See how busy the gym is before you leave. Pick a workout and track your progress after each visit.</p>
          <div class="hero-buttons">
            <a class="btn btn-primary" href="${account?"#dashboard":"#register"}">${account?"Open dashboard":"Create account"} ${icon("chevron")}</a>
            <a class="btn btn-ghost" href="#home" data-scroll="features">Explore features</a>
          </div>
        </div>
        <aside class="hero-peek" id="home-occupancy" aria-label="Gym occupancy">${homePeek()}</aside>
      </div>
    </section>
    <section class="wrap training-tools" id="features">
      <div class="section-heading"><h2>Your training toolkit</h2>
        <p>${account?"Choose a tool to open it in your dashboard.":"Sign in to use these tools and save your training history."}</p>
      </div>
      <div class="features">${highlights.map(([route,title,detail],i) => `
        <a class="card feature-card" href="#${account?route:"signin"}" aria-label="${account?"Open":"Sign in to use"} ${title}">
          <div class="tool-head"><div class="symbol">${icon(route)}</div><span>0${i+1}</span></div>
          <h3>${title} ${icon("chevron")}</h3><p>${detail}</p>
        </a>`).join("")}</div>
    </section>
  </main>
  <footer class="footer"><div class="wrap">${brand()}<a class="text-action" href="#home" data-scroll="availability">Back to top ↑</a></div></footer>`;
}
function navLinks(active:Page) {
  const groups = [
    {label:"Training",keys:["dashboard","attendance","workouts","ai"]},
    {label:"Wellness",keys:["progress","nutrition"]},
    {label:"Account",keys:["membership","profile"]},
  ];
  return groups.map(g=>`<div class="nav-group"><div class="side-label">${g.label}</div><div class="side-nav">${pages.filter(([key])=>g.keys.includes(key)).map(([key,label])=>`<a class="side-link ${key===active?"active":""}" href="#${key}" ${key===active?'aria-current="page"':""}>${icon(key)}<span>${label}</span>${key===active?'<span class="active-nav-dot" aria-hidden="true"></span>':""}</a>`).join("")}</div></div>`).join("");
}
function shell(active:Page) {
  const user = currentUser();
  const title = pages.find(([k])=>k===active)?.[1];
  return `<div class="appshell"><aside class="side">${brand()}<nav class="workspace-nav" aria-label="Dashboard navigation">${navLinks(active)}</nav>
    <div class="side-bottom"><a href="#home" class="side-link">${icon("home")} Website</a><button class="side-link" data-action="logout">${icon("logout")} Sign out</button><div class="side-profile"><div class="avatar">${esc(user.name.charAt(0).toUpperCase()||"Q")}</div><div><b id="sidebar-name">${esc(user.name)}</b><div class="tiny">${esc(statusText(user.role||"member"))}</div></div></div></div></aside>
    <div class="main"><header class="apptop"><div class="crumb-wrap"><button class="mobile-menu" data-action="menu" aria-label="Open navigation">${icon("menu")}</button><div class="crumb"><span class="crumb-home">QuietFit</span>${icon("chevron")}<strong>${title}</strong></div></div>
      <div class="apptop-actions"><form class="searchbox" id="global-search">${icon("search")}<input name="search" placeholder="Search workouts" aria-label="Search workouts" autocomplete="off"></form><a href="#profile" class="avatar mini-avatar" aria-label="Profile">${esc(user.name.charAt(0).toUpperCase()||"Q")}</a></div></header>
    <main class="content page-${active}" id="page-body">${renderPage(active)}</main></div>
    <div class="mobile-drawer" id="drawer"><div class="mobile-drawer-inner"><div class="between">${brand()}<button class="mobile-menu" data-action="close-menu" aria-label="Close navigation">${icon("close")}</button></div><nav class="workspace-nav" aria-label="Mobile navigation">${navLinks(active)}</nav><a href="#home" class="side-link">${icon("home")} Website</a><button class="side-link" data-action="logout">${icon("logout")} Sign out</button></div></div></div>
    <dialog class="workout-dialog" id="workout-dialog"><div id="workout-detail"></div></dialog>
    <dialog class="workout-dialog measurement-dialog" id="progress-dialog" aria-labelledby="measurement-title">
      <div class="between"><h2 id="measurement-title">Log your progress</h2><button class="btn btn-ghost small-btn" aria-label="Close measurement form" data-action="close-progress">${icon("close")}</button></div>
      <p class="detail-description">Enter the measurements you want to record. Leave other fields blank.</p>
      <form id="measurement-form">
        <div class="measurement-fields">
          <label class="field">Weight (kg)<input name="weight" type="number" min="1" max="1000" step="0.1" placeholder="Optional"></label>
          <label class="field">BMI<input name="bmi" type="number" min="1" max="150" step="0.1" placeholder="Optional"></label>
          <label class="field">Body fat (%)<input name="body_fat" type="number" min="0" max="100" step="0.1" placeholder="Optional"></label>
          <label class="field">Waist (cm)<input name="waist_cm" type="number" min="1" max="500" step="0.1" placeholder="Optional"></label>
          <label class="field">Chest (cm)<input name="chest_cm" type="number" min="1" max="500" step="0.1" placeholder="Optional"></label>
          <label class="field">Workout score (0–100)<input name="workout_score" type="number" min="0" max="100" step="1" placeholder="Optional"></label>
        </div>
        <p class="auth-message" id="measurement-message" role="status"></p>
        <button class="btn btn-primary" type="submit" id="save-measurement">Save measurements</button>
      </form>
    </dialog>`;
}
const intro = (title:string, subtitle:string, extra="") => `<div class="page-intro"><div><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div>${extra}</div>`;
function occupancyPanel() {
  const detail = showResource(availability, "gym availability", "refresh-availability", data => {
    const pct = Math.min(100, Math.max(0, Number(data.occupancyPercentage)));
    return `<div class="occupancy-content">${ring(data.occupancyPercentage)}<div><h3>${num(data.currentOccupancy)} people</h3><p>${num(data.availableSpots)} spaces available<br>${esc(statusText(data.status))}</p></div></div>
    <div class="between tiny"><span>Capacity used</span><strong>${num(data.currentOccupancy)} / ${num(data.maxCapacity)}</strong></div><div class="capacity"><span style="width:${pct}%"></span></div>
    <div class="schedule-call" style="margin-top:18px">${icon("clock")}<div><b>${esc(statusText(data.status))} right now</b><span>Updated ${updatedAt?.toLocaleTimeString("en-IN",{hour:"numeric", minute:"2-digit"}) || "just now"}</span></div></div>`;
  });
  return `<article class="card occupancy-card"><div class="card-head"><div><h3>Gym occupancy</h3><p>Current gym availability</p></div><button class="btn btn-ghost small-btn" data-action="refresh-availability" aria-label="Refresh gym occupancy">${icon("refresh")}</button></div>${detail}</article>`;
}
function visitDate(value:string) {
  return new Date(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value) ? value.replace(" ","T")+"Z" : value);
}
function visitTime(value:string) {
  const date = visitDate(value);
  return Number.isNaN(date.valueOf()) ? "—" : date.toLocaleString("en-IN",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit"});
}
function visitMinutes(visit:Visit) {
  if (!visit.check_out) return null;
  const minutes = Math.round((visitDate(visit.check_out).valueOf()-visitDate(visit.check_in).valueOf())/60000);
  return Number.isFinite(minutes) && minutes>=0?minutes:null;
}
function attendancePanel() {
  return `<article class="card visit-card"><div class="card-head"><div><h3>Gym check-in</h3><p>Your visit status</p></div><a class="text-action" href="#attendance">Visit history</a></div>
    ${showResource(attendance,"visit status","refresh-attendance",data=>{
      const active=data.activeVisit;
      return `<div class="visit-status"><div class="visit-symbol ${active?"checked-in":""}">${icon(active?"check":"calendar")}</div><div><h3>${active?"You're checked in":"Ready for your next session?"}</h3><p>${active?"Checked in "+esc(visitTime(active.check_in)):"Check in when you arrive at the gym."}</p></div></div>
      <button class="btn ${active?"btn-secondary":"btn-primary"} visit-action" data-action="${active?"check-out":"check-in"}" ${attendanceBusy?"disabled":""}>${icon(active?"logout":"check")} ${attendanceBusy?"Updating…":active?"Check out":"Check in"}</button>`;
    })}</article>`;
}
function attendancePage() {
  const visits=attendance.data?.visits||[];
  const completed=visits.filter(v=>v.check_out);
  const mins=completed.map(visitMinutes).filter((v):v is number=>v!==null);
  const total=mins.reduce((sum,n)=>sum+n,0);
  return intro("Gym visits","Check in when you arrive and review your recent visits.",`<button class="btn btn-ghost small-btn" data-action="refresh-attendance">${icon("refresh")} Refresh</button>`)+
    `<div class="dash-overview">${attendancePanel()}${occupancyPanel()}</div>
    <div class="metrics visit-metrics">${metric("calendar","Recent visits",attendance.data?String(visits.length):"—","Up to 30 latest visits")}${metric("check","Completed visits",attendance.data?String(completed.length):"—","In recent history")}${metric("clock","Gym time",attendance.data?Math.floor(total/60)+"h "+total%60+"m":"—","Completed recent visits")}</div>
    <article class="card"><div class="card-head"><div><h3>Visit history</h3><p>Your last 30 visits</p></div></div>${showResource(attendance,"visits","refresh-attendance",data=>data.visits.length?data.visits.map(v=>`<div class="record-row visit-record"><div class="row-main"><div class="tile-icon">${icon(v.check_out?"check":"clock")}</div><div><b>${esc(visitTime(v.check_in))}</b><small>${v.check_out?"Checked out "+esc(visitTime(v.check_out)):"Currently checked in"}</small></div></div><span class="tag">${v.check_out?(visitMinutes(v)??"—")+" min":"Active"}</span></div>`).join(""):emptyBlock("No visits yet","Your check-ins will appear here."))}</article>`;
}
async function updateAttendance(action:"check-in"|"check-out") {
  if (attendanceBusy) return;
  attendanceBusy=true; refreshContent();
  try {
    const result=await api<{message:string}>("/attendance/"+action,{method:"POST"},true);
    toast(result.message);
  } catch(error) {
    if(error instanceof ApiError && error.status===401) { authLost(); return; }
    toast(error instanceof Error?error.message:"Unable to update your visit.");
  } finally {
    attendanceBusy=false;
    await Promise.all([loadAttendance(true),loadAvailability(true)]);
    refreshContent();
  }
}
function sortedProgress(data:Progress[]) { return [...data].sort((a,b)=>new Date(b.recorded_at).valueOf()-new Date(a.recorded_at).valueOf()); }
function latestProgress() { return progress.data?.length ? sortedProgress(progress.data)[0] : null; }
function metric(i:string,label:string,value:string,sub:string) { return `<div class="card metric metric-${i}"><div class="metric-label"><span>${esc(label)}</span><span class="metric-icon">${icon(i)}</span></div><strong>${esc(value)}</strong><small>${esc(sub)}</small></div>`; }
function weightChart(data:Progress[]) {
  const records = sortedProgress(data).filter(r=>r.weight!=null && Number.isFinite(Number(r.weight))).slice(0,10).reverse();
  if (!records.length) return emptyBlock("No weight records", "Your recorded body weight will appear here.");
  const values=records.map(r=>Number(r.weight)); const low=Math.min(...values), high=Math.max(...values);
  const axisMin=Math.max(0,Math.floor(low-1)), axisMax=Math.ceil(high+1);
  return `<div class="weight-chart"><div class="weight-axis"><span>${axisMax} kg</span><span>${((axisMax+axisMin)/2).toFixed(1)} kg</span><span>${axisMin} kg</span></div><div class="weight-plot"><div class="chart-bars" role="img" aria-label="Recorded weight history">${records.map((r,i)=>`<div class="bar-group"><div class="bar low" style="height:${Math.max(3,100*(values[i]-axisMin)/(axisMax-axisMin))}%" title="${esc(fmtDate(r.recorded_at))}: ${values[i]} kg" aria-label="${esc(fmtDate(r.recorded_at))}: ${values[i]} kg"><span class="bar-value">${values[i]}</span></div></div>`).join("")}</div><div class="bar-labels">${records.map((r,i)=>`<span>${i%2===0||records.length<6?esc(new Date(r.recorded_at).toLocaleDateString("en-IN",{day:"numeric",month:"short"})):"·"}</span>`).join("")}</div></div></div>`;
}
function progressHistory(data:Progress[], limit?:number) {
  const records=sortedProgress(data).slice(0,limit);
  if (!records.length) return emptyBlock("No progress records yet","Your recorded measurements will appear here.");
  return records.map(r=>`<div class="record-row"><div class="row-main"><div class="tile-icon">${icon("scale")}</div><div><b>${num(r.weight,1)} kg</b><small>${esc(fmtDate(r.recorded_at))} · BMI ${num(r.bmi,1)} · Body fat ${num(r.body_fat,1)}%</small></div></div><span class="tag">Score ${num(r.workout_score)}</span></div>`).join("");
}
function dashboard() {
  const latest=latestProgress();
  const current=availability.data;
  const occupancyLine=current ? `${num(current.availableSpots)} spaces available at your gym right now.` : "Check live availability, then choose the session that works for you.";
  const shortcuts = [
    ["workouts","Explore workouts","Find exercises by muscle group","#workouts"],
    ["nutrition","Log your nutrition","Meals, protein and hydration","#nutrition"],
    ["progress","Log measurements","Record your latest progress",""],
  ];
  return intro(`Welcome, ${currentUser().name.split(" ")[0] || "Member"}.`,"Here’s your fitness overview.",`<div class="datebox">${icon("calendar")} ${new Date().toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"long"})}</div>`) + `
    <div class="overview-lead"><section class="dash-banner"><div class="dash-banner-copy"><h2>Train on<br>your terms<span>.</span></h2><p>${esc(occupancyLine)}</p><div class="dash-banner-actions"><a href="#ai" class="btn btn-primary">${icon("calendar")} Plan a session ${icon("chevron")}</a></div></div></section>${occupancyPanel()}</div>
    <div class="quick-action-grid">${shortcuts.map(([i,h,p,link])=>`${link?`<a href="${link}"`:'<button type="button" data-action="open-progress"'} class="quick-action quick-${i}"><span class="quick-icon">${icon(i)}</span><span class="quick-copy"><strong>${h}</strong><small>${p}</small></span><span class="quick-arrow">${icon("chevron")}</span>${link?"</a>":"</button>"}`).join("")}</div>
    <div class="dashboard-section-title"><div><h2>Your progress</h2><p>Latest recorded measurements</p></div><a href="#progress" class="text-action">View history ${icon("chevron")}</a></div>
    <div class="metrics">${metric("scale","Body weight",latest&&latest.weight!=null?num(latest.weight,1)+" kg":"—","Last recorded")}${metric("activity","BMI",latest?num(latest.bmi,1):"—","Last recorded")}${metric("target","Body fat",latest&&latest.body_fat!=null?num(latest.body_fat,1)+"%":"—","Last recorded")}${metric("progress","Workout score",latest&&latest.workout_score!=null?num(latest.workout_score)+" / 100":"—","Last recorded")}</div>
    <div class="dash-overview dashboard-insights"><article class="card"><div class="card-head"><div><h3>Weight history</h3><p>Based on your recorded check-ins</p></div><a href="#progress" class="text-action">View progress ${icon("chevron")}</a></div>${showResource(progress,"progress","refresh-progress",weightChart)}</article>${attendancePanel()}</div>
    <div class="dash-lower"><article class="card"><div class="card-head"><div><h3>Workout library</h3><p>Find your next exercise</p></div><a class="text-action" href="#workouts">View all ${icon("chevron")}</a></div>${showResource(workouts,"workouts","refresh-workouts",data=>data.length?data.slice(0,3).map(w=>`<div class="workout-row"><div class="row-main"><div class="tile-icon">${icon("workouts")}</div><div><b>${esc(w.name)}</b><small>${esc(w.difficulty || "Workout")} · ${w.set_count!=null?num(w.set_count)+" sets":num(w.duration_minutes)+" min"}</small></div></div><button class="btn btn-ghost small-btn" data-action="open-workout" data-id="${esc(w.id)}">View ${icon("chevron")}</button></div>`).join(""):emptyBlock("No workouts yet","Available workouts will appear here."))}</article>
    <article class="card"><div class="card-head"><div><h3>Recent measurements</h3><p>Your recorded progress</p></div><a href="#progress" class="text-action">View history ${icon("chevron")}</a></div>${showResource(progress,"progress","refresh-progress",d=>progressHistory(d,3))}</article></div>`;
}
function workoutCards(all:Workout[]) {
  const list=all.filter(w=>{
    const search=[w.name,w.description,w.difficulty,w.category,w.equipment,w.target_muscles,w.duration_minutes,w.calories_burned].join(" ").toLowerCase();
    return (!workoutSearch || search.includes(workoutSearch.toLowerCase().trim())) && (workoutFilter==="all" || String(w.difficulty||"").toLowerCase()===workoutFilter);
  });
  if (!list.length) return emptyBlock("No matching workouts","Try a different search or difficulty filter.");
  return `<div class="library-result-heading"><span>${list.length} ${list.length===1?"exercise":"exercises"}</span></div><div class="workout-grid">${list.map(w=>{
    const group=["push","pull","legs","core"].includes(w.category||"")?w.category!:"general";
    return `<article class="card exercise-card exercise-${group}"><div class="exercise-card-header"><div class="tile-icon">${icon(group==="core"?"target":group==="legs"?"activity":"workouts")}</div><span class="tag">${esc(statusText(w.difficulty||"Workout"))}</span></div><div class="exercise-card-title"><span class="exercise-category">${esc(statusText(group))}</span><h3>${esc(w.name)}</h3>${w.target_muscles?`<span class="exercise-target">${esc(w.target_muscles)}</span>`:""}</div><p>${esc(w.description||"")}</p><div class="workout-meta">${w.set_count!=null&&w.rep_range?`<div>${icon("workouts")} ${num(w.set_count)} sets · ${esc(w.rep_range)}</div>`:`<div>${icon("clock")} ${num(w.duration_minutes)} min</div>`}${w.equipment?`<div>${icon("target")} ${esc(w.equipment)}</div>`:""}</div><button class="btn btn-secondary" data-action="open-workout" data-id="${esc(w.id)}">View exercise ${icon("chevron")}</button></article>`;
  }).join("")}</div>`;

}
function workoutsPage() {
  const filters = ["all","beginner","intermediate","advanced"];
  return intro("Workouts","Choose a muscle group or explore your workout library.",`<button class="btn btn-ghost small-btn" data-action="refresh-workouts">${icon("refresh")} Refresh</button>`) + renderWorkoutViewToggle() + (muscleMode()==="explorer" ? renderMuscleExplorer() : `
    <div class="workout-toolbar"><div class="searchbox">${icon("search")}<input id="workout-search" aria-label="Search workout library" placeholder="Search exercise, muscle or equipment" value="${esc(workoutSearch)}"></div><div class="tabs">${filters.map(f=>`<button class="tab ${workoutFilter===f?"active":""}" data-action="filter" data-value="${f}">${statusText(f)}</button>`).join("")}</div></div>
    <div id="workout-results">${showResource(workouts,"workouts","refresh-workouts",workoutCards)}</div>`);
}

function progressPage() {
  const latest=latestProgress();
  return intro("Your progress","Record measurements and review your personal history.",`<button class="btn btn-primary" data-action="open-progress">${icon("progress")} Log measurements</button>`) + `
    <div class="metrics">${metric("scale","Weight",latest?num(latest.weight,1)+" kg":"—","Latest measurement")}${metric("activity","BMI",latest?num(latest.bmi,1):"—","Latest measurement")}${metric("target","Body fat",latest?num(latest.body_fat,1)+"%":"—","Latest measurement")}${metric("progress","Workout score",latest?num(latest.workout_score)+" / 100":"—","Latest score")}</div>
    <article class="card" style="margin-bottom:16px"><div class="card-head"><div><h3>Weight history</h3><p>Latest check-ins</p></div><span class="tag">${latest?esc(fmtDate(latest.recorded_at)):"No records"}</span></div>${showResource(progress,"progress","refresh-progress",weightChart)}</article>
    <div class="dash-lower"><article class="card"><div class="card-head"><h3>Body measurements</h3></div><div class="record-row"><span class="tiny">Waist</span><strong>${latest?num(latest.waist_cm,1)+" cm":"—"}</strong></div><div class="record-row"><span class="tiny">Chest</span><strong>${latest?num(latest.chest_cm,1)+" cm":"—"}</strong></div><div class="record-row"><span class="tiny">Last recorded</span><strong>${latest?esc(fmtDate(latest.recorded_at)):"—"}</strong></div></article>
    <article class="card"><div class="card-head"><h3>Check-in history</h3><span class="tag">${progress.data?.length ?? 0} records</span></div>${showResource(progress,"progress","refresh-progress",d=>progressHistory(d))}</article></div>`;
}
function membershipPage() {
  return intro("Membership","Manage and review your membership details.",`<button class="btn btn-ghost small-btn" data-action="refresh-membership">${icon("refresh")} Refresh</button>`) +
    `<article class="card membership-detail-card">${showResource(membership,"membership","refresh-membership",m=>`<div class="card-head"><span class="tag">${esc(statusText(m.status))}</span><div class="tile-icon">${icon("membership")}</div></div><h2 class="plan">${esc(m.membership_type)}</h2><div class="record-row"><span class="tiny">Status</span><b>${esc(statusText(m.status))}</b></div><div class="record-row"><span class="tiny">Start date</span><b>${esc(fmtDate(m.start_date))}</b></div><div class="record-row"><span class="tiny">End date</span><b>${esc(fmtDate(m.end_date))}</b></div>`)}</article>`;
}
function profilePage() {
  return intro("Your profile","View your QuietFit account details.",`<button class="btn btn-ghost small-btn" data-action="refresh-profile">${icon("refresh")} Refresh</button>`) + `
    <div class="forms-grid"><article class="card">${showResource(profile,"profile","refresh-profile",u=>`<div class="row-main"><div class="avatar">${esc(u.name.charAt(0).toUpperCase())}</div><div><b>${esc(u.name)}</b><small>${esc(statusText(u.role||"member"))}</small></div></div><div class="record-row"><span class="tiny">Full name</span><strong>${esc(u.name)}</strong></div><div class="record-row"><span class="tiny">Email address</span><strong>${esc(u.email)}</strong></div><div class="record-row"><span class="tiny">Role</span><span class="tag">${esc(statusText(u.role||"member"))}</span></div>`)}</article>
    <article class="card"><h3>Account</h3><p class="tiny account-copy">Sign out of your QuietFit session on this device.</p><button class="btn btn-ghost" data-action="logout">${icon("logout")} Sign out</button></article></div>`;
}
function renderPage(page:Page) {
  const renderers:Record<Page,()=>string>={dashboard,attendance:attendancePage,workouts:workoutsPage,ai:renderAILab,progress:progressPage,nutrition:renderNutrition,membership:membershipPage,profile:profilePage};
  return renderers[page]();
}
function startLoads(route:string) {
  if (route==="home") void loadAvailability(true);
  if (route==="dashboard") { void loadAvailability(); void loadProgress(); void loadWorkouts(); void loadProfile(); void loadAttendance(); }
  if (route==="attendance") { void loadAvailability(); void loadAttendance(); }
  if (route==="workouts") void loadWorkouts();
  if (route==="ai") initAILab();
  if (route==="progress") void loadProgress();
  if (route==="nutrition") initNutrition();
  if (route==="membership") void loadMembership();
  if (route==="profile") void loadProfile();
}
function render() {
  let route=location.hash.slice(1)|| (loggedIn()?"dashboard":"home");
  if (isPage(route) && !loggedIn()) { route="signin"; history.replaceState(null,"","#signin"); }
  if ((route==="signin"||route==="register") && loggedIn()) { route="dashboard"; history.replaceState(null,"","#dashboard"); }
  if (!isPage(route)&&!["home","signin","register"].includes(route)) route="home";
  if(activeRoute==="ai")stopPose();
  if(activeRoute==="nutrition")stopNutrition();
  activeRoute=route;
  document.title = route==="home"?"QuietFit — Train smarter.": `${pages.find(([key])=>key===route)?.[1] || (route==="register"?"Create account":"Sign in")} | QuietFit`;
  clearInterval(timer);
  activeWorkout=null;
  startedAt=null;
  if (route==="signin"||route==="register") showLogin(route==="register");
  else if (isPage(route)) app.innerHTML=shell(route);
  else app.innerHTML=home();
  startLoads(route);
}
function refreshWorkoutCards() {
  const region=document.querySelector("#workout-results");
  if (region) region.innerHTML=showResource(workouts,"workouts","refresh-workouts",workoutCards);
}
function closeWorkout() {
  document.querySelector<HTMLDialogElement>("#workout-dialog")?.close();
  clearInterval(timer);
  startedAt=null; activeWorkout=null;
}
function renderWorkoutDetail(workout:Workout) {
  const detail=document.querySelector("#workout-detail");
  if (!detail) return;
  detail.innerHTML=`<div class="between"><span class="tag">${esc(statusText(workout.difficulty||"Workout"))}</span><button class="btn btn-ghost small-btn" aria-label="Close workout" data-action="close-workout">${icon("close")}</button></div><div class="tile-icon detail-icon">${icon("workouts")}</div><h2>${esc(workout.name)}</h2><p class="detail-description">${esc(workout.description||"")}</p><div class="detail-stats"><div><small>Duration</small><strong>${num(workout.duration_minutes)} min</strong></div><div><small>Estimated calories</small><strong>${num(workout.calories_burned)} kcal</strong></div></div>
    ${startedAt===null?`<button class="btn btn-primary" data-action="begin-workout">Begin workout</button>`:`<div class="session-clock" id="session-clock">00:00</div><p class="tiny">Session timer runs locally in this tab. It does not create a backend workout record.</p><button class="btn btn-primary" data-action="finish-workout">Finish workout</button>`}`;
}
function openWorkout(id:number) {
  const workout=workouts.data?.find(w=>w.id===id);
  const dialog=document.querySelector<HTMLDialogElement>("#workout-dialog");
  if (!workout||!dialog) return;
  activeWorkout=workout; startedAt=null; renderWorkoutDetail(workout);
  dialog.showModal();
  dialog.addEventListener("close",()=>{ clearInterval(timer); startedAt=null; activeWorkout=null; },{once:true});
}
document.addEventListener("click", e=>{
  const target=e.target as HTMLElement;
  const scroll=target.closest<HTMLElement>("[data-scroll]");
  if(scroll){e.preventDefault();document.getElementById(scroll.dataset.scroll||"")?.scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});return;}
  const button=target.closest<HTMLElement>("[data-action]");
  if (!button) return;
  const action=button.dataset.action;
  switch(action){
    case "logout":logout();break;
    case "menu":document.querySelector("#drawer")?.classList.add("open");break;
    case "close-menu":document.querySelector("#drawer")?.classList.remove("open");break;
    case "refresh-availability":void loadAvailability(true);break;
    case "refresh-attendance":void loadAttendance(true);break;
    case "check-in":void updateAttendance("check-in");break;
    case "check-out":void updateAttendance("check-out");break;
    case "open-progress":document.querySelector<HTMLDialogElement>("#progress-dialog")?.showModal();break;
    case "close-progress":document.querySelector<HTMLDialogElement>("#progress-dialog")?.close();break;
    case "refresh-workouts":void loadWorkouts(true);break;
    case "workout-view":setMuscleMode(button.dataset.value==="library"?"library":"explorer");refreshContent();break;
    case "refresh-progress":void loadProgress(true);break;
    case "refresh-membership":void loadMembership(true);break;
    case "refresh-profile":void loadProfile(true);break;
    case "filter":
      workoutFilter=button.dataset.value||"all";
      document.querySelectorAll(".tab").forEach(el=>el.classList.toggle("active",(el as HTMLElement).dataset.value===workoutFilter));
      refreshWorkoutCards();break;
    case "open-workout":openWorkout(Number(button.dataset.id));break;
    case "close-workout":closeWorkout();break;
    case "begin-workout":
      if(activeWorkout){startedAt=Date.now();renderWorkoutDetail(activeWorkout);timer=setInterval(()=>{ const s=Math.floor((Date.now()-(startedAt||Date.now()))/1000);const clock=document.querySelector("#session-clock");if(clock)clock.textContent=`${Math.floor(s/60).toString().padStart(2,"0")}:${(s%60).toString().padStart(2,"0")}`; },1000);}break;
    case "finish-workout":closeWorkout();toast("Workout session ended.");break;
  }
});
document.addEventListener("input",e=>{
  const el=e.target as HTMLInputElement;
  if(el.id==="workout-search"){workoutSearch=el.value;refreshWorkoutCards();}
});
document.addEventListener("submit",e=>{
  const form=e.target as HTMLFormElement;
  if(form.id==="measurement-form"){
    e.preventDefault();
    void saveMeasurements(form);
    return;
  }
  if(form.id==="global-search"){e.preventDefault();workoutSearch=String(new FormData(form).get("search")||"");workoutFilter="all";setMuscleMode("library");if(activeRoute==="workouts")refreshContent();else location.hash="workouts";}
});
async function saveMeasurements(form:HTMLFormElement) {
  const button=form.querySelector<HTMLButtonElement>("#save-measurement")!;
  const message=form.querySelector<HTMLElement>("#measurement-message")!;
  if (button.disabled) return;
  const payload:Record<string,number>={};
  for(const [key,value] of new FormData(form)) if(String(value).trim()!=="") payload[key]=Number(value);
  if(!Object.keys(payload).length){message.textContent="Enter at least one measurement.";return;}
  button.disabled=true; button.textContent="Saving…"; message.textContent="";
  try {
    await api("/progress",{method:"POST",body:JSON.stringify(payload)},true);
    form.reset();
    document.querySelector<HTMLDialogElement>("#progress-dialog")?.close();
    toast("Measurements saved.");
    await loadProgress(true);
  } catch(error){
    if(error instanceof ApiError && error.status===401){authLost();return;}
    message.textContent=error instanceof Error?error.message:"Unable to save measurements.";
  } finally {button.disabled=false;button.textContent="Save measurements";}
}
window.addEventListener("hashchange",()=>{render();window.scrollTo({top:0,behavior:"instant"});});
setInterval(()=>{if(activeRoute==="home"||activeRoute==="dashboard"||activeRoute==="attendance")void loadAvailability(true);},30000);
render();
