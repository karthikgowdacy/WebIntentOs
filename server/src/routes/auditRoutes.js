import express from 'express';
import { AuditLog } from '../models/AuditLog.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/errors.js';
import { isAdmin } from '../services/rbacService.js';
import { escapeRegex } from '../utils/regex.js';
import { workspaceRecordFilter } from '../services/workspaceIsolation.js';

const router = express.Router();
router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { search, status, from, to, page = 1, limit = 30 } = req.query;
    const filter = { ...workspaceRecordFilter(req.user) };

    if (!isAdmin(req.user)) {
      filter.userId = req.user._id;
    }
    if (status) {
      filter.status = status;
    }
    if (from || to) {
      const dateFilter = {};
      if (from) {
        const start = new Date(from);
        if (!Number.isNaN(start.getTime())) dateFilter.$gte = start;
      }
      if (to) {
        const end = new Date(to);
        if (!Number.isNaN(end.getTime())) {
          end.setHours(23, 59, 59, 999);
          dateFilter.$lte = end;
        }
      }
      if (Object.keys(dateFilter).length > 0) {
        filter.timestamp = dateFilter;
      }
    }
    if (search) {
      const safeSearch = escapeRegex(search);
      filter.$or = [
        { originalCommand: { $regex: safeSearch, $options: 'i' } },
        { detectedIntent: { $regex: safeSearch, $options: 'i' } },
        { action: { $regex: safeSearch, $options: 'i' } },
        { resultSummary: { $regex: safeSearch, $options: 'i' } },
      ];
    }

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 30));
    const skip = (pageNum - 1) * limitNum;

    const [logs, total] = await Promise.all([
      AuditLog.find(filter)
        .populate('userId', 'name email role')
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(limitNum),
      AuditLog.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: logs,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum),
      },
    });
  })
);

export default router;
