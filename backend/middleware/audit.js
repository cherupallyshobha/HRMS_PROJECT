const db = require('../config/database');

const auditLog = (action, entityType) => {
  return async (req, res, next) => {
    // Store original json method
    const originalJson = res.json;

    // Override json method to log after response
    res.json = function(data) {
      // Log the action
      if (req.user && res.statusCode < 400) {
        const logData = {
          organization_id: req.user.organizationId,
          user_id: req.user.userId,
          action: action,
          entity_type: entityType,
          entity_id: req.body?.id || req.params?.id || null,
          details: JSON.stringify({
            method: req.method,
            path: req.path,
            body: req.method !== 'GET' ? req.body : undefined
          }),
          ip_address: req.ip || req.connection.remoteAddress
        };

        db.run(
          `INSERT INTO audit_logs (organization_id, user_id, action, entity_type, entity_id, details, ip_address)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            logData.organization_id,
            logData.user_id,
            logData.action,
            logData.entity_type,
            logData.entity_id,
            logData.details,
            logData.ip_address
          ]
        ).catch(err => {
          console.error('Error logging audit:', err);
        });
      }

      // Call original json method
      return originalJson.call(this, data);
    };

    next();
  };
};

module.exports = { auditLog };





