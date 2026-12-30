# ExamDates Portal

A second-year-level full-stack project using HTML, CSS, JavaScript, Node.js, Express and MongoDB.

## Features
- Register and login (passwords hashed using bcrypt).
- JWT-based login session.
- Browse and search exam dates by category.
- Follow/unfollow exams and see your personal upcoming dates.
- CRUD for personal exam entries: create, read, update and delete.
- Browser notification / reminder summary.
- Sample exam records are inserted automatically into an empty database.

## 1. Requirements
Install Node.js LTS and create a free MongoDB Atlas database.

## 2. Configure MongoDB
1. Sign in to MongoDB Atlas and create a free cluster.
2. Create a database user and password.
3. In Network Access, allow your development IP address. For a short classroom demo you may use `0.0.0.0/0`, but use a strong database password.
4. Choose Connect > Drivers and copy the Node.js connection string.
5. Copy `.env.example` to `.env` and fill in your values:

```env
PORT=3000
MONGODB_URI=mongodb+srv://USERNAME:PASSWORD@CLUSTER.mongodb.net/examdates
JWT_SECRET=use_a_long_random_secret_here
```

Do not upload `.env` to GitHub.

## 3. Run locally
Open a terminal in this project folder:

```bash
npm install
npm run dev
```

Open http://localhost:3000

If `npm run dev` does not work, use `npm start`.

## 4. Deploy on Render
1. Push this project to a GitHub repository.
2. In Render, choose New > Web Service and connect that repository.
3. Runtime: Node. Build command: `npm install`. Start command: `npm start`.
4. Add environment variables in Render:
   - `MONGODB_URI` = your Atlas connection string
   - `JWT_SECRET` = a long random secret
   - `NODE_ENV` = `production`
5. Click Deploy. Open the generated Render URL.

The app serves the frontend and API from the same service, so no separate frontend deployment or CORS URL setup is needed.

## API routes
| Method | Route | Purpose | Login |
|---|---|---|---|
| POST | `/api/auth/register` | Create account | No |
| POST | `/api/auth/login` | Login | No |
| GET | `/api/exams` | List sample/public and own exams | No |
| POST | `/api/exams` | Create a personal exam | Yes |
| PUT | `/api/exams/:id` | Update your personal exam | Yes |
| DELETE | `/api/exams/:id` | Delete your personal exam | Yes |
| POST | `/api/exams/:id/follow` | Follow an exam | Yes |
| DELETE | `/api/exams/:id/follow` | Unfollow an exam | Yes |
| GET | `/api/my-exams` | Get your followed exams | Yes |
| GET | `/api/health` | Check API status | No |

## CRUD explanation for viva
- **Create:** `POST /api/exams` stores a new exam document in MongoDB.
- **Read:** `GET /api/exams` and `GET /api/my-exams` fetch exam documents.
- **Update:** `PUT /api/exams/:id` edits an exam owned by the logged-in user.
- **Delete:** `DELETE /api/exams/:id` removes an exam owned by the logged-in user.
- **MongoDB:** `User` and `Exam` are Mongoose models/collections.
- **Authentication:** bcrypt hashes passwords; JWT verifies the logged-in user.

## Important notes
- Dates included in the starter data are demonstration dates, not official schedules.
- This is a student project starter, not a production-grade exam notification service. Browser notifications only work after permission is granted and the page is open; they are not automatic scheduled email/SMS reminders.
- For production, add request validation, rate limiting, secure cookie-based sessions, admin roles for shared exam data, and HTTPS.
