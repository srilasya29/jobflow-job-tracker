# JobFlow — Full-Stack Application Architecture & AI Specification

> **Comprehensive Technical Specification & System Blueprint**  
> *Target Audience:* AI Engineering Agents, Developers, and System Architects.  
> *Project Directory:* `job-tracker/`

---

## 1. Executive Summary & Purpose

**JobFlow** is a modern, full-stack multi-user recruitment tracking web application. It allows job seekers to organize their career pipeline across a visual 6-stage Kanban board, log granular interview rounds, track compensation packages, and store role-specific tailored resumes. 

The application utilizes a **Node.js/Express REST backend**, a **relational MySQL database** with automatic runtime schema migrations, and a responsive **Glassmorphic Vanilla JavaScript/CSS frontend** with a strict JWT-authenticated security gate.

---

## 2. System Architecture & Topology

```mermaid
graph TD
    Client["Browser Client (HTML5 / CSS3 / Vanilla JS)"]
    AuthGate["Fullscreen Auth Gate (Sign In / Register)"]
    Dashboard["Kanban Dashboard & Modals"]
    Express["Express Server (server.js :3000)"]
    JWTMiddleware["authenticateToken Middleware"]
    AuthRoutes["Auth Endpoints (/api/auth)"]
    JobRoutes["Scoped Job Endpoints (/api/jobs)"]
    MySQL[("MySQL 8.0 Database (jobflow_db)")]

    Client -->|No Valid Token| AuthGate
    Client -->|Valid JWT Session| Dashboard
    AuthGate -->|POST /api/auth/register, /login| AuthRoutes
    Dashboard -->|Bearer Token + Requests| JWTMiddleware
    JWTMiddleware --> JobRoutes
    AuthRoutes -->|bcrypt verify / insert| MySQL
    JobRoutes -->|WHERE user_id = ?| MySQL
```

### High-Level Layers:
1. **Frontend Presentation Layer (`index.html`, `styles.css`):**
   - Pure HTML5 semantic elements and custom modern CSS with glassmorphic depth, dark mode aesthetics, CSS grid/flexbox, and CSS variable tokens.
   - Zero external frontend frameworks (No React, Vue, or Angular required) to maintain fast load times and clean DOM manipulation.
2. **Client State Controller (`app.js`):**
   - Manages client-side pipeline state, native HTML5 drag-and-drop between columns, metric calculations, resume file processing, modal interactions, and REST API communication.
3. **Backend API Layer (`server.js`, `db.js`):**
   - Express 4.x REST API listening on port 3000.
   - CORS enabled for cross-origin local requests.
   - JSON body parsing with 10MB payload limits (to accommodate Base64 resume documents).
4. **Data Persistence Layer (`schema.sql`, MySQL 8.0):**
   - Relational database schema with referential integrity (`CASCADE DELETE`) linking users, job applications, and interview milestones.

---

## 3. Database Schema (`jobflow_db`)

The database consists of three relational tables:

```mermaid
erDiagram
    USERS ||--o{ JOBS : "creates (1:N)"
    JOBS ||--o{ INTERVIEW_ROUNDS : "has (1:N)"

    USERS {
        VARCHAR(50) id PK "usr_timestamp"
        VARCHAR(100) name "Full Name"
        VARCHAR(150) email "Unique Email"
        VARCHAR(255) password_hash "Bcrypt Hash"
        TIMESTAMP created_at "Auto timestamp"
    }

    JOBS {
        VARCHAR(50) id PK "job_timestamp"
        VARCHAR(50) user_id FK "References users(id)"
        VARCHAR(100) company "Company Name"
        VARCHAR(150) title "Job Title"
        ENUM status "wishlist, applied, shortlisted, interviewing, offer, rejected"
        VARCHAR(50) current_round "none, hr_round, technical, managerial, final_round"
        VARCHAR(50) location "Remote, Hybrid, Onsite"
        VARCHAR(100) salary "Compensation Range"
        TEXT url "Posting Link"
        VARCHAR(20) date_applied "YYYY-MM-DD"
        TEXT notes "Application notes"
        VARCHAR(255) resume_name "File name"
        VARCHAR(50) resume_size "Formatted size"
        LONGTEXT resume_data "Base64 data URL"
        TIMESTAMP created_at "Auto timestamp"
    }

    INTERVIEW_ROUNDS {
        VARCHAR(50) id PK "round_timestamp"
        VARCHAR(50) job_id FK "References jobs(id)"
        VARCHAR(100) round_type "e.g. HR Screen, Technical"
        VARCHAR(100) interviewer "Interviewer details"
        VARCHAR(50) scheduled_date "Scheduled date & time"
        TEXT notes "Preparation notes"
        TIMESTAMP created_at "Auto timestamp"
    }
```

