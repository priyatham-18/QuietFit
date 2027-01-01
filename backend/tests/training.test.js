const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
process.env.DB_MODE = "sqlite";
process.env.SQLITE_PATH = ":memory:";
process.env.JWT_SECRET = require("node:crypto").randomUUID();
const app = require("../server");
const db = require("../config/db");

test("member training lifecycle, validation, isolation and stale updates", async t => {
  await db.ready();
  for (const id of [1,2]) {
    await db.promise().query("INSERT INTO users (id,name,email,password) VALUES (?,?,?,?)",[id,"Test",id+"@example.org","unused"]);
  }
  const server = app.listen(0,"127.0.0.1");
  await require("node:events").once(server,"listening");
  t.after(()=>server.close());
  async function call(method, path, body, status, id=1) {
    const res = await fetch("http://127.0.0.1:"+server.address().port+"/api/training"+path,{
      method, headers:{"Content-Type":"application/json",...(id?{Authorization:"Bearer "+jwt.sign({id},process.env.JWT_SECRET)}:{})},
      body:JSON.stringify(body)
    });
    const json = await res.json();
    assert.equal(res.status,status,JSON.stringify(json));
    return json;
  }
  await call("GET","",undefined,401,0);
  const input={title:"Push",day:"2027-01-01",state:"planned",sets:[],member_id:2};
  await call("POST","",{...input,day:"2027-02-29"},400);
  const plan=await call("POST","",input,201);
  const path="/"+plan.id;
  assert.deepEqual(await call("GET","",undefined,200,2),[]);
  await call("PUT",path,plan,404,2);
  await call("DELETE",path+"?revision=1",undefined,409,2);
  const live=await call("PUT",path,{...plan,state:"active"},200);
  await call("PUT",path,plan,409);
  await call("PUT",path,{...live,state:"completed"},400);
  const lift={exercise:"Bench",kg:25.5,reps:10};
  await call("PUT",path,{...live,sets:[{...lift,reps:-1}]},400);
  const logged=await call("PUT",path,{...live,sets:[lift]},200);
  const done=await call("PUT",path,{...logged,state:"completed"},200);
  assert.equal(done.started,live.started);
  assert.ok(done.finished >= done.started);
  assert.deepEqual((await call("GET","",undefined,200))[0].sets,[lift]);
  await call("DELETE",path+"?revision=1",undefined,409);
  await call("DELETE",path+"?revision="+done.revision,undefined,200);
  assert.deepEqual(await call("GET","",undefined,200),[]);
});
