const express = require('express');
const { body, validationResult } = require('express-validator');
const db = require('../config/database');
const { authenticate } = require('../middleware/auth');
const { auditLog } = require('../middleware/audit');

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Get all employees for the organization
router.get('/', async (req, res) => {
  try {
    const employees = await db.query(
      `SELECT e.*, 
       GROUP_CONCAT(t.id || ':' || t.name) as teams
       FROM employees e
       LEFT JOIN employee_teams et ON e.id = et.employee_id
       LEFT JOIN teams t ON et.team_id = t.id
       WHERE e.organization_id = ?
       GROUP BY e.id
       ORDER BY e.created_at DESC`,
      [req.user.organizationId]
    );

    // Parse teams string into array
    const employeesWithTeams = employees.map(emp => ({
      ...emp,
      teams: emp.teams ? emp.teams.split(',').map(t => {
        const [id, name] = t.split(':');
        return { id: parseInt(id), name };
      }) : []
    }));

    res.json(employeesWithTeams);
  } catch (error) {
    console.error('Get employees error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get single employee
router.get('/:id', async (req, res) => {
  try {
    const employee = await db.get(
      `SELECT e.*, 
       GROUP_CONCAT(t.id || ':' || t.name) as teams
       FROM employees e
       LEFT JOIN employee_teams et ON e.id = et.employee_id
       LEFT JOIN teams t ON et.team_id = t.id
       WHERE e.id = ? AND e.organization_id = ?
       GROUP BY e.id`,
      [req.params.id, req.user.organizationId]
    );

    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    // Parse teams
    employee.teams = employee.teams ? employee.teams.split(',').map(t => {
      const [id, name] = t.split(':');
      return { id: parseInt(id), name };
    }) : [];

    res.json(employee);
  } catch (error) {
    console.error('Get employee error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Create employee
router.post('/', [
  body('firstName').trim().notEmpty().withMessage('First name is required'),
  body('lastName').trim().notEmpty().withMessage('Last name is required'),
  body('email').isEmail().withMessage('Valid email is required')
], auditLog('CREATE', 'EMPLOYEE'), async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { firstName, lastName, email, phone, position, department, hireDate } = req.body;

    // Check if email already exists in organization
    const existing = await db.get(
      'SELECT id FROM employees WHERE email = ? AND organization_id = ?',
      [email, req.user.organizationId]
    );

    if (existing) {
      return res.status(400).json({ error: 'Email already exists in your organization' });
    }

    const result = await db.run(
      `INSERT INTO employees (organization_id, first_name, last_name, email, phone, position, department, hire_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.organizationId, firstName, lastName, email, phone || null, position || null, department || null, hireDate || null]
    );

    const newEmployee = await db.get('SELECT * FROM employees WHERE id = ?', [result.lastID]);
    res.status(201).json(newEmployee);
  } catch (error) {
    console.error('Create employee error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Update employee
router.put('/:id', [
  body('firstName').trim().notEmpty().withMessage('First name is required'),
  body('lastName').trim().notEmpty().withMessage('Last name is required'),
  body('email').isEmail().withMessage('Valid email is required')
], auditLog('UPDATE', 'EMPLOYEE'), async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { firstName, lastName, email, phone, position, department, hireDate } = req.body;

    // Check if employee exists and belongs to organization
    const existing = await db.get(
      'SELECT id FROM employees WHERE id = ? AND organization_id = ?',
      [req.params.id, req.user.organizationId]
    );

    if (!existing) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    // Check if email is taken by another employee
    const emailCheck = await db.get(
      'SELECT id FROM employees WHERE email = ? AND organization_id = ? AND id != ?',
      [email, req.user.organizationId, req.params.id]
    );

    if (emailCheck) {
      return res.status(400).json({ error: 'Email already exists in your organization' });
    }

    await db.run(
      `UPDATE employees 
       SET first_name = ?, last_name = ?, email = ?, phone = ?, position = ?, department = ?, hire_date = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND organization_id = ?`,
      [firstName, lastName, email, phone || null, position || null, department || null, hireDate || null, req.params.id, req.user.organizationId]
    );

    const updatedEmployee = await db.get('SELECT * FROM employees WHERE id = ?', [req.params.id]);
    res.json(updatedEmployee);
  } catch (error) {
    console.error('Update employee error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Delete employee
router.delete('/:id', auditLog('DELETE', 'EMPLOYEE'), async (req, res) => {
  try {
    const employee = await db.get(
      'SELECT id FROM employees WHERE id = ? AND organization_id = ?',
      [req.params.id, req.user.organizationId]
    );

    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    await db.run('DELETE FROM employees WHERE id = ?', [req.params.id]);
    res.json({ message: 'Employee deleted successfully' });
  } catch (error) {
    console.error('Delete employee error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;





