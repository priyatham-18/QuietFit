// Additive, independently initialized nutrition tables. Existing member data is untouched.
const sqlite = [
  `CREATE TABLE IF NOT EXISTS nutrition_preferences (
    member_id INTEGER PRIMARY KEY, weight_kg REAL NOT NULL, reference_kind TEXT NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(member_id) REFERENCES users(id)
  )`,
  `CREATE TABLE IF NOT EXISTS nutrition_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT, member_id INTEGER NOT NULL, day_key TEXT NOT NULL,
    kind TEXT NOT NULL, meal TEXT NOT NULL, food_name TEXT NOT NULL, grams REAL,
    calories REAL, protein REAL, fiber REAL, carbs REAL, fat REAL, water_ml REAL,
    source TEXT NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(member_id) REFERENCES users(id)
  )`,
  "CREATE INDEX IF NOT EXISTS nutrition_member_day ON nutrition_entries(member_id,day_key,id)"
];
const mysql = [
  `CREATE TABLE IF NOT EXISTS nutrition_preferences (
    member_id INT PRIMARY KEY, weight_kg DOUBLE NOT NULL, reference_kind VARCHAR(16) NOT NULL,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(member_id) REFERENCES users(id)
  )`,
  `CREATE TABLE IF NOT EXISTS nutrition_entries (
    id INT PRIMARY KEY AUTO_INCREMENT, member_id INT NOT NULL, day_key CHAR(10) NOT NULL,
    kind VARCHAR(12) NOT NULL, meal VARCHAR(12) NOT NULL, food_name VARCHAR(160) NOT NULL, grams DOUBLE,
    calories DOUBLE, protein DOUBLE, fiber DOUBLE, carbs DOUBLE, fat DOUBLE, water_ml DOUBLE,
    source VARCHAR(16) NOT NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX nutrition_member_day(member_id,day_key,id), FOREIGN KEY(member_id) REFERENCES users(id)
  )`
];
module.exports={sqlite,mysql};
