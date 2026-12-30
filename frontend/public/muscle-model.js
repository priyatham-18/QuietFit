/* QuietFit photo-based 360° turntable.
   Uses high-resolution views of the reference athlete; no WebGL dependency.
   The supplied front/back appearance is preserved as closely as the source
   images allow. Intermediate views are generated/mirrored approximations. */
(() => {
  "use strict";
  const ASSET_ROOT=new URL("spin/",document.currentScript?.src||location.href);
  const labels={chest:"Chest",shoulders:"Shoulders",biceps:"Biceps",triceps:"Triceps",forearms:"Forearms",core:"Core",quads:"Quads",calves:"Calves",back:"Back",traps:"Traps",glutes:"Glutes",hamstrings:"Hamstrings"};
  const rear=new Set(["back","traps","triceps","glutes","hamstrings"]);
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), wrap=a=>((a%360)+360)%360, closest=(a,b)=>a+wrap(b-a+180)-180;
  // Zones are in normalized square image coordinates: key, x, y, radius x, radius y, tilt.
  const front=[
    ["shoulders",.377,.29,.058,.040,-20],["shoulders",.623,.29,.058,.040,20],
    ["chest",.50,.292,.086,.045,0],["biceps",.342,.342,.059,.045,-30],["biceps",.658,.342,.059,.045,30],
    ["forearms",.275,.405,.055,.05,-33],["forearms",.725,.405,.055,.05,33],
    ["core",.50,.388,.047,.068,0],["quads",.438,.618,.049,.072,4],["quads",.562,.618,.049,.072,-4],
    ["calves",.429,.751,.042,.085,4],["calves",.571,.751,.042,.085,-4]];
  const back=[
    ["traps",.50,.244,.075,.043,0],["shoulders",.378,.286,.060,.04,-20],["shoulders",.622,.286,.060,.04,20],
    ["back",.50,.36,.089,.079,0],["triceps",.339,.348,.057,.049,-30],["triceps",.661,.348,.057,.049,30],
    ["forearms",.277,.426,.055,.05,-33],["forearms",.723,.426,.055,.05,33],
    ["glutes",.50,.516,.086,.046,0],["hamstrings",.443,.636,.05,.052,5],["hamstrings",.557,.636,.05,.052,-5],
    ["calves",.429,.756,.045,.08,4],["calves",.571,.756,.045,.08,-4]];
  const quarter=[
    ["shoulders",.401,.276,.044,.043,-17],["shoulders",.642,.288,.048,.04,20],
    ["chest",.497,.304,.085,.037,0],["biceps",.344,.354,.06,.046,-28],["biceps",.674,.365,.05,.044,28],
    ["forearms",.278,.434,.055,.052,-33],["forearms",.735,.444,.057,.054,33],
    ["core",.502,.403,.045,.058,0],["quads",.448,.632,.048,.058,0],["quads",.566,.636,.049,.058,0],
    ["calves",.451,.75,.043,.081,0],["calves",.580,.753,.043,.081,0]];
  const threeQuarter=[
    ["shoulders",.40,.278,.057,.046,-15],["shoulders",.595,.283,.041,.038,20],
    ["chest",.52,.31,.087,.04,0],["biceps",.358,.355,.053,.05,-21],["biceps",.646,.345,.037,.036,25],
    ["forearms",.313,.436,.054,.054,-21],["forearms",.704,.414,.036,.049,27],
    ["core",.53,.399,.044,.063,0],["quads",.459,.624,.055,.063,0],["quads",.577,.632,.048,.054,0],
    ["calves",.448,.75,.044,.08,0],["calves",.570,.75,.04,.08,0]];
  const profile=[
    ["shoulders",.467,.276,.044,.042,0],["chest",.546,.323,.027,.06,0],["back",.427,.371,.026,.062,0],
    ["biceps",.503,.354,.036,.045,0],["triceps",.451,.354,.034,.05,0],
    ["core",.548,.408,.026,.044,0],["forearms",.482,.45,.040,.057,0],
    ["glutes",.455,.516,.041,.044,0],["quads",.536,.630,.041,.06,0],["hamstrings",.451,.635,.034,.06,0],["calves",.474,.751,.047,.093,0]];
  const rearQuarter=[
    ["traps",.495,.237,.064,.042,0],["shoulders",.391,.28,.05,.04,-20],["shoulders",.583,.28,.06,.045,17],
    ["back",.477,.366,.084,.079,0],["triceps",.341,.363,.041,.06,-25],["triceps",.645,.357,.055,.046,25],
    ["forearms",.317,.445,.043,.055,-25],["forearms",.714,.435,.059,.055,24],
    ["glutes",.50,.515,.075,.05,0],["hamstrings",.448,.641,.051,.06,0],["hamstrings",.579,.639,.048,.06,0],
    ["calves",.432,.762,.044,.085,0],["calves",.574,.772,.043,.087,0]];
  const rearNear=[
    ["traps",.50,.239,.066,.043,0],["shoulders",.419,.281,.046,.041,-20],["shoulders",.590,.28,.060,.043,18],
    ["back",.49,.365,.086,.081,0],["triceps",.374,.357,.05,.052,-25],["triceps",.655,.355,.054,.05,25],
    ["forearms",.313,.446,.048,.058,-25],["forearms",.721,.44,.05,.058,25],
    ["glutes",.502,.516,.08,.049,0],["hamstrings",.447,.639,.053,.058,0],["hamstrings",.577,.639,.049,.059,0],
    ["calves",.429,.765,.043,.087,0],["calves",.573,.765,.045,.087,0]];
  const base=[
    {angle:0,file:"front.webp",zones:front,scale:1,wide:true},
    {angle:22,file:"view-0.webp",zones:quarter,scale:.965},
    {angle:50,file:"view-1.webp",zones:threeQuarter,scale:.965},
    {angle:90,file:"view-2.webp",zones:profile,scale:.965},
    {angle:130,file:"view-3.webp",zones:rearQuarter,scale:.965},
    {angle:156,file:"view-4.webp",zones:rearNear,scale:.965},
    {angle:180,file:"back.webp",zones:back,scale:1,wide:true}
  ];
  const frames=[...base,...base.slice(1,-1).reverse().map(f=>({...f,angle:360-f.angle,mirror:true,zones:f.zones.map(([key,x,y,rx,ry,tilt])=>[key,1-x,y,rx,ry,-tilt])}))];
  const cache=new Map();
  function load(file){if(cache.has(file))return cache.get(file);const im=new Image();im.decoding="async";const data={image:im,ready:false,failed:false};cache.set(file,data);im.src=new URL(file,ASSET_ROOT).href;im.decode().then(()=>{data.ready=true;camera.active?.schedule();},()=>{data.failed=true;camera.active?.schedule();});return data;}
  for(const f of base)load(f.file);
  const camera={angle:0,target:0,zoom:1,targetZoom:1,active:null};
  const reducedMotion=matchMedia("(prefers-reduced-motion:reduce)");
  function neighbors(a){a=wrap(a);for(let i=0;i<frames.length;i++){const f=frames[i],n=frames[(i+1)%frames.length],end=i===frames.length-1?360:n.angle;if(a>=f.angle&&a<=end)return [f,n,(a-f.angle)/(end-f.angle)];}return[frames[0],frames[1],0];}
  function nearestAngle(a){let best=frames[0],d=Infinity;for(const f of frames){const n=Math.abs(closest(a,f.angle)-a);if(n<d){d=n;best=f;}}return closest(a,best.angle);}
  class QuietFitTurntable extends HTMLElement {
    static get observedAttributes(){return ["selected"]}
    constructor(){
      super();this.root=this.attachShadow({mode:"open"});
      this.root.innerHTML=`<style>
        :host{display:block;position:relative;width:100%;height:100%;min-height:330px;overflow:hidden;border-radius:14px;isolation:isolate;contain:layout paint;background:linear-gradient(#dce0e9,#fafafa 50%,#dfdce5)}
        .photos{position:absolute;inset:0;pointer-events:none;transform-origin:center;will-change:transform}.photo{position:absolute;left:50%;top:50%;width:var(--photo-size,100%);height:var(--photo-size,100%);object-fit:cover;opacity:0;visibility:hidden;user-select:none;pointer-events:none;transform-origin:center;max-width:none}.photo.live{visibility:visible;will-change:opacity}
        canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:grab;outline:none}canvas:active{cursor:grabbing}canvas:focus-visible{outline:3px solid #628b26;outline-offset:-3px}
        .badge,.hint,.reset{font:600 12px system-ui,sans-serif;border:1px solid #b1b7ac;border-radius:9px;background:#f8faf5e8;color:#284331;position:absolute;z-index:2;}
        .badge{top:13px;left:13px;padding:8px 10px;letter-spacing:.06em}.reset{top:13px;right:13px;padding:8px 11px;cursor:pointer}.reset:hover{background:#dcf7bd}
        .hint{bottom:13px;left:50%;transform:translateX(-50%);padding:7px 10px;white-space:nowrap;pointer-events:none;font-size:11px}
        .loading{position:absolute;inset:0;display:grid;place-content:center;font:600 14px system-ui,sans-serif;color:#384d39;background:#e3e5ec;pointer-events:none}.loading.hide{display:none}
        @media(max-width:400px){.hint{bottom:12px;font-size:10px}.badge{font-size:10px;padding:7px}.reset{font-size:11px;padding:7px}}
      </style><div class="photos" aria-hidden="true"></div><canvas tabindex="0" role="img" aria-label="Interactive 360-degree fitness character. Drag left or right to rotate, tap a muscle, use arrow keys to turn or plus and minus to zoom."></canvas><span class="badge">360° VIEW</span><button class="reset" type="button" aria-label="Reset character view">Reset view</button><span class="hint">Drag to rotate · Tap a muscle</span><div class="loading">Loading character…</div>`;
      this.canvas=this.root.querySelector("canvas");this.ctx=this.canvas.getContext("2d");this.photos=this.root.querySelector(".photos");this.loading=this.root.querySelector(".loading");this.layers=new Map();this.liveLayers=new Set();this.renderedZoom=0;this.overlayKey="";this.metrics=null;this.lastTick=0;
      for(const f of frames){const im=new Image();im.alt="";im.className="photo";im.decoding="async";im.draggable=false;im.style.transform=`translate(-50%,-50%) scale(${f.mirror?-f.scale:f.scale},${f.scale})`;im.src=new URL(f.file,ASSET_ROOT).href;this.photos.append(im);this.layers.set(f,im);im.decode().then(()=>this.schedule(),()=>{});}
      this.selected=this.getAttribute("selected")||"chest";this.hover=null;this.frame=0;this.drag=null;this.connected=false;
    }
    connectedCallback(){
      if(this.connected){camera.active=this;this.schedule();return;}
      this.connected=true;camera.active=this;this.abort=new AbortController();const opt={signal:this.abort.signal},c=this.canvas;
      this.root.querySelector(".reset").addEventListener("click",()=>this.reset(),opt);
      c.addEventListener("pointerdown",e=>{if(e.button!==0&&e.pointerType==="mouse")return;c.setPointerCapture(e.pointerId);this.drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:e.clientX,startY:e.clientY,moved:false,last:performance.now(),vx:0};c.style.cursor="grabbing";this.hover=null;this.schedule();},opt);
      c.addEventListener("pointermove",e=>{
        if(this.drag?.id===e.pointerId){const d=this.drag,dx=e.clientX-d.x,now=performance.now();if(!d.moved&&Math.hypot(e.clientX-d.start,e.clientY-d.startY)>5){d.moved=true;camera.target+=(e.clientX-d.start)*.78;}else if(d.moved){camera.target+=dx*.78;}if(d.moved){d.vx=dx/Math.max(8,now-d.last);d.last=now;this.schedule()}d.x=e.clientX;d.y=e.clientY;}
        else if(e.pointerType==="mouse"){const h=this.pick(e.clientX,e.clientY);if(h!==this.hover){this.hover=h;c.style.cursor=h?"pointer":"grab";this.schedule()}}
      },opt);
      c.addEventListener("pointerup",e=>{const d=this.drag;if(!d||d.id!==e.pointerId)return;this.drag=null;c.style.cursor="grab";
        if(d.moved){camera.target=nearestAngle(camera.target+clamp(d.vx*8,-10,10));this.schedule();}
        else {const key=this.pick(e.clientX,e.clientY);if(key){this.setAttribute("selected",key);this.dispatchEvent(new CustomEvent("muscle-select",{detail:{muscle:key},bubbles:true,composed:true}));}}},opt);
      c.addEventListener("pointercancel",()=>{this.drag=null;camera.target=nearestAngle(camera.target);this.schedule()},opt);
      c.addEventListener("pointerleave",()=>{this.hover=null;this.schedule()},opt);
      c.addEventListener("wheel",e=>{if(!e.ctrlKey&&document.activeElement!==this)return;e.preventDefault();camera.targetZoom=clamp(camera.targetZoom*Math.exp(-e.deltaY*.001),.86,1.55);this.schedule()},{signal:opt.signal,passive:false});
      c.addEventListener("keydown",e=>{switch(e.key){case"ArrowLeft":camera.target=nearestAngle(camera.target-31);break;case"ArrowRight":camera.target=nearestAngle(camera.target+31);break;case"+":case"=":camera.targetZoom=clamp(camera.targetZoom+.12,.86,1.55);break;case"-":camera.targetZoom=clamp(camera.targetZoom-.12,.86,1.55);break;case"Home":this.reset();break;default:return}e.preventDefault();this.schedule()},opt);
      this.ro=new ResizeObserver(()=>{this.resize();this.schedule()});this.ro.observe(this);this.resize();this.schedule();
    }
    disconnectedCallback(){queueMicrotask(()=>{if(!this.isConnected){this.connected=false;this.abort?.abort();this.ro?.disconnect();if(this.frame)cancelAnimationFrame(this.frame);this.frame=0;if(camera.active===this)camera.active=null;}});}
    attributeChangedCallback(_,oldV,newV){if(oldV!==newV){this.selected=newV;this.schedule();}}
    reset(){camera.target=closest(camera.angle,0);camera.targetZoom=1;this.schedule();}
    // Size the overlay once per container resize, rather than reading layout and
    // reallocating a high-DPI photo canvas on every animation frame.
    resize(){
      const r=this.canvas.getBoundingClientRect(),dpr=Math.min(2,devicePixelRatio||1),w=Math.max(1,Math.round(r.width*dpr)),h=Math.max(1,Math.round(r.height*dpr));
      this.metrics={w,h,cssW:r.width,cssH:r.height};
      if(this.canvas.width!==w)this.canvas.width=w;if(this.canvas.height!==h)this.canvas.height=h;
      this.photos.style.setProperty("--photo-size",Math.min(r.height,r.width/.68)+"px");this.overlayKey="";
    }
    layout(f){
      const w=this.canvas.width,h=this.canvas.height,side=Math.min(h,w/.68)*camera.zoom*f.scale;
      return {x:(w-side)/2,y:(h-side)/2,side};
    }
    activeFrame(){const [a,b,t]=neighbors(camera.angle);return t<.5?a:b;}
    draw(moving){
      if(!this.isConnected||!this.metrics)return;
      const [a,b,t]=neighbors(camera.angle),fade=t*t*(3-2*t);
      // Adjacent decoded photographs are composited as image layers. Only opacity
      // and transform change while dragging; the full-resolution photos are never
      // repainted into a high-DPI canvas. The sharp original is shown at rest.
      const ready=f=>{const im=this.layers.get(f);return cache.get(f.file)?.ready&&im.complete&&im.naturalWidth>0};
      const next=new Map();
      if(ready(a)&&ready(b)){if(fade<.999)next.set(a,1);if(fade>.001)next.set(b,fade);}
      else if(ready(a))next.set(a,1);else if(ready(b))next.set(b,1);else if(ready(frames[0]))next.set(frames[0],1);
      for(const f of this.liveLayers)if(!next.has(f)){const im=this.layers.get(f);im.style.opacity="0";im.classList.remove("live");}
      // Explicit z-order keeps wraparound and backward motion consistent.
      let z=1;for(const [f,opacity] of next){const im=this.layers.get(f);if(!this.liveLayers.has(f))im.classList.add("live");im.style.zIndex=String(z++);im.style.opacity=String(opacity);}
      this.liveLayers=new Set(next.keys());
      if(this.renderedZoom!==camera.zoom){this.photos.style.transform=`scale(${camera.zoom})`;this.renderedZoom=camera.zoom;}
      if(this.loading.classList.contains("hide")!==Boolean(next.size))this.loading.classList.toggle("hide",Boolean(next.size));
      const f=this.activeFrame();this.visibleFrame=f;
      // Selection is redrawn only when it changes, and hidden during fast movement.
      if(!this.ctx)return;
      const key=moving||!next.size?"moving":`${f.angle}|${camera.zoom}|${this.selected}|${this.hover}`;
      if(this.overlayKey===key)return;this.overlayKey=key;
      const ctx=this.ctx,w=this.canvas.width,h=this.canvas.height;ctx.clearRect(0,0,w,h);if(moving||!next.size)return;
      const {x,y,side}=this.layout(f);
      for(const [key,cx,cy,rx,ry,tilt] of f.zones){if(key!==this.selected&&key!==this.hover)continue;
        const selected=key===this.selected;ctx.save();ctx.translate(x+cx*side,y+cy*side);ctx.rotate(tilt*Math.PI/180);ctx.beginPath();ctx.ellipse(0,0,rx*side,ry*side,0,0,Math.PI*2);
        ctx.fillStyle=selected?"rgba(201,246,109,.29)":"rgba(201,246,109,.16)";ctx.fill();ctx.lineWidth=Math.max(1,side*.003);ctx.strokeStyle=selected?"rgba(79,118,33,.9)":"rgba(86,123,37,.65)";ctx.stroke();ctx.restore();
      }
    }
    pick(clientX,clientY){
      const f=this.visibleFrame||this.activeFrame(),r=this.canvas.getBoundingClientRect(),{x,y,side}=this.layout(f);
      const px=(clientX-r.left)*this.canvas.width/r.width,py=(clientY-r.top)*this.canvas.height/r.height;
      let best=null,d=1.25;
      for(const [key,cx,cy,rx,ry,tilt] of f.zones){const a=-tilt*Math.PI/180,dx=(px-x-cx*side)/side,dy=(py-y-cy*side)/side;const u=dx*Math.cos(a)-dy*Math.sin(a),v=dx*Math.sin(a)+dy*Math.cos(a);const score=(u/rx)**2+(v/ry)**2;if(score<d){d=score;best=key;}}
      return best;
    }
    schedule(){
      if(!this.isConnected||this.frame)return;
      this.frame=requestAnimationFrame(now=>{
        this.frame=0;const dt=this.lastTick?clamp(now-this.lastTick,1,50):16.7;this.lastTick=now;
        // Direct 1:1 tracking during a drag; frame-rate-independent easing only
        // after release, keyboard movement, or reset.
        const da=camera.target-camera.angle,dz=camera.targetZoom-camera.zoom,k=reducedMotion.matches||this.drag?.moved?1:1-Math.exp(-dt/45);
        camera.angle+=da*k;camera.zoom+=dz*(reducedMotion.matches?1:1-Math.exp(-dt/65));
        if(Math.abs(camera.target-camera.angle)<.18)camera.angle=camera.target;if(Math.abs(camera.targetZoom-camera.zoom)<.001)camera.zoom=camera.targetZoom;
        const moving=camera.angle!==camera.target||camera.zoom!==camera.targetZoom;
        this.draw(Boolean(this.drag?.moved)||moving);
        if(moving)this.schedule();else this.lastTick=0;
      });
    }
  }
  if(!customElements.get("quietfit-body"))customElements.define("quietfit-body",QuietFitTurntable);
  window.QuietFitModel={label:key=>labels[key]||key,focusMuscle(key){camera.target=closest(camera.angle,rear.has(key)?180:0);camera.active?.schedule();}};
})();
