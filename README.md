# 🏋️ IronPeak Gym Web App

![CI/CD](https://github.com/RitaChiu-hub/Gym-Hub-FullStack/actions/workflows/ci.yml/badge.svg)

**Live demo: [ironpeak.wanyuchiu.dev](https://ironpeak.wanyuchiu.dev)** — register an account to try it as a member.




https://github.com/user-attachments/assets/59e2a0ac-56b4-426f-b479-a45fe7e4e5bc




# Overview
This application provides a centralized platform for gym members and trainers to connect and manage fitness classes more efficiently. Traditional gym scheduling is often handled through paper sign-up sheets or manual messaging, making it hard to track availability or manage waitlists. This project aims to solve that problem by providing a dedicated website where anyone can browse upcoming classes, enroll, and manage their participation — while giving trainers full control over class creation and attendance.

# Features
# 1. User Roles
- Member role can browse, enroll in, and leave classes
- Trainer role can create, edit, and delete their own classes; manages attendance and member lists for those classes
- Admin role manages contact messages, assigns user roles, and sees a read-only overview of all classes
  - **Demo admin account: `ironpeak@gmail.com` / `admin123`**
 
# 2. Registration and Login
- Browsing is available after logging in
- New users register with a username, email, and password (at least 8 characters); every new account starts as a Member
- Emails are not case-sensitive: `Alex@gmail.com` and `alex@gmail.com` are the same account
- Trainer roles are assigned by an Admin from Admin Dashboard → Manage User Roles
- The login card shows the Sign In form by default; a "Don't have an account? Register" link at the bottom switches to the registration form
- After registration, you are returned to the Sign In form to log in with your credentials
- Once logged in, your profile can be accessed by clicking your username in the top-right header
- **Forgot password:** "Forgot your password? Reset password" on the login card sends a reset link by email; the link opens a page to choose a new password, expires after 1 hour, and works only once
 
# 3. Browsing Classes
- The Classes page lists all available classes for the current week
- Anyone with an account can browse all classes
- Each card displays the class name, level, trainer, schedule, term, and current enrollment status
- Members can switch My Classes to a Calendar view; trainers can switch to a Calendar view of the classes they teach
- Admins see every class read-only (trainer, schedule, and enrollment) without enrollment or management controls
 
# 4. Trainer Creating Classes
- Trainers see a + Create Class button on the Classes page
- When creating a class, trainers can set the name, date, time, level, capacity, and description
- Classes can be set to repeat on selected weekdays for up to 12 weeks automatically
- After creation, the new class appears immediately in the class list
 
# 5. Members Joining Classes
- Join Class if spots are available
- Join Waitlist if the class is full
- Leave Class or leave the waitlist at any time
- When an enrolled member leaves, the first person on the waitlist is automatically promoted and receives a notification
- Enrollment is concurrency-safe: when several members try to take the last spot at the same time, only one is enrolled and the rest join the waitlist
 
# 6. Trainer Class Management
Management controls (edit, delete, View Members) appear only on classes the trainer created. Classes taught by other trainers are shown read-only with the trainer's name.
- Edit class details at any time
- Delete a class with a confirmation prompt
- View Members — see enrolled members and the waitlist, and mark attendance
- Remove a member from the class; if they held an enrolled spot, the first person on the waitlist is promoted
 
# 7. Profile Page
- View account info: username, email, role, and membership
- Edit email inline without leaving the page
- Change password with current password verification
- Members can view their Class History: Upcoming, Past, and Attended classes
 
# 8. Notifications
- Every user has a 🔔 bell next to their name in the header; the red badge shows the unread count
- Members are notified when they are promoted from a waitlist; opening the bell marks them as read
- Admins see a preview of unread contact messages, with a shortcut to the Admin Dashboard; messages stay unread until handled there
- The bell checks for new notifications every 30 seconds
 
# 9. Contact & Admin Dashboard
- Any visitor can send a message to the gym via the Contact Us form
- Admins open the Admin Dashboard from their Profile Page, with two panels: Contact Messages and Manage User Roles
- Contact Messages can be filtered by All / Unread / Read
- Reply opens the admin's email app with the recipient, subject, and original message filled in, and marks the message as read
- Each message shows its status (Unread / Read), which can be switched with one click
- Manage User Roles lets the admin change a user's role between Member and Trainer
 
# Access Control
All permission checks are enforced on the server, not only in the UI:
- Every class and profile endpoint requires a valid JWT
- Trainer-only endpoints check the trainer role **and** that the trainer owns the class (members list, attendance, remove member, edit, delete)
- Attendance can only be marked for members with an enrolled spot
- Admin-only endpoints (messages, user roles) check the admin role
- Notifications are always looked up by the user id in the token, so users can only read their own
- Only members can join classes
- Password reset links use random one-time tokens; only a SHA-256 hash of each token is stored, and each link expires after 1 hour
- Login and password reset give the same reply for registered and unknown emails, so they cannot be used to discover accounts
 
# Installation & Setup
 
### Prerequisites
- Node.js
- PostgreSQL (e.g. [Postgres.app](https://postgresapp.com/) on macOS)
 
### 1. Install dependencies
```bash
# Backend (project root: gym-app-fullstack)
npm install
 
# Frontend
cd components
npm install
cd ..
```
 
### 2. Create the database
```bash
createdb gym_app
psql -d gym_app -f server/db/schema.sql
```
 
### 3. Create a `.env` file
Create `.env` in the project root (`gym-app-fullstack/`). It is listed in `.gitignore` and must never be committed.
 
```
PORT=3000
JWT_SECRET=<a long random string>
DB_HOST=localhost
DB_PORT=5432
DB_NAME=gym_app
DB_USER=<your PostgreSQL user>
DB_PASSWORD=<your PostgreSQL password, empty for Postgres.app>
 
# Optional: where reset links point (defaults to http://localhost:5173)
FRONTEND_URL=http://localhost:5173
 
# Optional: frontend addresses allowed to call the API, comma-separated
# (defaults to http://localhost:5173)
CORS_ORIGIN=http://localhost:5173
 
# Optional: encrypted database connection, required by AWS RDS
DB_SSL=false
 
# Optional: real email delivery. Without these, emails go to a free
# Ethereal test inbox and a preview link is printed in the backend terminal.
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
MAIL_FROM=IronPeak Gym <no-reply@your-domain.com>
```
 
Generate a `JWT_SECRET` with:
```bash
openssl rand -hex 32
```
 
### 4. Start the app
```bash
# Backend (from gym-app-fullstack/)
npm run dev
 
# Frontend (in a new terminal)
cd components
npm run dev
```
- Backend runs on: http://localhost:3000
- Frontend runs on: http://localhost:5173
 
On startup the backend prints ` Connected to PostgreSQL` if the database settings are correct.
 
# Testing
Run from `gym-app-fullstack/`:
```bash
npm test
```
79 backend API tests (Jest + Supertest) with a mocked database and mailer, covering 82% of backend lines (`npm run test:coverage`):
- **Auth**: registration, login, and token checks; new accounts are always members, emails are stored in lowercase, and the password hash is never returned
- **Password reset**: unknown emails get the same reply and no email, only token hashes are stored, and expired or used links are rejected
- **Classes**: only trainers can create classes, input validation, and trainers can only edit or delete their own classes
- **Enrollment**: only members can join, duplicate and full-class handling, waitlist promotion with a recorded notification, and every transaction releases its connection
- **Trainer tools**: trainers can only view members, mark attendance, and remove members in their own classes; waitlisted members cannot be marked as attended; removing an enrolled member promotes the waitlist inside one transaction
- **Admin**: only admins can read, mark, and delete contact messages and change roles; the admin role cannot be granted and admins cannot change their own role or another admin's
- **Notifications**: users only read and update their own notifications
 
Tests run automatically on every push and pull request via GitHub Actions, and the backend is deployed only after they pass (see [Deployment](#deployment)).
 
# Deployment
 
The app runs at [ironpeak.wanyuchiu.dev](https://ironpeak.wanyuchiu.dev), with the API at `ironpeak-api.wanyuchiu.dev`.
 
```
Browser ──HTTPS──▶ Cloudflare ─┬─▶ Cloudflare Workers ── React frontend (static files)
                               │
                               └─HTTPS──▶ AWS EC2 ── Caddy ──▶ Express (Docker) ──SSL──▶ AWS RDS (PostgreSQL)
```
 
| Part | Where it runs |
| --- | --- |
| Frontend | Cloudflare Workers, built from `main` with `VITE_API_URL` pointing at the API |
| Backend | Docker container on an AWS EC2 instance, behind a Caddy reverse proxy |
| Database | AWS RDS for PostgreSQL in the same VPC and availability zone |
| Email | Resend over SMTP, sending from `no-reply@wanyuchiu.dev` |
| DNS and TLS | Cloudflare, Full (strict) mode with a Cloudflare origin certificate on the server |
 
### CI/CD pipeline
Every push and pull request runs the backend tests. On a push to `main`, once the tests pass:
1. GitHub Actions gets short-lived AWS credentials through **OIDC**; no AWS keys are stored in GitHub.
2. It asks **AWS Systems Manager** to run `deploy.sh` on the EC2 instance.
3. The script pulls `main`, rebuilds the Docker image, restarts the container, and waits for its health check (`/api/health`) before reporting success.
 
Cloudflare rebuilds and deploys the frontend from `main` on its own.
 
### Security
- The database is not publicly accessible; its security group only accepts connections from the backend server
- The backend server only accepts HTTPS (443) from Cloudflare's IP ranges; port 80 is closed
- The Express container has no published port and is reached only by Caddy on a private Docker network
- Traffic is encrypted end to end: browser → Cloudflare → server (origin certificate) → database (SSL)
- The deploy role can only run commands on this one instance, and only for the `main` branch of this repository
- Production secrets live in an environment file on the server, never in the repository or the image
 
# Tech Stack
- Frontend : React (Vite)
- Backend : Node.js, Express
- Database : PostgreSQL
- Auth : JWT (JSON Web Token), bcrypt password hashing
- Email : Nodemailer (Ethereal test inbox in development)
- Testing : Jest, Supertest
- CI/CD : GitHub Actions (OIDC + AWS Systems Manager)
- Infrastructure : Docker, AWS (EC2, RDS, IAM), Caddy, Cloudflare (DNS, TLS, Workers)
- Email : Resend (production)
 
# Project Structure
 
<details>
<summary>Click to expand</summary>
 
```
.
├── .github/workflows/ci.yml       # Tests on every push; deploys the backend from main (repo root)
├── components                     # Frontend (React + Vite)
│   ├── public
│   │   └── images                 # Facility photos
│   ├── src
│   │   ├── assets
│   │   ├── component
│   │   │   ├── Button.jsx
│   │   │   ├── Footer.jsx
│   │   │   ├── Header.jsx
│   │   │   ├── Modal.jsx
│   │   │   ├── Nav.jsx
│   │   │   ├── NotificationBell.jsx
│   │   │   └── UserRoleManager.jsx
│   │   ├── context
│   │   │   ├── AuthContext.jsx
│   │   │   └── ClassesContext.jsx
│   │   ├── pages
│   │   │   ├── AdminPage.jsx
│   │   │   ├── CardsPage.jsx
│   │   │   ├── ForgotPasswordPage.jsx
│   │   │   ├── LoginPage.jsx
│   │   │   ├── PanelsPage.jsx
│   │   │   ├── ProfilePage.jsx
│   │   │   ├── ResetPasswordPage.jsx
│   │   │   └── TextPage.jsx
│   │   ├── App.css
│   │   ├── App.jsx
│   │   ├── config.js              # API address (VITE_API_URL)
│   │   ├── index.css
│   │   └── main.jsx
│   ├── eslint.config.js
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   └── wrangler.jsonc             # Cloudflare Workers static hosting
├── server                         # Backend (Express)
│   ├── controllers
│   │   ├── authController.js
│   │   ├── classesController.js
│   │   ├── messagesController.js
│   │   ├── notificationsController.js
│   │   └── usersController.js
│   ├── db
│   │   ├── index.js               # PostgreSQL connection pool
│   │   └── schema.sql             # Database schema
│   ├── middleware
│   │   └── auth.js                # JWT verification and role checks
│   ├── routes
│   │   ├── auth.js
│   │   ├── classes.js
│   │   ├── messages.js
│   │   ├── notifications.js
│   │   └── users.js
│   ├── tests
│   │   ├── auth.test.js
│   │   ├── classes.test.js
│   │   ├── enrollment.test.js
│   │   └── notifications.test.js
│   ├── utils
│   │   ├── enrollment.js
│   │   └── mailer.js              # Sends email (SMTP or Ethereal test inbox)
│   ├── app.js                     # Express app setup (imported by tests)
│   └── server.js                  # Starts the server
├── .dockerignore
├── .env                           # Local settings (not committed)
├── Dockerfile                     # Backend container image
├── package.json
└── package-lock.json
```
 
</details>
 
# Sources and Licensing
Pictures downloaded from https://unsplash.com/
 
