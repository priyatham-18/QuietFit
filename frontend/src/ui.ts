const paths: Record<string, string> = {
  arrow:'<path d="M3 12h18m-7-7 7 7-7 7"/>',
  down:'<path d="M12 3v18m-7-7 7 7 7-7"/>',
  diagonal:'<path d="M5 19 19 5M6 5h13v13"/>',
  training:'<rect x="4" y="4" width="16" height="18" rx="3"/><path d="M9 2v4m6-4v4m-7 6 3 3 5-5"/>',
  chevron:'<path d="m9 18 6-6-6-6"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  droplet:'<path d="M12 2C8 8 5 11 5 15a7 7 0 0 0 14 0c0-4-3-7-7-13z"/>',
  flame:'<path d="M12 22a7 7 0 0 0 7-7c0-3-2-6-4-8 .1 3-1 4-2 4C14 6 10 3 9 2c.4 5-4 8-4 13a7 7 0 0 0 7 7z"/><path d="M12 22c-2-1-3-3-2-5 1 1 2 1 3-2 2 2 2 5-1 7"/>',
  leaf:'<path d="M20 4c-7 0-14 3-14 10a5 5 0 0 0 5 5c7 0 10-8 9-15zM4 20l9-9"/>',
  camera:'<rect x="3" y="6" width="18" height="15" rx="2"/><path d="M8 6l2-3h4l2 3"/><circle cx="12" cy="13" r="4"/>',
  upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5"/>',
  edit:'<path d="m4 16 12-12 4 4L8 20H4v-4zM14 6l4 4"/>',
  trash:'<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
  ai:'<path d="M12 2v5m0 10v5M2 12h5m10 0h5M5 5l3.5 3.5m7 7L19 19m0-14-3.5 3.5m-7 7L5 19"/><circle cx="12" cy="12" r="4"/>',
  attendance:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 5 3 3 5-5"/>',
  dashboard:'<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/>',
  workouts:'<path d="M6 8v8m12-8v8M3 10v4m18-4v4M6 12h12M8 6h2v12H8zm6 0h2v12h-2z"/>',
  progress:'<path d="M4 19V5m0 14h16M7 15l4-5 4 3 5-7"/>',
  nutrition:'<path d="M8 3v9a3 3 0 0 0 6 0V3m-3 0v8m0 4v6m7-18v18m0-18c2 2 3 5 3 8h-3"/>',
  membership:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18m-14 5h4"/>',
  profile:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  users:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M17 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 2 4v2"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  search:'<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  home:'<path d="m3 10 9-7 9 7v10h-6v-6H9v6H3z"/>',
  logout:'<path d="M10 17l5-5-5-5m5 5H3m11-9h7v18h-7"/>',
  scale:'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M7 10a5 5 0 0 1 10 0m-5 0 2-3"/>',
  activity:'<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.01"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  refresh:'<path d="M20 11a8 8 0 1 0-2 7m2-12v5h-5"/>',
  eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
};
export const icon = (name: string) => `<span class="icon" aria-hidden="true"><svg viewBox="0 0 24 24">${paths[name] || paths.activity}</svg></span>`;
export const brand = () => '<a class="brand" href="#home" aria-label="QuietFit home"><span class="mark" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" fill="#ceff69"><path fill-rule="evenodd" d="M19 2a17 17 0 1 0 0 34 17 17 0 1 0 0-34m0 8a9 9 0 1 1 0 18 9 9 0 1 1 0-18"/><path d="M18 20h10l12 17H30z"/></svg></span><span>Quiet<em>Fit</em></span></a>';
export const esc = (value: unknown) => String(value ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
export const fmtDate = (value?: string | null) => {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.valueOf()) ? "—" : d.toLocaleDateString("en-IN", { day:"numeric", month:"short", year:"numeric" });
};
export const numberValue = (value: unknown, decimal = 0) =>
  value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value)) ? Number(value).toFixed(decimal) : "—";
