import express from 'express';
import { body } from 'express-validator';
import {
  getUsers,
  getUserProfile,
  updateProfile,
  getAlumniDirectory,
  searchUsers,
  toggleUserStatus,
  deleteUser,
  getUserStats
} from '../controllers/userController.js';
import { protect } from '../middleware/auth.js';
import { requireAdmin, requireSuperAdmin } from '../middleware/roles.js';

const router = express.Router();

// @route   GET /api/users
// @desc    Get all users (admin only)
// @access  Private/Admin
router.get('/', protect, requireAdmin, getUsers);

// @route   GET /api/users/stats
// @desc    Get user statistics (admin only)
// @access  Private/Admin
router.get('/stats', protect, requireAdmin, getUserStats);

// @route   GET /api/users/alumni
// @desc    Get alumni directory
// @access  Private
router.get('/alumni', protect, getAlumniDirectory);

// @route   GET /api/users/search
// @desc    Search users
// @access  Private
router.get('/search', protect, searchUsers);

// @route   PUT /api/users/profile
// @desc    Update user profile
// @access  Private
router.put('/profile', protect, [
  body('firstName')
    .optional()
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('First name must be between 2 and 50 characters'),
  body('lastName')
    .optional()
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Last name must be between 2 and 50 characters'),
  body('bio')
    .optional()
    .isLength({ max: 500 })
    .withMessage('Bio cannot exceed 500 characters'),
  body('phone')
    .optional()
    .isMobilePhone()
    .withMessage('Please provide a valid phone number'),
  body('dateOfBirth')
    .optional()
    .isDate()
    .withMessage('Please provide a valid date of birth'),
  body('currentYear')
    .optional()
    .isInt({ min: 1, max: 6 })
    .withMessage('Current year must be between 1 and 6'),
  body('graduationYear')
    .optional()
    .isInt({ min: 1950, max: new Date().getFullYear() + 10 })
    .withMessage('Please provide a valid graduation year'),
  body('skills')
    .optional()
    .isArray()
    .withMessage('Skills must be an array'),
  body('workExperience')
    .optional()
    .isArray()
    .withMessage('Work experience must be an array'),
  body('location.city')
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('City must be between 2 and 100 characters'),
  body('companyName')
    .optional()
    .trim()
    .isLength({ min: 2, max: 200 })
    .withMessage('Company name must be between 2 and 200 characters'),
  body('linkedinUrl')
    .optional()
    .isURL()
    .withMessage('Please provide a valid LinkedIn URL'),
  body('githubUrl')
    .optional()
    .isURL()
    .withMessage('Please provide a valid GitHub URL')
], updateProfile);

// @route   GET /api/users/:id
// @desc    Get user profile by ID
// @access  Private
router.get('/:id', protect, getUserProfile);

// @route   PATCH /api/users/:id/toggle-status
// @desc    Toggle user active status (admin only)
// @access  Private/Admin
router.patch('/:id/toggle-status', protect, requireAdmin, toggleUserStatus);

// @route   DELETE /api/users/:id
// @desc    Delete user (super admin only)
// @access  Private/SuperAdmin
router.delete('/:id', protect, requireSuperAdmin, deleteUser);

export default router;