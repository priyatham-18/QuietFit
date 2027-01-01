// Shared schema for new databases; existing tables and records are preserved.
const sqliteTables = [
    // Users table
    `CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT DEFAULT 'member',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`,

    `CREATE TABLE IF NOT EXISTS training_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL,
      day CHAR(10) NOT NULL,
      state VARCHAR(12) NOT NULL,
      revision INTEGER NOT NULL DEFAULT 1,
      details TEXT NOT NULL,
      FOREIGN KEY (member_id) REFERENCES users(id) ON DELETE CASCADE
    )`,

    // Workouts table
    `CREATE TABLE IF NOT EXISTS workouts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      difficulty TEXT,
      duration_minutes INTEGER,
      calories_burned INTEGER
    )`,

    // Progress table
    `CREATE TABLE IF NOT EXISTS progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL,
      weight REAL,
      body_fat REAL,
      bmi REAL,
      waist_cm REAL,
      chest_cm REAL,
      workout_score INTEGER,
      recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (member_id) REFERENCES users(id)
    )`,

    // Diet plans table
    `CREATE TABLE IF NOT EXISTS diet_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL,
      plan_name TEXT,
      daily_calories INTEGER,
      protein_grams INTEGER,
      carbs_grams INTEGER,
      fats_grams INTEGER,
      dietary_preference TEXT,
      description TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (member_id) REFERENCES users(id)
    )`,

    // Gym capacity table (for attendance)
    `CREATE TABLE IF NOT EXISTS gym_capacity (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      max_capacity INTEGER NOT NULL DEFAULT 100,
      current_occupancy INTEGER DEFAULT 0
    )`,

    // Attendance table
    `CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      check_in TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      check_out TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )`,

    // Memberships table
    `CREATE TABLE IF NOT EXISTS memberships (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      membership_type TEXT,
      start_date DATE,
      end_date DATE,
      status TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )`,

    // Trainer availability table
    `CREATE TABLE IF NOT EXISTS trainer_availability (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trainer_id INTEGER NOT NULL,
      day_of_week TEXT NOT NULL, -- e.g., 'Monday'
      start_time TEXT NOT NULL, -- HH:MM format
      end_time TEXT NOT NULL, -- HH:MM format
      status TEXT DEFAULT 'active',
      FOREIGN KEY (trainer_id) REFERENCES users(id)
    )`,

    // Workout templates table
    `CREATE TABLE IF NOT EXISTS workout_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trainer_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      exercises TEXT, -- JSON string of exercises
      is_public BOOLEAN DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (trainer_id) REFERENCES users(id)
    )`
  ];

const mysqlTables = sqliteTables.map(sql => sql
  .replaceAll('INTEGER PRIMARY KEY AUTOINCREMENT', 'INT PRIMARY KEY AUTO_INCREMENT')
  .replace('email TEXT UNIQUE NOT NULL', 'email VARCHAR(255) UNIQUE NOT NULL')
  .replace("role TEXT DEFAULT 'member'", "role VARCHAR(32) DEFAULT 'member'")
  .replace("status TEXT DEFAULT 'active'", "status VARCHAR(32) DEFAULT 'active'")
  .replaceAll('TIMESTAMP DEFAULT CURRENT_TIMESTAMP', 'DATETIME DEFAULT CURRENT_TIMESTAMP')
  .replace('check_out TIMESTAMP', 'check_out DATETIME NULL')
  .replaceAll(' REAL', ' DOUBLE'));

module.exports = { sqliteTables, mysqlTables };
