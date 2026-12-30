"""Optional Python inference microservice: uvicorn ml.app:app --host 127.0.0.1 --port 8001."""
import json, math, re
from pathlib import Path
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

ARTIFACT=json.loads((Path(__file__).resolve().parents[1]/"backend/ml/model.json").read_text())
app=FastAPI(title="QuietFit ML API",version=ARTIFACT["version"])
@app.get("/health")
def health():
    return {"status":"ready","model_version":ARTIFACT["version"]}
@app.get("/occupancy/{day}")
def occupancy(day:int):
    if day not in range(7): raise HTTPException(400,"Day must be 0 (Monday) through 6 (Sunday)")
    model=ARTIFACT["occupancy"]
    def predict(hour):
        values=[]
        for tree in model["trees"]:
            idx=0
            while tree[idx][0]>=0:
                feature,threshold,left,right,_=tree[idx]
                idx=left if [day,hour][feature]<=threshold else right
            values.append(tree[idx][4])
        return round(sum(values)/len(values))
    return {"forecast":[{"hour":h,"occupancy":predict(h)} for h in range(24)],"model":{k:v for k,v in model.items() if k!="trees"}}

class Query(BaseModel):
    question:str=Field(min_length=1,max_length=350)
@app.post("/retrieve")
def retrieve(query:Query):
    model=ARTIFACT["retrieval"]
    counts={}
    for term in re.findall(r"[a-z0-9]+",query.question.lower()):
        if term in model["vocab"]:
            i,idf=model["vocab"][term];i=str(i)
            counts[i]=counts.get(i,0)+idf
    norm=math.sqrt(sum(v*v for v in counts.values())) or 1
    result=[]
    for doc in model["docs"]:
        score=sum(v/norm*doc["vector"].get(i,0) for i,v in counts.items())
        if score>=.10: result.append({**{k:v for k,v in doc.items() if k!="vector"},"score":score})
    return {"sources":sorted(result,key=lambda d:-d["score"])[:3]}
