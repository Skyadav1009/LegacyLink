import express from 'express';
import { body } from 'express-validator';
import {
  // Mentorship requests
  createMentorshipRequest,
  getMentorshipRequests,
  getMentorshipRequest,
  respondToMentorshipRequest,
  addConversation,
  completeMilestone,
  
  // Job requests
  createJob,
  getJobs,
  getJob,
  applyForJob,
  getJobApplications,
  updateApplicationStatus
} from '../controllers/requestController.js';
import { protect } from '../middleware/auth.js';
import { requireStudent, requireAlumni, requireEmployer } from '../middleware/roles.js';

const router = express.Router();

// ================== MENTORSHIP REQUESTS ==================

// @route   POST /api/requests/mentorship
// @desc    Create mentorship request (students only)
// @access  Private/Student
router.post('/mentorship', protect, requireStudent, [
  body('alumni')
    .isMongoId()
    .withMessage('Invalid alumni ID'),
  body('title')
    .trim()
    .isLength({ min: 5, max: 200 })
    .withMessage('Title must be between 5 and 200 characters'),
  body('message')
    .trim()
    .isLength({ min: 10, max: 1000 })
    .withMessage('Message must be between 10 and 1000 characters'),
  body('mentorshipType')
    .isIn(['career_guidance', 'technical_skills', 'interview_prep', 'project_guidance', 'industry_insights', 'general', 'other'])
    .withMessage('Invalid mentorship type'),
  body('duration')
    .isIn(['one_time', '1_month', '3_months', '6_months', 'ongoing'])
    .withMessage('Invalid duration'),
  body('preferredMode')
    .optional()
    .isIn(['online', 'offline', 'both'])
    .withMessage('Invalid preferred mode'),
  body('timeCommitment')
    .optional()
    .isIn(['1-2_hours_week', '3-5_hours_week', '5+_hours_week', 'flexible'])
    .withMessage('Invalid time commitment'),
  body('urgency')
    .optional()
    .isIn(['low', 'medium', 'high'])
    .withMessage('Invalid urgency level'),
  body('specificAreas')
    .optional()
    .isArray()
    .withMessage('Specific areas must be an array'),
  body('interests')
    .optional()
    .isArray()
    .withMessage('Interests must be an array'),
  body('skills')
    .optional()
    .isArray()
    .withMessage('Skills must be an array')
], createMentorshipRequest);

// @route   GET /api/requests/mentorship
// @desc    Get mentorship requests
// @access  Private
router.get('/mentorship', protect, getMentorshipRequests);

// @route   GET /api/requests/mentorship/:id
// @desc    Get single mentorship request
// @access  Private
router.get('/mentorship/:id', protect, getMentorshipRequest);

// @route   POST /api/requests/mentorship/:id/respond
// @desc    Respond to mentorship request (alumni only)
// @access  Private/Alumni
router.post('/mentorship/:id/respond', protect, requireAlumni, [
  body('action')
    .isIn(['accept', 'reject'])
    .withMessage('Action must be either accept or reject'),
  body('message')
    .trim()
    .isLength({ min: 5, max: 1000 })
    .withMessage('Response message must be between 5 and 1000 characters'),
  body('mentorshipDetails.startDate')
    .optional()
    .isISO8601()
    .withMessage('Invalid start date'),
  body('mentorshipDetails.endDate')
    .optional()
    .isISO8601()
    .withMessage('Invalid end date'),
  body('mentorshipDetails.communicationMethod')
    .optional()
    .isIn(['email', 'phone', 'video_call', 'in_person', 'chat'])
    .withMessage('Invalid communication method'),
  body('mentorshipDetails.goals')
    .optional()
    .isArray()
    .withMessage('Goals must be an array')
], respondToMentorshipRequest);

// @route   POST /api/requests/mentorship/:id/conversation
// @desc    Add conversation to mentorship request
// @access  Private
router.post('/mentorship/:id/conversation', protect, [
  body('message')
    .trim()
    .isLength({ min: 1, max: 1000 })
    .withMessage('Message must be between 1 and 1000 characters')
], addConversation);

