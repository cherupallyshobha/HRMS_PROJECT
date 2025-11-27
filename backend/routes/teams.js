const express = require('express');
const { body, validationResult } = require('express-validator');
const db = require('../config/database');
const { authenticate } = require('../middleware/auth');
const { auditLog } = require('../middleware/audit');

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Get all teams for the organization
router.get('/', async (req, res) => {
  try {
    const teams = await db.query(
      `SELECT t.*, 
       COUNT(DISTINCT et.employee_id) as employee_count,
       GROUP_CONCAT(DISTINCT e.id || ':' || e.first_name || ' ' || e.last_name) as employees
       FROM teams t
       LEFT JOIN employee_teams et ON t.id = et.team_id
       LEFT JOIN employees e ON et.employee_id = e.id
       WHERE t.organization_id = ?
       GROUP BY t.id
       ORDER BY t.created_at DESC`,
      [req.user.organizationId]
    );

    // Parse employees string into array
    const teamsWithEmployees = teams.map(team => ({
      ...team,
      employees: team.employees ? team.employees.split(',').map(emp => {
        const [id, ...nameParts] = emp.split(':');
        return { id: parseInt(id), name: nameParts.join(':') };
      }) : [],
      employee_count: team.employee_count || 0
    }));

    res.json(teamsWithEmployees);
  } catch (error) {
    console.error('Get teams error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get single team
router.get('/:id', async (req, res) => {
  try {
    const team = await db.get(
      `SELECT t.*, 
       GROUP_CONCAT(DISTINCT e.id || ':' || e.first_name || ' ' || e.last_name) as employees
       FROM teams t
       LEFT JOIN employee_teams et ON t.id = et.team_id
       LEFT JOIN employees e ON et.employee_id = e.id
       WHERE t.id = ? AND t.organization_id = ?
       GROUP BY t.id`,
      [req.params.id, req.user.organizationId]
    );

    if (!team) {
      return res.status(404).json({ error: 'Team not found' });
    }

    // Parse employees
    team.employees = team.employees ? team.employees.split(',').map(emp => {
      const [id, ...nameParts] = emp.split(':');
      return { id: parseInt(id), name: nameParts.join(':') };
    }) : [];

    res.json(team);
  } catch (error) {
    console.error('Get team error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Create team
router.post('/', [
  body('name').trim().notEmpty().withMessage('Team name is required')
], auditLog('CREATE', 'TEAM'), async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, description } = req.body;

    // Check if team name already exists in organization
    const existing = await db.get(
      'SELECT id FROM teams WHERE name = ? AND organization_id = ?',
      [name, req.user.organizationId]
    );

    if (existing) {
      return res.status(400).json({ error: 'Team name already exists in your organization' });
    }

    const result = await db.run(
      'INSERT INTO teams (organization_id, name, description) VALUES (?, ?, ?)',
      [req.user.organizationId, name, description || null]
    );

    const newTeam = await db.get('SELECT * FROM teams WHERE id = ?', [result.lastID]);
    res.status(201).json(newTeam);
  } catch (error) {
    console.error('Create team error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Update team
router.put('/:id', [
  body('name').trim().notEmpty().withMessage('Team name is required')
], auditLog('UPDATE', 'TEAM'), async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, description } = req.body;

    // Check if team exists and belongs to organization
    const existing = await db.get(
      'SELECT id FROM teams WHERE id = ? AND organization_id = ?',
      [req.params.id, req.user.organizationId]
    );

    if (!existing) {
      return res.status(404).json({ error: 'Team not found' });
    }

    // Check if team name is taken by another team
    const nameCheck = await db.get(
      'SELECT id FROM teams WHERE name = ? AND organization_id = ? AND id != ?',
      [name, req.user.organizationId, req.params.id]
    );

    if (nameCheck) {
      return res.status(400).json({ error: 'Team name already exists in your organization' });
    }

    await db.run(
      'UPDATE teams SET name = ?, description = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND organization_id = ?',
      [name, description || null, req.params.id, req.user.organizationId]
    );

    const updatedTeam = await db.get('SELECT * FROM teams WHERE id = ?', [req.params.id]);
    res.json(updatedTeam);
  } catch (error) {
    console.error('Update team error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Delete team
router.delete('/:id', auditLog('DELETE', 'TEAM'), async (req, res) => {
  try {
    const team = await db.get(
      'SELECT id FROM teams WHERE id = ? AND organization_id = ?',
      [req.params.id, req.user.organizationId]
    );

    if (!team) {
      return res.status(404).json({ error: 'Team not found' });
    }

    await db.run('DELETE FROM teams WHERE id = ?', [req.params.id]);
    res.json({ message: 'Team deleted successfully' });
  } catch (error) {
    console.error('Delete team error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Assign employee to team
router.post('/:teamId/assign/:employeeId', auditLog('ASSIGN', 'EMPLOYEE_TEAM'), async (req, res) => {
  try {
    const { teamId, employeeId } = req.params;

    // Verify team belongs to organization
    const team = await db.get(
      'SELECT id FROM teams WHERE id = ? AND organization_id = ?',
      [teamId, req.user.organizationId]
    );

    if (!team) {
      return res.status(404).json({ error: 'Team not found' });
    }

    // Verify employee belongs to organization
    const employee = await db.get(
      'SELECT id FROM employees WHERE id = ? AND organization_id = ?',
      [employeeId, req.user.organizationId]
    );

    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    // Check if assignment already exists
    const existing = await db.get(
      'SELECT id FROM employee_teams WHERE employee_id = ? AND team_id = ?',
      [employeeId, teamId]
    );

    if (existing) {
      return res.status(400).json({ error: 'Employee is already assigned to this team' });
    }

    await db.run(
      'INSERT INTO employee_teams (employee_id, team_id) VALUES (?, ?)',
      [employeeId, teamId]
    );

    res.json({ message: 'Employee assigned to team successfully' });
  } catch (error) {
    console.error('Assign employee error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Unassign employee from team
router.delete('/:teamId/unassign/:employeeId', auditLog('UNASSIGN', 'EMPLOYEE_TEAM'), async (req, res) => {
  try {
    const { teamId, employeeId } = req.params;

    // Verify team belongs to organization
    const team = await db.get(
      'SELECT id FROM teams WHERE id = ? AND organization_id = ?',
      [teamId, req.user.organizationId]
    );

    if (!team) {
      return res.status(404).json({ error: 'Team not found' });
    }

    // Verify employee belongs to organization
    const employee = await db.get(
      'SELECT id FROM employees WHERE id = ? AND organization_id = ?',
      [employeeId, req.user.organizationId]
    );

    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const result = await db.run(
      'DELETE FROM employee_teams WHERE employee_id = ? AND team_id = ?',
      [employeeId, teamId]
    );

    if (result.changes === 0) {
      return res.status(404).json({ error: 'Assignment not found' });
    }

    res.json({ message: 'Employee unassigned from team successfully' });
  } catch (error) {
    console.error('Unassign employee error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;





