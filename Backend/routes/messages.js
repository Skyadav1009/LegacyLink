import express from 'express';
import { body } from 'express-validator';
import {
  getConversations,
  getMessages,
  sendMessage,
  deleteMessage,
  markAsRead,
  getUnreadCount,
  searchMessages,
  toggleBlockUser,
  getBlockedUsers,
  addReaction
} from '../controllers/messageController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// @route   GET /api/messages/conversations
// @desc    Get conversations list
// @access  Private
router.get('/conversations', protect, getConversations);

// @route   GET /api/messages/unread-count
// @desc    Get unread messages count
// @access  Private
router.get('/unread-count', protect, getUnreadCount);

// @route   GET /api/messages/search
// @desc    Search messages
// @access  Private
router.get('/search', protect, searchMessages);

// @route   GET /api/messages/blocked
// @desc    Get blocked users list
// @access  Private
router.get('/blocked', protect, getBlockedUsers);

// @route   GET /api/messages/conversation/:userId
// @desc    Get messages in a conversation
// @access  Private
router.get('/conversation/:userId', protect, getMessages);

// @route   POST /api/messages/send
// @desc    Send message
// @access  Private
router.post('/send', protect, [
  body('receiver')
    .isMongoId()
    .withMessage('Invalid receiver ID'),
  body('content')
    .trim()
    .isLength({ min: 1, max: 1000 })
    .withMessage('Message content must be between 1 and 1000 characters'),
  body('messageType')
    .optional()
    .isIn(['text', 'image', 'file', 'link'])
    .withMessage('Invalid message type'),
  body('replyTo')
    .optional()
    .isMongoId()
    .withMessage('Invalid reply message ID'),
  body('attachments')
    .optional()
    .isArray()
    .withMessage('Attachments must be an array')
], sendMessage);

// @route   POST /api/messages/block/:userId
// @desc    Block/Unblock user
// @access  Private
router.post('/block/:userId', protect, toggleBlockUser);

// @route   POST /api/messages/:id/react
// @desc    Add reaction to message
// @access  Private
router.post('/:id/react', protect, [
  body('reaction')
    .isIn(['👍', '❤️', '😂', '😮', '😢', '😡'])
    .withMessage('Invalid reaction')
], addReaction);

// @route   DELETE /api/messages/:id
// @desc    Delete message
// @access  Private
router.delete('/:id', protect, deleteMessage);

// @route   PATCH /api/messages/:id/read
// @desc    Mark message as read
// @access  Private
router.patch('/:id/read', protect, markAsRead);

export default router;