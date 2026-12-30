// Optional on-device pretrained MediaPipe Pose Landmarker. No camera data is uploaded.
type Land = {x:number;y:number;visibility?:number};
type Detector = {detectForVideo:(video:HTMLVideoElement,time:number)=>{landmarks:Land[][]};close:()=>void};
let stream:MediaStream|null=null,detector:Detector|null=null,frame=0,generation=0;
let reps=0,phase="ready",lastTime=0;
export function stopPose(){
  generation++;cancelAnimationFrame(frame);frame=0;
  stream?.getTracks().forEach(t=>t.stop());stream=null;
  detector?.close();detector=null;
  const video=document.querySelector<HTMLVideoElement>("#pose-video");if(video)video.srcObject=null;
  const canvas=document.querySelector<HTMLCanvasElement>("#pose-canvas");canvas?.getContext("2d")?.clearRect(0,0,canvas.width,canvas.height);
}
function angle(a:Land,b:Land,c:Land){
  const u=[a.x-b.x,a.y-b.y],v=[c.x-b.x,c.y-b.y];const denom=Math.hypot(...u)*Math.hypot(...v);
  return denom?Math.acos(Math.min(1,Math.max(-1,(u[0]*v[0]+u[1]*v[1])/denom)))*180/Math.PI:NaN;
}
export async function startPose(){
  stopPose();const id=generation;
  const video=document.querySelector<HTMLVideoElement>("#pose-video"),canvas=document.querySelector<HTMLCanvasElement>("#pose-canvas"),status=document.querySelector<HTMLElement>("#pose-status"),count=document.querySelector<HTMLElement>("#pose-count"),select=document.querySelector<HTMLSelectElement>("#pose-exercise");
  if(!video||!canvas||!status||!count||!select)return;
  const exercise=select.value;reps=0;phase="ready";lastTime=0;count.textContent="0";
  status.textContent="Preparing the camera…";
  try {
    if(!navigator.mediaDevices?.getUserMedia)throw Error("Camera access needs a secure browser connection.");
    // Pinned model runtime; downloaded only when the user chooses to start.
    const cdn="https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
    const vision = await import(/* @vite-ignore */ cdn+"/+esm");
    const files=await vision.FilesetResolver.forVisionTasks(cdn+"/wasm");
    const model=await vision.PoseLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:"https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task"},runningMode:"VIDEO",numPoses:1});
    if(id!==generation||!video.isConnected){model.close();return;}detector=model;
    const input=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:480},facingMode:"user"},audio:false});
    if(id!==generation||!video.isConnected){input.getTracks().forEach(t=>t.stop());return;}
    stream=input;video.srcObject=input;await video.play();
    status.textContent="Stand side-on with your full body visible.";
    const ctx=canvas.getContext("2d");if(!ctx)throw Error("Canvas unavailable.");
    const edges=[[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28]];
    function tick(now:number){
      if(id!==generation||!detector||!video!.isConnected){if(id===generation)stopPose();return;}
      frame=requestAnimationFrame(tick);
      if(now-lastTime<83||video!.readyState<2)return;lastTime=now;
      try{
        const w=video!.videoWidth,h=video!.videoHeight;if(!w||!h)return;
        if(canvas!.width!==w||canvas!.height!==h){canvas!.width=w;canvas!.height=h;}
        ctx!.clearRect(0,0,w,h);
        const lm=detector.detectForVideo(video!,now).landmarks[0];if(!lm){status!.textContent="Move into the camera frame.";return;}
        for(const [a,b] of edges){if((lm[a]?.visibility??0)<.55||(lm[b]?.visibility??0)<.55)continue;ctx!.beginPath();ctx!.moveTo(lm[a].x*w,lm[a].y*h);ctx!.lineTo(lm[b].x*w,lm[b].y*h);ctx!.strokeStyle="#c8f66d";ctx!.lineWidth=4;ctx!.stroke();}
        const options=exercise==="squat"?[[23,25,27],[24,26,28]]:[[11,13,15],[12,14,16]];
        const visible=options.map(indices=>({indices,confidence:Math.min(...indices.map(i=>lm[i]?.visibility??0))})).sort((a,b)=>b.confidence-a.confidence)[0];
        if(visible.confidence<.6){status!.textContent="Keep the working joint and body fully visible.";return;}
        const [a,b,c]=visible.indices.map(i=>lm[i]);const deg=angle({x:a.x*w,y:a.y*h},{x:b.x*w,y:b.y*h},{x:c.x*w,y:c.y*h});if(!Number.isFinite(deg))return;
        if(deg>150){if(phase==="contracted"){reps++;count!.textContent=String(reps);}phase="extended";}
        if(phase==="extended"&&deg<(exercise==="squat"?105:75))phase="contracted";
        status!.textContent=`${Math.round(deg)}° joint angle · ${phase==="contracted"?"Return slowly":"Move with control"}`;
      }catch{status!.textContent="Pose tracking stopped. Restart the camera to retry.";stopPose();}
    }
    frame=requestAnimationFrame(tick);
  }catch(error){if(id===generation){stopPose();status.textContent=error instanceof Error?error.message:"Unable to start camera.";}}
}
