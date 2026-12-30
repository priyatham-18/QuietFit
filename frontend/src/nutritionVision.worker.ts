type Prediction={label:string;score:number};
type Request={id:number;blob:Blob;labels:string[]};
type Classifier=(image:unknown,labels:string[])=>Promise<Prediction[]>;
const context=self as unknown as {onmessage:((e:MessageEvent<Request>)=>void)|null;postMessage:(data:unknown)=>void};
let classifier:Classifier|null=null;
let rawImage:{fromBlob:(blob:Blob)=>Promise<unknown>}|null=null;
let active=false;
context.onmessage=async event=>{
  if(active)return;active=true;const {id,blob,labels}=event.data;
  try{
    if(!classifier||!rawImage){
      context.postMessage({id,status:"Preparing food recognition. The first download can take a few minutes."});
      const cdn="https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1";
      const lib=await import(/* @vite-ignore */ cdn);
      lib.env.allowLocalModels=false;
      // A worker keeps the page responsive, and q8 reduces model download size.
      classifier=await lib.pipeline("zero-shot-image-classification","Xenova/clip-vit-base-patch32",{device:"wasm",dtype:"q8"});
      rawImage=lib.RawImage;
    }
    if(!rawImage||!classifier)throw Error("Food recognition unavailable.");
    context.postMessage({id,status:"Comparing your photo with food suggestions…"});
    const image=await rawImage.fromBlob(blob);
    const result=await classifier(image,labels);
    context.postMessage({id,predictions:result.slice(0,4).map(p=>({label:p.label,score:p.score}))});
  }catch{context.postMessage({id,error:"Photo recognition is unavailable on this device or connection. Search for your food or enter the nutrition label instead."});}
  finally{active=false;}
};