### Automatic Runtime Migration:
On backend startup (`server.js`), `initDatabaseSchema()` executes:
- Creates `users`, `jobs`, and `interview_rounds` tables if not present.
- Inspects `jobs` with `SHOW COLUMNS FROM jobs LIKE 'user_id'`; automatically executes `ALTER TABLE jobs ADD COLUMN user_id VARCHAR(50) AFTER id` if upgrading an older single-user database.

---

## 4. Authentication & Security Architecture

1. **Password Hashing:**
   - Handled via `bcryptjs`.
   - Salt factor: 10 rounds. Passwords are never stored or logged in plain text.
2. **Stateless JWT Tokens:**
   - Generated with `jsonwebtoken`.
   - Payload: `{ id: user.id, email: user.email, name: user.name }`.
   - Expiration: `7d` (7 days).
   - Secret key sourced from `.env` (`JWT_SECRET`).
3. **Middleware Authorization (`authenticateToken`):**
   - Inspects `Authorization: Bearer <TOKEN>` header.
   - Rejects unauthenticated or malformed requests with `401 Unauthorized` or `403 Forbidden`.
   - Populates `req.user` for all subsequent route handlers.
4. **Data Isolation:**
   - Every database query in `/api/jobs` enforces `WHERE user_id = req.user.id`.
   - Users are strictly isolated; under no circumstances can User A view, query, modify, or delete User B's applications.
5. **Frontend Auth Gate (`#auth-gate-screen`):**
   - When no valid session token exists in `localStorage`, the main dashboard (`#app-layout`) is completely hidden from the DOM (`display: none;`).
   - The user is presented with a full-page branded welcome card supporting both **Sign In** and **Create Account**.
   - Input forms enforce `autocomplete="off"` and `autocomplete="new-password"` with explicit form resets on logout to avoid residual credential leakage.

---

## 5. API Route Specification

### 5.1 Authentication Routes (`/api/auth`)

| Method | Route | Auth Required | Description | Request Body | Response |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | No | Creates new user account | `{ name, email, password }` | `{ success: true, token, user }` |
| `POST` | `/api/auth/login` | No | Authenticates user credentials | `{ email, password }` | `{ success: true, token, user }` |
| `GET` | `/api/auth/me` | Bearer Token | Validates existing session | None | `{ user: { id, email, name } }` |

### 5.2 Scoped Jobs Routes (`/api/jobs`)

| Method | Route | Auth Required | Description | Request Body | Response |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/jobs` | Bearer Token | Retrieves all applications belonging to the user | None | `Array<JobObject>` (sorted by `created_at DESC`) |
| `POST` | `/api/jobs` | Bearer Token | Creates a new job application | `JobObject` | `{ success: true, id }` |
| `PUT` | `/api/jobs/:id` | Bearer Token | Updates full application details | `JobObject` | `{ success: true }` |
| `PUT` | `/api/jobs/:id/status` | Bearer Token | Updates status on Drag & Drop | `{ status, currentRound }` | `{ success: true }` |
| `DELETE` | `/api/jobs/:id` | Bearer Token | Deletes a job application | None | `{ success: true }` |
| `DELETE` | `/api/jobs` | Bearer Token | Clears all applications for this user | None | `{ success: true, message }` |

### 5.3 Interview Milestones Routes

| Method | Route | Auth Required | Description | Request Body | Response |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/jobs/:id/interviews` | Bearer Token | Adds interview round to job | `{ id, type, interviewer, date, notes }` | `{ success: true, id }` |
| `DELETE` | `/api/interviews/:id` | Bearer Token | Deletes an interview round | None | `{ success: true }` |

