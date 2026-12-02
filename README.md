# JobFlow — Full-Stack Multi-User Job & Resume Tracker

JobFlow is a full-stack recruitment pipeline and resume tracking web application. Built with **Vanilla JavaScript/CSS**, a **Node.js/Express REST API**, and a **MySQL 8.0 relational database**, it gives job seekers a visual Kanban board to manage applications, track multi-round interviews, and store role-specific tailored resumes with complete user privacy.

![Stack](https://img.shields.io/badge/Stack-Node.js%20%7C%20Express%20%7C%20MySQL%20%7C%20Vanilla%20JS-blue)
![Auth](https://img.shields.io/badge/Auth-Bcrypt%20%2B%20JWT%20(7--Day)-emerald)

---

## 🚀 Quick Start

### 1. Prerequisites
- **Node.js** (v18+ recommended)
- **MySQL 8.0+** running locally

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Database & Environment
1. Copy [`.env.example`](./.env.example) to `.env` and fill in your MySQL credentials and JWT secret:
   ```ini
   PORT=3000
   DB_HOST=localhost
   DB_USER=root
   DB_PASSWORD="your_mysql_password"
   DB_NAME=jobflow_db
   DB_PORT=3306
   JWT_SECRET="replace_with_a_strong_random_secret_key"
   ```
2. Create the `jobflow_db` database in MySQL (or run [`schema.sql`](./schema.sql) in MySQL Workbench):
   ```sql
   CREATE DATABASE IF NOT EXISTS jobflow_db;
   ```
   *(The server also auto-creates and verifies `users`, `jobs`, and `interview_rounds` tables on startup.)*

### 4. Start the Server
```bash
npm start
```

### 5. Launch in Browser
Open `http://localhost:3000` in your browser. You will be greeted by the **JobFlow Authentication Gate** to sign in or create an account.

---

## ✨ Core Features

* 🔒 **Secure Multi-User Auth:** Password hashing (`bcryptjs`) and 7-day JWT session tokens (`jsonwebtoken`). Every user's job pipeline is strictly isolated.
* 🚪 **Fullscreen Auth Gate:** Unauthenticated visitors are met with a dedicated entrance screen. Once logged in, the dashboard loads automatically.
* 📋 **6-Stage Visual Kanban:** Move applications through *Wishlist*, *Applied*, *Shortlisted*, *Interviewing*, *Offer*, and *Rejected* with drag-and-drop.
* 📎 **Tailored Resume Attachments:** Upload and attach role-specific PDF or DOCX resumes (converted to Base64 and stored in MySQL).
* 🎯 **Interview Milestones:** Log specific rounds (HR Screen, Technical, Managerial, Exec Review) with interviewer names, dates, and prep notes.
* 📊 **Live Analytics & Response Rate:** Real-time metrics calculating total applied, shortlisted, interviewing, offers, and response rate percentage.
* 🔍 **Instant Search & Filters:** Search company, role, or notes with filters for work mode (Remote/Hybrid/Onsite) and resume attachments.
* 💾 **Data Portability:** Export your job search data as JSON or import backup files directly into your account.

---

## 📖 Technical Documentation

For an in-depth breakdown of the database schema, ER diagrams, REST API endpoints, and system architecture, read:
👉 **[ARCHITECTURE_AND_SPEC.md](./ARCHITECTURE_AND_SPEC.md)**
