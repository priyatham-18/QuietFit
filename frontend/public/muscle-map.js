// Both views share the same limb geometry. Each pair is mirrored around x=0.
(() => {
 const common={
   shoulders:"M39 71 Q70 67 69 109 L56 102Z",
   forearms:"M63 147 Q73 149 81 140 Q88 151 92 173 L101 199 L89 203 L68 170Z M80 145 L94 192 L72 153Z",
   calves:"M11 302 Q24 309 38 302 Q48 319 39 345 L32 383 L17 383 Q19 366 10 344 Q4 320 11 302Z"
 };
 const front={
   chest:"M1 86 Q14 73 40 76 L55 102 Q43 125 3 114Z",
   biceps:"M54 103 Q63 111 70 109 L81 138 Q76 145 64 145 Q52 132 54 103Z",
   core:"M2 118 Q14 120 22 119 L20 139 H2Z M2 141 H20 V161 H2Z M2 163 H19 L16 184 L2 192Z M24 119 L47 111 L35 170 L18 186Z",
   quads:"M2 208 L35 183 Q53 227 39 289 L29 302 L18 286 Q3 254 2 208Z M2 222 Q6 263 25 299 L11 299Z"
 };
 const back={
   traps:"M1 65 L16 57 L43 72 Q22 76 1 117Z",
   back:"M2 120 Q24 84 39 77 L55 102 Q42 128 34 173 L3 154Z M2 157 L35 177 L2 186Z",
   triceps:"M54 103 L70 110 L80 139 L70 145 L63 127 L64 144 Q50 125 54 103Z",
   glutes:"M2 187 L34 179 Q49 192 43 219 Q18 230 2 213Z",
   hamstrings:"M3 217 Q24 228 44 221 L38 297 Q27 273 25 251 L24 288 L12 301 Q2 272 3 217Z"
 };
 const neutral="M0 8 Q23 6 19 32 L16 46 L11 54 L15 60 L37 71 L0 81Z M36 73 Q63 79 53 111 L36 169 L42 193 L2 222 L0 201 L0 76Z M90 204 L102 201 L111 215 L109 232 L102 235 L96 221 L92 226 L89 223Z M10 287 L39 283 L37 309 L11 309Z M17 383 H32 L44 399 L42 404 H14Z";
 const labels={chest:"Chest",shoulders:"Shoulders",biceps:"Biceps",triceps:"Triceps",forearms:"Forearms",core:"Core",quads:"Quads",calves:"Calves",back:"Back",traps:"Traps",glutes:"Glutes",hamstrings:"Hamstrings"};
 const pair=d=>`<path d="${d}"/><path transform="scale(-1 1)" d="${d}"/>`;
 function view(name,parts){
   return `<div><span>${name}</span><svg viewBox="-120 0 240 416" aria-label="${name} muscle groups">
   <g fill="#39473f">${pair(neutral)}</g>
   ${Object.entries({...common,...parts}).map(([key,d])=>`<g data-muscle="${key}" role="button" tabindex="0" aria-label="${labels[key]}"><title>${labels[key]}</title>${pair(d)}</g>`).join("")}</svg></div>`;
 }
 class BodyMap extends HTMLElement {
   static observedAttributes=["selected"];
   connectedCallback(){
     if(this.shadowRoot)return;
     const root=this.attachShadow({mode:"open"});
     root.innerHTML=`<style>
     section{display:flex;height:100%;background:radial-gradient(ellipse,#263a30,#101914);padding:16px 4px 48px;box-sizing:border-box}
     div{width:50%;display:flex;align-items:center;flex-direction:column;gap:5px}
     span{font:600 11px system-ui;letter-spacing:.15em;color:#bed0be;text-transform:uppercase}
     svg{width:100%;min-height:0;flex:1;stroke:#101914;stroke-width:1.8;stroke-linejoin:round}
     [data-muscle]{cursor:pointer;fill:#81948a;transition:fill .15s}
     [data-muscle]:hover,[data-muscle]:focus-visible{fill:#dff5c8}
     [aria-pressed=true]{fill:#ceff69;filter:drop-shadow(0 0 5px #ceff6940)}
     </style><section>${view("Front",front)}${view("Back",back)}</section>`;
     const select=e=>{
       const muscle=e.target.closest("[data-muscle]")?.dataset.muscle;
       if(muscle)this.dispatchEvent(new CustomEvent("muscle-select",{bubbles:true,detail:{muscle}}));
     };
     root.addEventListener("click",select);
     root.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();select(e)}});
     this.attributeChangedCallback();
   }
   attributeChangedCallback(){
     this.shadowRoot?.querySelectorAll("[data-muscle]").forEach(el=>el.setAttribute("aria-pressed",String(el.dataset.muscle===this.getAttribute("selected"))));
   }
 }
 customElements.define("quietfit-map",BodyMap);
})();
