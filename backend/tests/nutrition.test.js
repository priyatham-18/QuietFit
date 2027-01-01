const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {cleanEntry,cleanPreference,summarize}=require('../services/nutritionService');
test('nutrition totals preserve unknown values and validate inputs',()=>{
  const sample=cleanEntry({date:'2026-12-30',kind:'food',meal:'Lunch',food_name:'Cooked lentils',protein:18,fiber:15.8,calories:232});
  const result=summarize([sample,cleanEntry({date:'2026-12-30',kind:'water',water_ml:350})]);
  assert.equal(result.protein,18);assert.equal(result.fiber,15.8);assert.equal(result.water_ml,350);
  assert.equal(result.missing.fat,1);assert.equal(result.missing.calories,0);
  assert.throws(()=>cleanEntry({date:'2026-02-30',kind:'water',water_ml:350}));
  assert.throws(()=>cleanEntry({date:'2026-12-30',kind:'water',water_ml:-1}));
  assert.throws(()=>cleanPreference({weight_kg:70,reference_kind:'adult',adult:false}));
});
test('members can keep their own persistent meal and hydration diary',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'quietfit-nutrition-test-'));
  process.env.DB_MODE='sqlite';process.env.SQLITE_PATH=path.join(dir,'test.db');
  process.env.JWT_SECRET='nutrition-test-only-secret';delete process.env.VERCEL;delete process.env.VERCEL_ENV;
  const app=require('../server');const server=app.listen(0,'127.0.0.1');
  try{
    if(!server.listening)await new Promise(resolve=>server.once('listening',resolve));
    const base='http://127.0.0.1:'+server.address().port+'/api';
    const call=async(route,{method='GET',body,token}={})=>{
      const res=await fetch(base+route,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
      return {status:res.status,body:await res.json()};
    };
    const signup=async email=>{
      const body={name:'Nutrition Test',email,password:'test-password-1234'};
      assert.equal((await call('/users/register',{method:'POST',body})).status,201);
      const login=await call('/users/login',{method:'POST',body});
      assert.equal(login.status,200);return login.body.token;
    };
    const token=await signup('nutrition-one@example.test'),other=await signup('nutrition-two@example.test');
    const date='2026-12-30',day='/nutrition/day?date='+date;
    assert.equal((await call(day)).status,401);
    const empty=await call(day,{token});assert.equal(empty.status,200);assert.equal(empty.body.totals.food_count,0);
    assert.equal((await call('/nutrition/preferences',{method:'PUT',token,body:{adult:true,weight_kg:70,reference_kind:'training'}})).status,200);
    const food={date,kind:'food',meal:'Lunch',food_name:'Lentils',grams:200,calories:232,protein:18,fiber:15.8,source:'reference'};
    const added=await call('/nutrition/entries',{method:'POST',token,body:food});
    assert.equal(added.status,201);const id=added.body.id;
    assert.equal((await call('/nutrition/entries',{method:'POST',token,body:{date,kind:'water',water_ml:250}})).status,201);
    const next=await call(day,{token});
    assert.equal(next.body.totals.protein,18);assert.equal(next.body.totals.water_ml,250);
    assert.equal(next.body.totals.missing.carbs,1);assert.equal(next.body.preferences.weight_kg,70);
    const otherDay=await call(day,{token:other});
    assert.equal(otherDay.body.entries.length,0);assert.equal(otherDay.body.preferences,null);
    assert.equal((await call('/nutrition/entries/'+id,{method:'PUT',token:other,body:food})).status,404);
    assert.equal((await call('/nutrition/entries/'+id,{method:'DELETE',token:other})).status,404);
    assert.equal((await call('/nutrition/entries/'+id,{method:'PUT',token,body:{...food,protein:20}})).body.totals.protein,20);
    const history=await call('/nutrition/history?end='+date,{token});
    assert.equal(history.status,200);assert.equal(history.body.days.length,7);
    assert.equal(history.body.days[6].protein,20);assert.equal(history.body.days[6].water_ml,250);
    assert.equal((await call('/nutrition/day?date=2026-12-29',{token})).body.entries.length,0);
    assert.equal((await call('/nutrition/entries/'+id,{method:'DELETE',token})).status,200);
    assert.equal((await call(day,{token})).body.totals.food_count,0);
    assert.equal((await call('/nutrition/preferences',{method:'DELETE',token})).status,200);
    assert.equal((await call(day,{token})).body.preferences,null);
    assert.equal((await call('/nutrition/entries',{method:'POST',token,body:{date,kind:'water',water_ml:-100}})).status,400);
  }finally{
    await new Promise(resolve=>server.close(resolve));
    require('../config/db').closeLocal();
    await fs.rm(dir,{recursive:true,force:true});
  }
});
