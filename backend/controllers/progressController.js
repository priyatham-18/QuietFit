const db = require("../config/db");

const getProgress = async (req, res) => {
    try {
        const memberId = req.user.id;

        const [progress] = await db.promise().query(
            `SELECT
                id,
                weight,
                body_fat,
                bmi,
                waist_cm,
                chest_cm,
                workout_score,
                recorded_at
             FROM progress
             WHERE member_id = ?
             ORDER BY recorded_at DESC`,
            [memberId]
        );

        res.status(200).json({
            progress
        });

    } catch (error) {
        console.error("Progress fetch error:", error);

        res.status(500).json({
            message: "Unable to fetch progress"
        });
    }
};

// Measurements are user-entered records, not diagnoses or health advice.
const createProgress = async (req, res) => {
    const body = req.body || {};
    const rules = {
        weight: [1, 1000],
        bmi: [1, 150],
        body_fat: [0, 100],
        waist_cm: [1, 500],
        chest_cm: [1, 500],
        workout_score: [0, 100],
    };
    const values = {};
    for (const [key, [min, max]] of Object.entries(rules)) {
        const value = body[key];
        if (value === undefined || value === null || value === "") {
            values[key] = null;
            continue;
        }
        if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max ||
            (key === "workout_score" && !Number.isInteger(value))) {
            return res.status(400).json({ message: "Invalid value for " + key.replaceAll("_", " ") });
        }
        values[key] = value;
    }
    if (Object.values(values).every(value => value === null)) {
        return res.status(400).json({ message: "Enter at least one measurement" });
    }
    try {
        const [result] = await db.promise().query(
            "INSERT INTO progress (member_id, weight, bmi, body_fat, waist_cm, chest_cm, workout_score) VALUES (?, ?, ?, ?, ?, ?, ?)",
            [req.user.id, values.weight, values.bmi, values.body_fat, values.waist_cm, values.chest_cm, values.workout_score]
        );
        const [records] = await db.promise().query(
            "SELECT id, weight, bmi, body_fat, waist_cm, chest_cm, workout_score, recorded_at FROM progress WHERE id = ? AND member_id = ?",
            [result.insertId, req.user.id]
        );
        res.status(201).json({ progress: records[0] });
    } catch (error) {
        console.error("Progress save error:", error.code || error.name);
        res.status(500).json({ message: "Unable to save your measurements" });
    }
};

module.exports = { getProgress, createProgress };