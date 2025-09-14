import express from 'express';
import { body } from 'express-validator';
import {
    getJobs,
    getJob,
    createJob,
    updateJob,
    deleteJob,
    applyForJob,
    getJobApplications,
    updateApplicationStatus
} from '../controllers/jobController.js';
import {
    protect,
    optionalAuth,
    requireVerification
} from '../middleware/auth.js'; // Removed 'authorize' from this import

const router = express.Router();

// Helper middleware for role-based authorization, defined locally.
const authorize = (...roles) => {
  return (req, res, next) => {
    // This middleware must run after 'protect', which attaches req.user
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `User.role '${req.user ? req.user.role : 'guest'}' is not authorized to access this route`
      });
    }
    next();
  };
};

// --- Public Routes ---
router.get('/', optionalAuth, getJobs);
router.get('/:id', optionalAuth, getJob);

// --- Employer & Admin Routes (Protected, Verified, and Authorized) ---
router.post(
    '/',
    protect,
    requireVerification,
    authorize('employer', 'institute_admin', 'super_admin'),
    [
        body('title').notEmpty().withMessage('Title is required'),
        body('description').notEmpty().withMessage('Description is required'),
        body('jobType').isIn(['full_time', 'part_time', 'contract', 'internship', 'freelance']),
        body('workMode').isIn(['onsite', 'remote', 'hybrid']),
        body('experienceLevel').isIn(['entry', 'junior', 'mid', 'senior', 'lead', 'executive']),
    ],
    createJob
);

router.put(
    '/:id',
    protect,
    requireVerification,
    authorize('employer', 'institute_admin', 'super_admin'),
    updateJob
);

router.delete(
    '/:id',
    protect,
    requireVerification,
    authorize('employer', 'institute_admin', 'super_admin'),
    deleteJob
);

router.get(
    '/:jobId/applications',
    protect,
    requireVerification,
    authorize('employer', 'institute_admin', 'super_admin'),
    getJobApplications
);

router.patch(
    '/:jobId/applications/:applicationId',
    protect,
    requireVerification,
    authorize('employer', 'institute_admin', 'super_admin'),
    [
        body('status').isIn(['applied', 'reviewed', 'shortlisted', 'interviewed', 'offered', 'rejected', 'hired']).withMessage('Invalid status'),
    ],
    updateApplicationStatus
);

// --- Student & Alumni Routes (Protected, Verified, and Authorized) ---
router.post(
    '/:id/apply',
    protect,
    requireVerification,
    authorize('student', 'alumni'),
    applyForJob
);

export default router;