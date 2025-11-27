# Human Resource Management System (HRMS)

A full-stack HRMS application with React frontend and Node.js backend, featuring employee and team management with audit logging.

## Features

- **Authentication**: Organization account creation and user login
- **Employee Management**: Full CRUD operations for employees
- **Team Management**: Full CRUD operations for teams
- **Employee-Team Relationships**: Many-to-many relationship with assign/unassign functionality
- **Audit Logging**: Complete operation logging for audit trail (login/logout, CRUD operations, assignments)

## Tech Stack

### Backend
- Node.js with Express
- SQLite database
- JWT authentication
- bcryptjs for password hashing

### Frontend
- React
- React Router for navigation
- Axios for API calls
- Modern CSS styling

## Project Structure

```
HRMS_PROJECT/
├── backend/
│   ├── config/
│   │   └── database.js       # Database configuration and schema
│   ├── middleware/
│   │   ├── auth.js           # JWT authentication middleware
│   │   └── audit.js          # Audit logging middleware
│   ├── routes/
│   │   ├── auth.js           # Authentication routes
│   │   ├── employees.js      # Employee CRUD routes
│   │   ├── teams.js          # Team CRUD routes
│   │   └── audit.js          # Audit log routes
│   ├── data/
│   │   └── hrms.db           # SQLite database (created automatically)
│   ├── server.js             # Express server
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/       # React components
│   │   ├── context/          # Auth context
│   │   ├── services/         # API service
│   │   └── App.js
│   └── package.json
└── package.json              # Root package.json
```

## Installation

1. Install root dependencies:
```bash
npm install
```

2. Install backend dependencies:
```bash
cd backend
npm install
```

3. Install frontend dependencies:
```bash
cd frontend
npm install
```

## Running the Application

### Option 1: Run both servers together (from root)
```bash
npm run dev
```

### Option 2: Run separately

**Backend** (from root):
```bash
npm run server
```

**Frontend** (from root):
```bash
npm run client
```

Or from respective directories:
```bash
# Backend
cd backend
npm run dev

# Frontend (in another terminal)
cd frontend
npm start
```

## Default Ports

- Backend API: http://localhost:5000
- Frontend: http://localhost:3000

## Database

The application uses SQLite database which is automatically created at `backend/data/hrms.db` on first run. The database schema includes:

- `organizations` - Organization accounts
- `users` - User accounts linked to organizations
- `employees` - Employee records
- `teams` - Team records
- `employee_teams` - Many-to-many relationship table
- `audit_logs` - Operation audit trail

## API Endpoints

### Authentication
- `POST /api/auth/register` - Create organization and admin user
- `POST /api/auth/login` - User login
- `GET /api/auth/me` - Get current user
- `POST /api/auth/logout` - Logout

### Employees
- `GET /api/employees` - Get all employees
- `GET /api/employees/:id` - Get single employee
- `POST /api/employees` - Create employee
- `PUT /api/employees/:id` - Update employee
- `DELETE /api/employees/:id` - Delete employee

### Teams
- `GET /api/teams` - Get all teams
- `GET /api/teams/:id` - Get single team
- `POST /api/teams` - Create team
- `PUT /api/teams/:id` - Update team
- `DELETE /api/teams/:id` - Delete team
- `POST /api/teams/:teamId/assign/:employeeId` - Assign employee to team
- `DELETE /api/teams/:teamId/unassign/:employeeId` - Unassign employee from team

### Audit Logs
- `GET /api/audit` - Get audit logs (with pagination and filters)

## Usage

1. **Register**: Create a new organization account at `/register`
2. **Login**: Sign in with your credentials at `/login`
3. **Manage Employees**: Add, edit, and delete employees
4. **Manage Teams**: Create teams and assign employees
5. **View Audit Logs**: Monitor all system operations

## Notes

- All API routes (except auth) require JWT authentication
- Each organization's data is isolated
- All operations are logged in the audit trail
- The database file is created automatically on first run