---

## 6. Frontend Features & UX Specifications

1. **Kanban Pipeline Columns (6 Stages):**
   - **Wishlist:** Bookmarked target roles.
   - **Applied:** Actively submitted applications.
   - **Shortlisted:** Profile reviewed and approved by recruiter.
   - **Interviewing:** In-progress interview stages (HR Screen, Technical, Managerial, Final Round).
   - **Offer:** Offers received with compensation details.
   - **Rejected / Archived:** Historical reference.
2. **Drag & Drop Reordering:**
   - HTML5 Drag and Drop API (`dragstart`, `dragover`, `drop`).
   - Dragging a card into a new column immediately updates client state and sends `PUT /api/jobs/:id/status` to MySQL.
3. **Tailored Resume Attachments:**
   - File drag-and-drop dropzone supporting PDF/DOCX (up to 5MB).
   - Converted to Base64 data URLs via `FileReader.readAsDataURL`.
   - Stored in MySQL `jobs.resume_data` (`LONGTEXT`) and downloadable directly from the card or detail view.
4. **Granular Metrics Summary:**
   - Calculates Total Applied, Shortlisted, Interviewing, Offers, and **Response Rate %** in real-time.
5. **Search & Multi-Filtering:**
   - Live text search filtering across company, role title, and notes.
   - Secondary filters for Work Mode (`Remote`, `Hybrid`, `Onsite`) and Resume Status (`With Resume`, `Without Resume`).
6. **Data Portability:**
   - **Export Data:** Generates a structured JSON backup of all applications, attached resumes, and interview timelines.
   - **Import Data:** Uploads and validates a JSON backup into the current account.

---

## 7. Project File Structure

```text
job-tracker/
├── .env                       # Local secrets (DB credentials & JWT secret, gitignored)
├── .env.example               # Safe environment variable template
├── .gitignore                 # Excludes .env, node_modules/, and logs from Git
├── app.js                     # Frontend client controller & event handlers
├── ARCHITECTURE_AND_SPEC.md   # This specification document
├── db.js                      # MySQL2 connection pool setup
├── index.html                 # Main markup (Auth Gate, Kanban, & Modals)
├── package.json               # Node.js project manifest & dependencies
├── package-lock.json          # Dependency lockfile
├── README.md                  # Project overview & quickstart guide
├── schema.sql                 # MySQL schema definitions & reference queries
├── server.js                  # Express REST API, auth routes, & auto-migration
└── styles.css                 # Design system, glassmorphism, responsive styles
```

---

## 8. Environment Variables (`.env`)

Copy `.env.example` to `.env` and fill in your values:

```ini
PORT=3000
DB_HOST=localhost
DB_USER=root
DB_PASSWORD="<YOUR_MYSQL_PASSWORD>"
DB_NAME=jobflow_db
DB_PORT=3306
JWT_SECRET="<YOUR_SECURE_JWT_SECRET>"
```

---

## 9. Startup & Verification Instructions

### 1. Ensure MySQL is Running:
Verify your local MySQL 8.0 service is running and create the `jobflow_db` database (or run `schema.sql`).

### 2. Install Dependencies & Start Backend:
```bash
npm install
npm start
```
*Expected Console Output:*
```text
🚀 JobFlow backend server running at: http://localhost:3000
✅ Successfully connected to MySQL database: jobflow_db
✅ Database schema verified and up to date.
```

### 3. Open in Browser:
Navigate to `http://localhost:3000` to interact with the application.

