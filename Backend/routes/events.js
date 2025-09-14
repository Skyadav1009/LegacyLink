import express from 'express';
import { body } from 'express-validator';
import {
  getEvents,
  getEvent,
  createEvent,
  updateEvent,
  deleteEvent,
  registerForEvent,
  cancelRegistration,
  addFeedback,
  getEventStats
} from '../controllers/eventController.js';
import { protect } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/roles.js';

const router = express.Router();

// @route   GET /api/events
// @desc    Get all events
// @access  Private
router.get('/', protect, getEvents);

// @route   POST /api/events
// @desc    Create new event (admin only)
// @access  Private/Admin
router.post('/', protect, requireAdmin, [
  body('title')
    .trim()
    .isLength({ min: 5, max: 200 })
    .withMessage('Event title must be between 5 and 200 characters'),
  body('description')
    .trim()
    .isLength({ min: 10, max: 2000 })
    .withMessage('Event description must be between 10 and 2000 characters'),
  body('eventType')
    .isIn(['workshop', 'seminar', 'networking', 'reunion', 'job_fair', 'cultural', 'sports', 'conference', 'webinar', 'other'])
    .withMessage('Invalid event type'),
  body('category')
    .isIn(['academic', 'professional', 'social', 'cultural', 'sports', 'alumni', 'career'])
    .withMessage('Invalid event category'),
  body('startDate')
    .isISO8601()
    .withMessage('Invalid start date')
    .custom((value) => {
      if (new Date(value) <= new Date()) {
        throw new Error('Start date must be in the future');
      }
      return true;
    }),
  body('endDate')
    .isISO8601()
    .withMessage('Invalid end date')
    .custom((value, { req }) => {
      if (new Date(value) <= new Date(req.body.startDate)) {
        throw new Error('End date must be after start date');
      }
      return true;
    }),
  body('venue')
    .trim()
    .isLength({ min: 5, max: 300 })
    .withMessage('Venue must be between 5 and 300 characters'),
  body('visibility')
    .optional()
    .isIn(['public', 'alumni_only', 'students_only', 'faculty_only', 'private'])
    .withMessage('Invalid visibility setting'),
  body('maxAttendees')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Maximum attendees must be at least 1'),
  body('registrationFee')
    .optional()
    .isNumeric({ min: 0 })
    .withMessage('Registration fee must be 0 or greater'),
  body('registrationDeadline')
    .optional()
    .isISO8601()
    .withMessage('Invalid registration deadline')
    .custom((value, { req }) => {
      if (value && new Date(value) >= new Date(req.body.startDate)) {
        throw new Error('Registration deadline must be before event start date');
      }
      return true;
    }),
  body('contactEmail')
    .optional()
    .isEmail()
    .withMessage('Invalid contact email'),
  body('contactPhone')
    .optional()
    .isMobilePhone()
    .withMessage('Invalid contact phone number'),
  body('targetAudience')
    .optional()
    .isArray()
    .withMessage('Target audience must be an array'),
  body('targetAudience.*')
    .optional()
    .isIn(['students', 'alumni', 'faculty', 'employers', 'all'])
    .withMessage('Invalid target audience value')
], createEvent);

// @route   GET /api/events/:id
// @desc    Get single event
// @access  Private
router.get('/:id', protect, getEvent);

// @route   PUT /api/events/:id
// @desc    Update event
// @access  Private (Admin/Organizer)
router.put('/:id', protect, [
  body('title')
    .optional()
    .trim()
    .isLength({ min: 5, max: 200 })
    .withMessage('Event title must be between 5 and 200 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ min: 10, max: 2000 })
    .withMessage('Event description must be between 10 and 2000 characters'),
  body('startDate')
    .optional()
    .isISO8601()
    .withMessage('Invalid start date'),
  body('endDate')
    .optional()
    .isISO8601()
    .withMessage('Invalid end date'),
  body('venue')
    .optional()
    .trim()
    .isLength({ min: 5, max: 300 })
    .withMessage('Venue must be between 5 and 300 characters'),
  body('maxAttendees')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Maximum attendees must be at least 1'),
  body('registrationFee')
    .optional()
    .isNumeric({ min: 0 })
    .withMessage('Registration fee must be 0 or greater'),
  body('contactEmail')
    .optional()
    .isEmail()
    .withMessage('Invalid contact email')
], updateEvent);

// @route   DELETE /api/events/:id
// @desc    Delete event (cancel)
// @access  Private (Admin/Organizer)
router.delete('/:id', protect, deleteEvent);

// @route   POST /api/events/:id/register
// @desc    Register for event
// @access  Private
router.post('/:id/register', protect, registerForEvent);

// @route   DELETE /api/events/:id/register
// @desc    Cancel event registration
// @access  Private
router.delete('/:id/register', protect, cancelRegistration);

// @route   POST /api/events/:id/feedback
// @desc    Add event feedback
// @access  Private
router.post('/:id/feedback', protect, [
  body('rating')
    .isInt({ min: 1, max: 5 })
    .withMessage('Rating must be between 1 and 5'),
  body('comment')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Comment cannot exceed 1000 characters')
], addFeedback);

// @route   GET /api/events/:id/stats
// @desc    Get event statistics
// @access  Private (Admin/Organizer)
router.get('/:id/stats', protect, getEventStats);

export default router;