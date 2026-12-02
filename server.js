const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'jobflow_default_secret_key_change_me';

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Serve frontend static files
app.use(express.static(__dirname));

// ============================================================================
// Authentication Middleware (Wristband Validator)
// ============================================================================
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // "Bearer <TOKEN>"

  if (!token) {
    return res.status(401).json({ error: 'Access denied. Please log in.' });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid or expired session. Please log in again.' });
    }
    req.user = user; // Attach user payload ({ id, email, name }) to request
    next();
  });
}

// ============================================================================
// Auth Routes (Sign Up, Log In, Current User)
// ============================================================================

/**
 * POST /api/auth/register — Create a new user account
 */
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required.' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    // Check if email already exists
    const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [email.toLowerCase().trim()]);
    if (existing.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    // Hash the password with bcrypt (10 salt rounds)
    const passwordHash = await bcrypt.hash(password, 10);
    const userId = `usr_${Date.now()}`;

    await pool.query(
      'INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)',
      [userId, name.trim(), email.toLowerCase().trim(), passwordHash]
    );

    // Generate JWT token (valid for 7 days)
    const token = jwt.sign({ id: userId, email: email.toLowerCase().trim(), name }, JWT_SECRET, { expiresIn: '7d' });

    res.status(201).json({
      success: true,
      token,
      user: { id: userId, name, email: email.toLowerCase().trim() }
    });
  } catch (error) {
    console.error('Error during registration:', error);
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

/**
 * POST /api/auth/login — Log in existing user
 */
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    // Find user by email
    const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [email.toLowerCase().trim()]);
    if (rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const user = rows[0];

    // Compare entered password with stored bcrypt hash
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    if (!isPasswordValid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    // Generate JWT token
    const token = jwt.sign({ id: user.id, email: user.email, name: user.name }, JWT_SECRET, { expiresIn: '7d' });

    res.json({
      success: true,
      token,
      user: { id: user.id, name: user.name, email: user.email }
    });
  } catch (error) {
    console.error('Error during login:', error);
    res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

/**
 * GET /api/auth/me — Return currently authenticated user profile
 */
app.get('/api/auth/me', authenticateToken, (req, res) => {
  res.json({ user: req.user });
});

// ============================================================================
// Scoped Job Application Routes (Private to each user)
// ============================================================================

/**
 * GET /api/jobs — Fetch applications belonging to the logged-in user
 */
app.get('/api/jobs', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;

    // Fetch jobs for this user only
    const [jobs] = await pool.query('SELECT * FROM jobs WHERE user_id = ? ORDER BY created_at DESC', [userId]);

    // Fetch interview rounds
    const [rounds] = await pool.query(
      `SELECT r.* FROM interview_rounds r 
       JOIN jobs j ON r.job_id = j.id 
       WHERE j.user_id = ? 
       ORDER BY r.created_at ASC`,
      [userId]
    );

    const roundsByJob = {};
    rounds.forEach(r => {
      if (!roundsByJob[r.job_id]) roundsByJob[r.job_id] = [];
      roundsByJob[r.job_id].push({
        id: r.id,
        type: r.round_type,
        interviewer: r.interviewer,
        date: r.scheduled_date,
        notes: r.notes
      });
    });

    const formattedJobs = jobs.map(j => ({
      id: j.id,
      company: j.company,
      title: j.title,
      status: j.status,
      currentRound: j.current_round,
      location: j.location,
      salary: j.salary,
      url: j.url,
      dateApplied: j.date_applied,
      notes: j.notes,
      resume: j.resume_name ? {
        fileName: j.resume_name,
        fileSize: j.resume_size,
        dataUrl: j.resume_data
      } : null,
      interviews: roundsByJob[j.id] || []
    }));

    res.json(formattedJobs);
  } catch (error) {
    console.error('Error fetching jobs:', error);
    res.status(500).json({ error: 'Failed to retrieve jobs from database' });
  }
});

/**
 * POST /api/jobs — Create a new job application for the logged-in user
 */
