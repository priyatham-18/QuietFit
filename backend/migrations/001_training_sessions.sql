CREATE TABLE IF NOT EXISTS training_sessions (
      id INT PRIMARY KEY AUTO_INCREMENT,
      member_id INTEGER NOT NULL,
      day CHAR(10) NOT NULL,
      state VARCHAR(12) NOT NULL,
      revision INTEGER NOT NULL DEFAULT 1,
      details TEXT NOT NULL,
      FOREIGN KEY (member_id) REFERENCES users(id) ON DELETE CASCADE
    );
