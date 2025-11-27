const express = require('express');
const db = require('../config/database');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Get audit logs for the organization
router.get('/', async (req, res) => {
  try {
    const { page = 1, limit = 50, action, entityType } = req.query;
    const offset = (page - 1) * limit;

    let query = `
      SELECT al.*, u.name as user_name, u.email as user_email
      FROM audit_logs al
      LEFT JOIN users u ON al.user_id = u.id
      WHERE al.organization_id = ?
    `;
    const params = [req.user.organizationId];

    if (action) {
      query += ' AND al.action = ?';
      params.push(action);
    }

    if (entityType) {
      query += ' AND al.entity_type = ?';
      params.push(entityType);
    }

    query += ' ORDER BY al.created_at DESC LIMIT ? OFFSET ?';
    params.push(parseInt(limit), offset);

    const logs = await db.query(query, params);

    // Get total count
    let countQuery = 'SELECT COUNT(*) as total FROM audit_logs WHERE organization_id = ?';
    const countParams = [req.user.organizationId];

    if (action) {
      countQuery += ' AND action = ?';
      countParams.push(action);
    }

    if (entityType) {
      countQuery += ' AND entity_type = ?';
      countParams.push(entityType);
    }

    const countResult = await db.get(countQuery, countParams);

    res.json({
      logs,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: countResult.total,
        totalPages: Math.ceil(countResult.total / limit)
      }
    });
  } catch (error) {
    console.error('Get audit logs error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;





