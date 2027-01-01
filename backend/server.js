const express = require("express");

const cors = require("cors");

const db = require("./config/db");

const userRoutes = require("./routes/userRoutes");

const availabilityRoutes = require("./routes/availabilityRoutes");

const attendanceRoutes = require("./routes/attendanceRoutes");

const workoutRoutes = require("./routes/workoutRoutes");

const membershipRoutes = require("./routes/membershipRoutes");

const trainerRoutes = require("./routes/trainerRoutes");

const progressRoutes = require("./routes/progressRoutes");

const aiRoutes = require("./routes/aiRoutes");
const aiLabRoutes = require("./routes/aiLabRoutes");

const dietRoutes = require("./routes/dietRoutes");
const nutritionRoutes = require("./routes/nutritionRoutes");

const templateRoutes = require("./routes/templatesRoutes");

const app = express();

app.use(cors());

app.use(express.json());

app.get("/api/health", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const jwtConfigured = Boolean(process.env.JWT_SECRET);
  let database = "unavailable";
  try {
    await db.health();
    database = "ready";
  } catch {
    // The public health endpoint intentionally does not expose internal errors.
  }
  const ready = database === "ready" && jwtConfigured;
  res.status(ready ? 200 : 503).json({
    status: ready ? "ready" : "unavailable",
    database,
    databaseMode: db.mode,
    ...(database === "unavailable" ? { diagnostic: db.failureReason() || "database_unavailable" } : {}),
    authentication: jwtConfigured ? "configured" : "unconfigured"
  });
});

app.use("/api", async (req, res, next) => {
  try {
    await db.ready();
    next();
  } catch {
    res.status(503).json({ message: "QuietFit is temporarily unavailable while the database connection is restored." });
  }
});

app.use("/api/users", (req, res, next) => {
  if (!process.env.JWT_SECRET) {
    return res.status(503).json({ message: "Sign-in is temporarily unavailable. Please try again later." });
  }
  next();
});

app.use("/api/users", userRoutes);

app.use("/api/availability", availabilityRoutes);

app.use("/api/attendance", attendanceRoutes);

app.use("/api/workouts", workoutRoutes);

app.use("/api/membership", membershipRoutes);

app.use("/api/trainers", trainerRoutes);

app.use("/api/progress", progressRoutes);
app.use("/api/training", require("./routes/trainingRoutes"));

app.use("/api/ai/lab", aiLabRoutes);
app.use("/api/ai", aiRoutes);

app.use("/api/diet", dietRoutes);
app.use("/api/nutrition", nutritionRoutes);

app.use("/api/templates", templateRoutes);

app.get("/", (req, res) => {
  res.send("QuietFit Backend is running!");
});

const PORT = process.env.PORT || 5000;

if (require.main === module && !process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`QuietFit server running on http://localhost:${PORT}`);
  });
}

module.exports = app;
