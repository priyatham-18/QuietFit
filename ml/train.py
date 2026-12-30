"""Train portable sklearn models. Run from the repository root: python ml/train.py.
For real observations: python ml/train.py --attendance path.csv
CSV columns: date (YYYY-MM-DD), hour (0–23), occupancy_pct (0–100).
"""
import argparse, json, re
from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

ROOT = Path(__file__).resolve().parents[1]
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--attendance", type=Path)
    args=parser.parse_args()
    rng=np.random.default_rng(42)
    if args.attendance:
        df=pd.read_csv(args.attendance)
        source="historical attendance CSV"
    else:
        rows=[]
        for date in pd.date_range("2025-01-01", periods=120):
            for hour in range(24):
                rush=16+45*np.exp(-((hour-18)/2.7)**2)+30*np.exp(-((hour-7)/2.3)**2)
                if date.dayofweek>=5: rush=12+34*np.exp(-((hour-10)/3.0)**2)+12*np.exp(-((hour-17)/3)**2)
                if hour<5 or hour>=23: rush*=.2
                rows.append((date,hour,float(np.clip(rush+rng.normal(0,4),0,100))))
        df=pd.DataFrame(rows,columns=["date","hour","occupancy_pct"])
        source="synthetic demonstration data"
    df["date"]=pd.to_datetime(df["date"],errors="raise")
    df["hour"]=pd.to_numeric(df["hour"],errors="raise")
    df["occupancy_pct"]=pd.to_numeric(df["occupancy_pct"],errors="raise")
    if not df["hour"].between(0,23).all() or not (df["hour"]%1==0).all() or not df["occupancy_pct"].between(0,100).all(): raise ValueError("Invalid hour or occupancy percent")
    df=df.sort_values(["date","hour"])
    days=df["date"].dt.normalize().unique()
    if len(days)<14: raise ValueError("At least 14 days of data required.")
    cutoff=days[int(len(days)*.8)]
    train=df[df["date"]<cutoff]; test=df[df["date"]>=cutoff]
    def features(frame): return np.column_stack([frame["date"].dt.dayofweek,frame["hour"]])
    model=RandomForestRegressor(n_estimators=12,max_depth=5,min_samples_leaf=5,random_state=42,n_jobs=1)
    model.fit(features(train),train["occupancy_pct"])
    pred=model.predict(features(test))
    trees=[]
    for tree in model.estimators_:
        t=tree.tree_
        trees.append([[int(t.feature[i]),round(float(t.threshold[i]),5),int(t.children_left[i]),int(t.children_right[i]),round(float(t.value[i,0,0]),5)] for i in range(t.node_count)])
    docs=json.loads((ROOT/"ml/knowledge.json").read_text())
    src=(ROOT/"frontend/src/muscleCatalog.ts").read_text()
    catalog=json.loads(src[src.index("{"):src.rfind("}")+1])["catalog"]
    for item in catalog:
        docs.append({"id":f"exercise-{item['id']}","title":item["name"],"body":f"{item['name']} targets {item['muscle']} ({item['group']} day). Equipment: {item['equipment']}. {item['type']} exercise. {item['cue']}"})
    corpus=[d["title"]+" "+d["body"] for d in docs]
    vec=TfidfVectorizer(lowercase=True,token_pattern=r"(?u)\b[a-zA-Z0-9]+\b",stop_words="english",sublinear_tf=False)
    vectors=vec.fit_transform(corpus)
    for i,d in enumerate(docs):
        row=vectors.getrow(i)
        d["vector"]={str(j):round(float(v),7) for j,v in zip(row.indices,row.data)}
    # Separate fitted content embeddings for recommendations; semantic tags repeat to weight intent.
    items=[]
    for item in catalog:
        item=dict(item)
        item["level"]="beginner" if item["equipment"] in ("Bodyweight","Machine","Dumbbells","Cable") else "intermediate"
        items.append(item)
    rec_vec=TfidfVectorizer(token_pattern=r"(?u)\b[a-zA-Z0-9]+\b")
    matrix=rec_vec.fit_transform([f"{i['group']} {i['muscle']} {i['muscle']} {i['equipment']} {i['type']} {i['level']}" for i in items])
    for i,item in enumerate(items):
        row=matrix.getrow(i); item["vector"]={str(j):round(float(v),7) for j,v in zip(row.indices,row.data)}
    def vocab(v): return {k:[int(i),round(float(v.idf_[i]),7)] for k,i in v.vocabulary_.items()}
    artifact={"version":"1.0","occupancy":{"algorithm":"Random Forest Regressor","trainRows":len(train),"testRows":len(test),"source":source,"mae":round(float(mean_absolute_error(test["occupancy_pct"],pred)),3),"rmse":round(float(np.sqrt(mean_squared_error(test["occupancy_pct"],pred))),3),"r2":round(float(r2_score(test["occupancy_pct"],pred)),4),"trees":trees},"retrieval":{"vocab":vocab(vec),"docs":docs},"recommendations":{"vocab":vocab(rec_vec),"items":items}}
    out=ROOT/"backend/ml/model.json";out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(artifact,separators=(",",":")))
    print(json.dumps({k:v for k,v in artifact["occupancy"].items() if k!="trees"},indent=2))
    print(f"Saved {out.relative_to(ROOT)}: {out.stat().st_size} bytes, {len(docs)} knowledge chunks, {len(items)} exercises")
if __name__=="__main__":main()
