const express = require("express");
const protect = require("../middleware/authMiddleware");

const {
    getProgress, createProgress
} = require("../controllers/progressController");

const router = express.Router();

router.get("/", protect, getProgress);
router.post("/", protect, createProgress);

module.exports = router;