const db = require("../config/db");

// Return only the signed-in member's visits.
const getAttendance = async (req, res) => {
    try {
        const [visits] = await db.promise().query(
            "SELECT id, check_in, check_out FROM attendance WHERE user_id = ? ORDER BY check_in DESC, id DESC LIMIT 30",
            [req.user.id]
        );
        const [openVisits] = await db.promise().query(
            "SELECT id, check_in, check_out FROM attendance WHERE user_id = ? AND check_out IS NULL ORDER BY id DESC LIMIT 1",
            [req.user.id]
        );
        res.json({ activeVisit: openVisits[0] || null, visits });
    } catch (error) {
        console.error("Attendance history error:", error.code || error.name);
        res.status(500).json({ message: "Unable to load your gym visits" });
    }
};

const checkIn = async (req, res) => {
    try {
        const userId = req.user.id;

        // Check if the member is already inside
        const [existing] = await db.promise().query(
            "SELECT id FROM attendance WHERE user_id = ? AND check_out IS NULL",
            [userId]
        );

        if (existing.length > 0) {
            return res.status(400).json({
                message: "You are already checked in"
            });
        }

        const [capacity] = await db.promise().query(
            "SELECT max_capacity FROM gym_capacity ORDER BY id DESC LIMIT 1"
        );
        const [occupancy] = await db.promise().query(
            "SELECT COUNT(*) AS count FROM attendance WHERE check_out IS NULL"
        );
        if (!capacity.length) {
            return res.status(503).json({ message: "Gym capacity is not configured" });
        }
        if (Number(occupancy[0].count) >= Number(capacity[0].max_capacity)) {
            return res.status(409).json({ message: "The gym is currently at capacity. Try again later." });
        }

        // The conditional insert prevents ordinary repeated submissions.
        const [result] = await db.promise().query(
            "INSERT INTO attendance (user_id, check_in) SELECT ?, CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM attendance WHERE user_id = ? AND check_out IS NULL)",
            [userId, userId]
        );
        if (!result.affectedRows) return res.status(409).json({ message: "You are already checked in" });

        // Update current occupancy
        await db.promise().query(
            "UPDATE gym_capacity SET current_occupancy = current_occupancy + 1 WHERE id = (SELECT capacity.id FROM (SELECT id FROM gym_capacity ORDER BY id DESC LIMIT 1) AS capacity)"
        );

        res.status(201).json({
            message: "Check-in successful"
        });

    } catch (error) {
        console.error("Check-in error:", error);

        res.status(500).json({
            message: "Unable to check in"
        });
    }
};

const checkOut = async (req, res) => {
    try {
        const userId = req.user.id;

        const [attendance] = await db.promise().query(
            "SELECT id FROM attendance WHERE user_id = ? AND check_out IS NULL ORDER BY check_in DESC LIMIT 1",
            [userId]
        );

        if (attendance.length === 0) {
            return res.status(400).json({
                message: "You are not currently checked in"
            });
        }

        const [result] = await db.promise().query(
            "UPDATE attendance SET check_out = CURRENT_TIMESTAMP WHERE id = ? AND check_out IS NULL",
            [attendance[0].id]
        );
        if (!result.affectedRows) return res.status(409).json({ message: "You are already checked out" });

        // Update current occupancy
        await db.promise().query(
            "UPDATE gym_capacity SET current_occupancy = CASE WHEN current_occupancy - 1 > 0 THEN current_occupancy - 1 ELSE 0 END WHERE id = (SELECT capacity.id FROM (SELECT id FROM gym_capacity ORDER BY id DESC LIMIT 1) AS capacity)"
        );

        res.status(200).json({
            message: "Check-out successful"
        });

    } catch (error) {
        console.error("Check-out error:", error);

        res.status(500).json({
            message: "Unable to check out"
        });
    }
};

module.exports = {
    getAttendance,
    checkIn,
    checkOut
};