const router = require("express").Router();
const db = require("../config/db").promise();
const protect = require("../middleware/authMiddleware");

router.use(protect, (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});

// Older MySQL installations predate the log. Only initialize a missing table.
let initialized;
async function ensureLog() {
  try {
    await db.query("SELECT member_id, day, state, revision, details FROM training_sessions LIMIT 0");
  } catch (error) {
    if (error.code !== "ER_NO_SUCH_TABLE") throw error;
    const {mysqlTables} = require("../config/schema");
    await db.query(mysqlTables.find(sql => sql.includes("CREATE TABLE IF NOT EXISTS training_sessions")));
  }
}
router.use(async (req,res,next)=>{
  try {
    initialized ??= ensureLog().catch(error=>{initialized=undefined;throw error;});
    await initialized;
    next();
  } catch {
    res.status(503).json({message:"Training storage is unavailable. Please try again later."});
  }
});

function validDay(day) {
  if (typeof day !== "string" || !/^20\d{2}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(day + "T12:00:00Z");
  return Number.isFinite(+date) && date.toISOString().slice(0,10) === day;
}

function normalize(input) {
  const { title, day, sets, notes = "", state } = input || {};
  const name = value => typeof value === "string" && value.trim() && value.length <= 80;
  if (!name(title) || !validDay(day) || !["planned","active","completed"].includes(state)
      || typeof notes !== "string" || notes.length > 500 || !Array.isArray(sets)
      || sets.length > 100 || (state === "completed" && !sets.length)
      || (state === "planned" && sets.length)) return null;
  const clean = [];
  for (const set of sets) {
    if (!set || !name(set.exercise) || !Number.isInteger(set.reps) || set.reps < 1 || set.reps > 1000
        || !Number.isFinite(set.kg) || set.kg < 0 || set.kg > 2000) return null;
    clean.push({ exercise:set.exercise.trim(), reps:set.reps, kg:Math.round(set.kg * 100)/100 });
  }
  const data = { title:title.trim(), notes:notes.trim(), sets:clean };
  if (Buffer.byteLength(JSON.stringify(data)) > 58000) return null;
  return { day, state, data };
}

const unpack = row => ({ id:row.id, day:row.day, state:row.state, revision:row.revision, ...JSON.parse(row.details) });
const conflict = res => res.status(409).json({message:"This session changed elsewhere. Reload the log before editing."});

router.get("/", async (req,res) => {
  const [rows] = await db.query(
    "SELECT id, day, state, revision, details FROM training_sessions WHERE member_id = ? ORDER BY day DESC, id DESC",
    [req.user.id]);
  res.json(rows.map(unpack));
});

router.post("/", async (req,res) => {
  const entry = normalize(req.body);
  if (!entry || entry.state === "completed") return res.status(400).json({message:"Check the session name, date and sets."});
  const { day, state, data } = entry;
  if (state === "active") data.started = Date.now();
  const [result] = await db.query(
    "INSERT INTO training_sessions (member_id, day, state, details) VALUES (?, ?, ?, ?)",
    [req.user.id, day, state, JSON.stringify(data)]);
  res.status(201).json({id:result.insertId, day, state, revision:1, ...data});
});

router.put("/:id", async (req,res) => {
  const entry = normalize(req.body);
  const id = Number(req.params.id);
  if (!entry || !Number.isSafeInteger(id)) return res.status(400).json({message:"Check the session details and log at least one set before finishing."});
  const [rows] = await db.query("SELECT * FROM training_sessions WHERE id = ? AND member_id = ?", [id,req.user.id]);
  if (!rows.length) return res.status(404).json({message:"Session not found."});
  const previous = unpack(rows[0]);
  if (previous.revision !== req.body.revision) return conflict(res);
  const { day, state, data } = entry;
  const allowed = {planned:["planned","active"],active:["active","completed"],completed:["completed"]};
  if (!allowed[previous.state].includes(state)) return res.status(400).json({message:"Invalid session transition."});
  if (state !== "planned") data.started = previous.started || Date.now();
  if (state === "completed") data.finished = previous.finished || Date.now();
  const [result] = await db.query(
    "UPDATE training_sessions SET day = ?, state = ?, details = ?, revision = revision + 1 WHERE id = ? AND member_id = ? AND revision = ?",
    [day,state,JSON.stringify(data),id,req.user.id,previous.revision]);
  if (!result.affectedRows) return conflict(res);
  res.json({id,day,state,revision:previous.revision+1,...data});
});

router.delete("/:id", async (req,res) => {
  const id = Number(req.params.id);
  const revision = Number(req.query.revision);
  if (!Number.isSafeInteger(id) || !Number.isSafeInteger(revision)) return res.status(400).json({message:"Invalid session reference."});
  const [result] = await db.query("DELETE FROM training_sessions WHERE id = ? AND member_id = ? AND revision = ?", [id,req.user.id,revision]);
  if (!result.affectedRows) return conflict(res);
  res.json({deleted:true});
});

router.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  res.status(503).json({message:"Training log unavailable. Please try again later."});
});
module.exports = router;
