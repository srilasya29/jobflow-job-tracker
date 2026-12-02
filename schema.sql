-- ============================================================================
-- JobFlow Multi-User Database Schema
-- Run this script in MySQL Workbench to create or update your database.
-- ============================================================================

CREATE DATABASE IF NOT EXISTS jobflow_db;
USE jobflow_db;

-- 1. Create `users` table for multi-user authentication
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(50) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Create `jobs` table with `user_id` Foreign Key
CREATE TABLE IF NOT EXISTS jobs (
  id VARCHAR(50) PRIMARY KEY,
  user_id VARCHAR(50),
  company VARCHAR(100) NOT NULL,
  title VARCHAR(150) NOT NULL,
  status ENUM('wishlist', 'applied', 'shortlisted', 'interviewing', 'offer', 'rejected') NOT NULL DEFAULT 'applied',
  current_round VARCHAR(50) DEFAULT 'none',
  location VARCHAR(50) DEFAULT 'Remote',
  salary VARCHAR(100),
  url TEXT,
  date_applied VARCHAR(20),
  notes TEXT,
  resume_name VARCHAR(255),
  resume_size VARCHAR(50),
  resume_data LONGTEXT, -- Stores Base64 resume file data
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_user_jobs 
    FOREIGN KEY (user_id) REFERENCES users(id) 
    ON DELETE CASCADE
);

-- 3. Create `interview_rounds` table (linked to jobs)
CREATE TABLE IF NOT EXISTS interview_rounds (
  id VARCHAR(50) PRIMARY KEY,
  job_id VARCHAR(50) NOT NULL,
  round_type VARCHAR(100) NOT NULL,
  interviewer VARCHAR(100),
  scheduled_date VARCHAR(50),
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_job_interview 
    FOREIGN KEY (job_id) REFERENCES jobs(id) 
    ON DELETE CASCADE
);

-- ============================================================================
-- 4. Safe Migration for existing databases:
-- If your `jobs` table was created earlier without `user_id`, run this line:
-- ============================================================================
ALTER TABLE jobs ADD COLUMN user_id VARCHAR(50) AFTER id;

-- 5. Verify all 3 tables exist and inspect columns
SHOW TABLES;
DESCRIBE jobs;

