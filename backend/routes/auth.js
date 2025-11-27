const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const db = require('../config/database');
const { authenticate } = require('../middleware/auth');
const { auditLog } = require('../middleware/audit');

const router = express.Router();

// Register (Create organization and admin user)
router.post('/register', [
  body('organizationName').trim().notEmpty().withMessage('Organization name is required'),
  body('email').isEmail().withMessage('Valid email is required'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('name').trim().notEmpty().withMessage('Name is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { organizationName, email, password, name } = req.body;

    // Check if organization already exists
    const existingOrg = await db.get('SELECT id FROM organizations WHERE name = ?', [organizationName]);
    if (existingOrg) {
      return res.status(400).json({ error: 'Organization name already exists' });
    }

    // Check if email already exists
    const existingUser = await db.get('SELECT id FROM users WHERE email = ?', [email]);
    if (existingUser) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    // Create organization
    const orgResult = await db.run(
      'INSERT INTO organizations (name) VALUES (?)',
      [organizationName]
    );

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create admin user
    await db.run(
      'INSERT INTO users (organization_id, email, password, name) VALUES (?, ?, ?, ?)',
      [orgResult.lastID, email, hashedPassword, name]
    );

    // Log registration
    await db.run(
      `INSERT INTO audit_logs (organization_id, action, entity_type, details, ip_address)
       VALUES (?, ?, ?, ?, ?)`,
      [
        orgResult.lastID,
        'REGISTER',
        'ORGANIZATION',
        JSON.stringify({ organizationName, email }),
        req.ip || req.connection.remoteAddress
      ]
    );

    res.status(201).json({ message: 'Organization and user created successfully' });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Server error during registration' });
  }
});

// Login
router.post('/login', [
  body('email').isEmail().withMessage('Valid email is required'),
  body('password').notEmpty().withMessage('Password is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { email, password } = req.body;

    // Find user
    const user = await db.get(
      'SELECT u.*, o.name as organization_name FROM users u JOIN organizations o ON u.organization_id = o.id WHERE u.email = ?',
      [email]
    );

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Check password
    const isValidPassword = await bcrypt.compare(password, user.password);
    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Generate JWT token
    const token = jwt.sign(
      {
        userId: user.id,
        organizationId: user.organization_id,
        email: user.email,
        name: user.name
      },
      process.env.JWT_SECRET || 'your-secret-key-change-in-production',
      { expiresIn: '24h' }
    );

    // Log login
    await db.run(
      `INSERT INTO audit_logs (organization_id, user_id, action, entity_type, details, ip_address)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        user.organization_id,
        user.id,
        'LOGIN',
        'USER',
        JSON.stringify({ email }),
        req.ip || req.connection.remoteAddress
      ]
    );

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        organizationId: user.organization_id,
        organizationName: user.organization_name
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Server error during login' });
  }
});

// Get current user
router.get('/me', authenticate, async (req, res) => {
  try {
    const user = await db.get(
      `SELECT u.id, u.email, u.name, u.organization_id, o.name as organization_name
       FROM users u
       JOIN organizations o ON u.organization_id = o.id
       WHERE u.id = ?`,
      [req.user.userId]
    );

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({
      id: user.id,
      email: user.email,
      name: user.name,
      organizationId: user.organization_id,
      organizationName: user.organization_name
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Logout (client-side token removal, but we log it)
router.post('/logout', authenticate, auditLog('LOGOUT', 'USER'), async (req, res) => {
  res.json({ message: 'Logged out successfully' });
});

module.exports = router;