app.post('/api/jobs', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const {
      id, company, title, status, currentRound,
      location, salary, url, dateApplied, notes, resume
    } = req.body;

    const resumeName = resume ? resume.fileName : null;
    const resumeSize = resume ? resume.fileSize : null;
    const resumeData = resume ? resume.dataUrl : null;

    const sql = `
      INSERT INTO jobs 
        (id, user_id, company, title, status, current_round, location, salary, url, date_applied, notes, resume_name, resume_size, resume_data)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    await pool.query(sql, [
      id, userId, company, title, status || 'applied', currentRound || 'none',
      location || 'Remote', salary || '', url || '', dateApplied || '',
      notes || '', resumeName, resumeSize, resumeData
    ]);

    res.status(201).json({ success: true, id });
  } catch (error) {
    console.error('Error creating job:', error);
    res.status(500).json({ error: 'Failed to create job application' });
  }
});

/**
 * PUT /api/jobs/:id/status — Update status on Drag & Drop (verified by user_id)
 */
app.put('/api/jobs/:id/status', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;
    const { status, currentRound } = req.body;

    const sql = `UPDATE jobs SET status = ?, current_round = ? WHERE id = ? AND user_id = ?`;
    await pool.query(sql, [status, currentRound || 'none', id, userId]);

    res.json({ success: true });
  } catch (error) {
    console.error('Error updating status:', error);
    res.status(500).json({ error: 'Failed to update application status' });
  }
});

/**
 * PUT /api/jobs/:id — Full edit of a job application (verified by user_id)
 */
app.put('/api/jobs/:id', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;
    const {
      company, title, status, currentRound,
      location, salary, url, dateApplied, notes, resume
    } = req.body;

    const resumeName = resume ? resume.fileName : null;
    const resumeSize = resume ? resume.fileSize : null;
    const resumeData = resume ? resume.dataUrl : null;

    const sql = `
      UPDATE jobs SET
        company = ?, title = ?, status = ?, current_round = ?,
        location = ?, salary = ?, url = ?, date_applied = ?, notes = ?,
        resume_name = ?, resume_size = ?, resume_data = ?
      WHERE id = ? AND user_id = ?
    `;

    await pool.query(sql, [
      company, title, status, currentRound,
      location, salary, url, dateApplied, notes,
      resumeName, resumeSize, resumeData, id, userId
    ]);

    res.json({ success: true });
  } catch (error) {
    console.error('Error updating job:', error);
    res.status(500).json({ error: 'Failed to update job application' });
  }
});

/**
 * DELETE /api/jobs/:id — Delete a job application (verified by user_id)
 */
app.delete('/api/jobs/:id', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;
    await pool.query('DELETE FROM jobs WHERE id = ? AND user_id = ?', [id, userId]);
    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting job:', error);
    res.status(500).json({ error: 'Failed to delete job application' });
  }
});

/**
 * DELETE /api/jobs — Clear all jobs for this user only
 */
app.delete('/api/jobs', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    await pool.query('DELETE FROM jobs WHERE user_id = ?', [userId]);
    res.json({ success: true, message: 'All applications cleared' });
  } catch (error) {
    console.error('Error clearing jobs:', error);
    res.status(500).json({ error: 'Failed to clear applications' });
  }
});

/**
 * POST /api/jobs/:id/interviews — Add an interview milestone round
 */
app.post('/api/jobs/:id/interviews', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const { id: jobId } = req.params;
    const { id, type, interviewer, date, notes } = req.body;

    // Verify job belongs to this user
    const [check] = await pool.query('SELECT id FROM jobs WHERE id = ? AND user_id = ?', [jobId, userId]);
    if (check.length === 0) {
      return res.status(404).json({ error: 'Job not found or access denied.' });
    }

    const sql = `
      INSERT INTO interview_rounds (id, job_id, round_type, interviewer, scheduled_date, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `;

    await pool.query(sql, [id, jobId, type, interviewer || '', date || '', notes || '']);
    res.status(201).json({ success: true, id });
  } catch (error) {
    console.error('Error adding interview round:', error);
    res.status(500).json({ error: 'Failed to log interview round' });
  }
});

/**
 * DELETE /api/interviews/:id — Remove an interview round
 */
app.delete('/api/interviews/:id', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;

    // Delete round if parent job belongs to this user
    await pool.query(
      `DELETE r FROM interview_rounds r
       JOIN jobs j ON r.job_id = j.id
       WHERE r.id = ? AND j.user_id = ?`,
      [id, userId]
    );

    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting round:', error);
    res.status(500).json({ error: 'Failed to remove interview round: ' + error.message });
  }
});

// ============================================================================
// Automatic Database Schema Migration & Verification
// ============================================================================
async function initDatabaseSchema() {
  try {
    // 1. Ensure users table exists
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(50) PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        email VARCHAR(150) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // 2. Ensure jobs table exists
    await pool.query(`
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
        resume_data LONGTEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // 3. Ensure user_id column exists in jobs
    const [cols] = await pool.query("SHOW COLUMNS FROM jobs LIKE 'user_id'");
    if (cols.length === 0) {
      console.log('🔄 Migrating jobs table: adding user_id column...');
      await pool.query("ALTER TABLE jobs ADD COLUMN user_id VARCHAR(50) AFTER id");
      console.log('✅ Added user_id column to jobs table.');
    }

    // 4. Ensure interview_rounds table exists
    await pool.query(`
      CREATE TABLE IF NOT EXISTS interview_rounds (
        id VARCHAR(50) PRIMARY KEY,
        job_id VARCHAR(50) NOT NULL,
        round_type VARCHAR(100) NOT NULL,
        interviewer VARCHAR(100),
        scheduled_date VARCHAR(50),
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    console.log('✅ Database schema verified and up to date.');
  } catch (err) {
    console.error('❌ Database schema verification error:', err.message);
  }
}

// Start Express Server
app.listen(PORT, async () => {
  console.log(`🚀 JobFlow backend server running at: http://localhost:${PORT}`);
  await initDatabaseSchema();
});