// @route   POST /api/requests/mentorship/:id/milestones/:milestoneId/complete
// @desc    Complete milestone
// @access  Private
router.post('/mentorship/:id/milestones/:milestoneId/complete', protect, completeMilestone);

// ================== JOB POSTINGS ==================

// @route   POST /api/requests/jobs
// @desc    Create job posting (employers only)
// @access  Private/Employer
router.post('/jobs', protect, requireEmployer, [
  body('title')
    .trim()
    .isLength({ min: 5, max: 200 })
    .withMessage('Job title must be between 5 and 200 characters'),
  body('description')
    .trim()
    .isLength({ min: 50, max: 3000 })
    .withMessage('Job description must be between 50 and 3000 characters'),
  body('jobType')
    .isIn(['full_time', 'part_time', 'contract', 'internship', 'freelance'])
    .withMessage('Invalid job type'),
  body('workMode')
    .isIn(['onsite', 'remote', 'hybrid'])
    .withMessage('Invalid work mode'),
  body('experienceLevel')
    .isIn(['entry', 'junior', 'mid', 'senior', 'lead', 'executive'])
    .withMessage('Invalid experience level'),
  body('requiredSkills')
    .isArray({ min: 1 })
    .withMessage('At least one required skill must be provided'),
  body('minimumExperience')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Minimum experience must be 0 or greater'),
  body('maximumExperience')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Maximum experience must be 0 or greater'),
  body('location.city')
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('City must be between 2 and 100 characters'),
  body('salary.min')
    .optional()
    .isNumeric({ min: 0 })
    .withMessage('Minimum salary must be 0 or greater'),
  body('salary.max')
    .optional()
    .isNumeric({ min: 0 })
    .withMessage('Maximum salary must be 0 or greater'),
  body('applicationDeadline')
    .optional()
    .isISO8601()
    .withMessage('Invalid application deadline'),
  body('applicationMethod')
    .optional()
    .isIn(['internal', 'external_link', 'email'])
    .withMessage('Invalid application method'),
  body('applicationLink')
    .optional()
    .isURL()
    .withMessage('Invalid application link'),
  body('applicationEmail')
    .optional()
    .isEmail()
    .withMessage('Invalid application email'),
  body('targetAudience')
    .optional()
    .isArray()
    .withMessage('Target audience must be an array'),
  body('category')
    .optional()
    .isIn(['engineering', 'marketing', 'sales', 'design', 'product', 'data', 'operations', 'finance', 'hr', 'other'])
    .withMessage('Invalid job category')
], createJob);

// @route   GET /api/requests/jobs
// @desc    Get all jobs
// @access  Private
router.get('/jobs', protect, getJobs);

// @route   GET /api/requests/jobs/:id
// @desc    Get single job
// @access  Private
router.get('/jobs/:id', protect, getJob);

// @route   POST /api/requests/jobs/:id/apply
// @desc    Apply for job
// @access  Private
router.post('/jobs/:id/apply', protect, [
  body('coverLetter')
    .optional()
    .trim()
    .isLength({ max: 2000 })
    .withMessage('Cover letter cannot exceed 2000 characters'),
  body('resume.url')
    .optional()
    .isURL()
    .withMessage('Invalid resume URL'),
  body('additionalDocuments')
    .optional()
    .isArray()
    .withMessage('Additional documents must be an array')
], applyForJob);

// @route   GET /api/requests/jobs/:id/applications
// @desc    Get job applications (employers only)
// @access  Private/Employer
router.get('/jobs/:id/applications', protect, requireEmployer, getJobApplications);

// @route   PATCH /api/requests/jobs/:jobId/applications/:applicationId
// @desc    Update application status (employers only)
// @access  Private/Employer
router.patch('/jobs/:jobId/applications/:applicationId', protect, requireEmployer, [
  body('status')
    .isIn(['applied', 'reviewed', 'shortlisted', 'interviewed', 'offered', 'rejected', 'hired'])
    .withMessage('Invalid application status'),
  body('feedback')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Feedback cannot exceed 1000 characters'),
  body('notes')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Notes cannot exceed 500 characters')
], updateApplicationStatus);

export default router;