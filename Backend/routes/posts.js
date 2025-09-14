import express from 'express';
import { body } from 'express-validator';
import {
  getFeed,
  createPost,
  getPost,
  updatePost,
  deletePost,
  toggleLike,
  addComment,
  getUserPosts,
  reportPost
} from '../controllers/postController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// @route   GET /api/posts/feed
// @desc    Get feed posts
// @access  Private
router.get('/feed', protect, getFeed);

// @route   GET /api/posts/user/:userId
// @desc    Get user's posts
// @access  Private
router.get('/user/:userId', protect, getUserPosts);

// @route   POST /api/posts
// @desc    Create new post
// @access  Private
router.post('/', protect, [
  body('content')
    .trim()
    .isLength({ min: 1, max: 2000 })
    .withMessage('Content must be between 1 and 2000 characters'),
  body('type')
    .optional()
    .isIn(['general', 'achievement', 'job_update', 'milestone', 'announcement'])
    .withMessage('Invalid post type'),
  body('visibility')
    .optional()
    .isIn(['public', 'alumni_only', 'connections_only'])
    .withMessage('Invalid visibility setting'),
  body('tags')
    .optional()
    .isArray()
    .withMessage('Tags must be an array'),
  body('images')
    .optional()
    .isArray()
    .withMessage('Images must be an array')
], createPost);

// @route   GET /api/posts/:id
// @desc    Get single post
// @access  Private
router.get('/:id', protect, getPost);

// @route   PUT /api/posts/:id
// @desc    Update post
// @access  Private
router.put('/:id', protect, [
  body('content')
    .optional()
    .trim()
    .isLength({ min: 1, max: 2000 })
    .withMessage('Content must be between 1 and 2000 characters'),
  body('type')
    .optional()
    .isIn(['general', 'achievement', 'job_update', 'milestone', 'announcement'])
    .withMessage('Invalid post type'),
  body('visibility')
    .optional()
    .isIn(['public', 'alumni_only', 'connections_only'])
    .withMessage('Invalid visibility setting'),
  body('tags')
    .optional()
    .isArray()
    .withMessage('Tags must be an array')
], updatePost);

// @route   DELETE /api/posts/:id
// @desc    Delete post
// @access  Private
router.delete('/:id', protect, deletePost);

// @route   POST /api/posts/:id/like
// @desc    Toggle like on post
// @access  Private
router.post('/:id/like', protect, toggleLike);

// @route   POST /api/posts/:id/comments
// @desc    Add comment to post
// @access  Private
router.post('/:id/comments', protect, [
  body('content')
    .trim()
    .isLength({ min: 1, max: 500 })
    .withMessage('Comment must be between 1 and 500 characters'),
  body('parentComment')
    .optional()
    .isMongoId()
    .withMessage('Invalid parent comment ID')
], addComment);

// @route   POST /api/posts/:id/report
// @desc    Report post
// @access  Private
router.post('/:id/report', protect, [
  body('reason')
    .trim()
    .isLength({ min: 5, max: 500 })
    .withMessage('Report reason must be between 5 and 500 characters')
], reportPost);

export default router;