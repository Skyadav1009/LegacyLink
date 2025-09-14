import { validationResult } from 'express-validator';
import Message from '../models/Message.js';
import User from '../models/User.js';
import Profile from '../models/Profile.js';

// @desc    Get conversations list
// @route   GET /api/messages/conversations
// @access  Private
export const getConversations = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const userId = req.user.id;

    // Aggregate to get latest message for each conversation
    const conversations = await Message.aggregate([
      {
        $match: {
          $or: [{ sender: userId }, { receiver: userId }],
          isDeleted: false,
          'deletedBy.user': { $ne: userId }
        }
      },
      {
        $addFields: {
          conversationWith: {
            $cond: [
              { $eq: ['$sender', userId] },
              '$receiver',
              '$sender'
            ]
          }
        }
      },
      {
        $sort: { createdAt: -1 }
      },
      {
        $group: {
          _id: '$conversationWith',
          lastMessage: { $first: '$$ROOT' },
          unreadCount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$receiver', userId] },
                    { $eq: ['$isRead', false] }
                  ]
                },
                1,
                0
              ]
            }
          }
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'user'
        }
      },
      {
        $unwind: '$user'
      },
      {
        $lookup: {
          from: 'profiles',
          localField: 'user._id',
          foreignField: 'user',
          as: 'profile'
        }
      },
      {
        $unwind: '$profile'
      },
      {
        $match: {
          'user.isActive': true
        }
      },
      {
        $sort: { 'lastMessage.createdAt': -1 }
      },
      {
        $skip: (parseInt(page) - 1) * parseInt(limit)
      },
      {
        $limit: parseInt(limit)
      },
      {
        $project: {
          user: {
            _id: '$user._id',
            role: '$user.role'
          },
          profile: {
            firstName: '$profile.firstName',
            lastName: '$profile.lastName',
            profilePicture: '$profile.profilePicture',
            currentCompany: '$profile.currentCompany',
            currentPosition: '$profile.currentPosition'
          },
          lastMessage: {
            _id: '$lastMessage._id',
            content: '$lastMessage.content',
            messageType: '$lastMessage.messageType',
            createdAt: '$lastMessage.createdAt',
            isRead: '$lastMessage.isRead',
            sender: '$lastMessage.sender'
          },
          unreadCount: 1
        }
      }
    ]);

    res.json({
      success: true,
      data: conversations
    });

  } catch (error) {
    console.error('Get conversations error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Get messages in a conversation
// @route   GET /api/messages/conversation/:userId
// @access  Private
export const getMessages = async (req, res) => {
  try {
    const { userId: otherUserId } = req.params;
    const { page = 1, limit = 50 } = req.query;
    const currentUserId = req.user.id;

    // Verify other user exists and is active
    const otherUser = await User.findById(otherUserId);
    if (!otherUser || !otherUser.isActive) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Check privacy settings
    const otherProfile = await Profile.findOne({ user: otherUserId });
    if (otherProfile && !otherProfile.privacySettings.allowMessages && 
        !['super_admin', 'institute_admin'].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'User has disabled messages'
      });
    }

    // Get messages
    const messages = await Message.find({
      $or: [
        { sender: currentUserId, receiver: otherUserId },
        { sender: otherUserId, receiver: currentUserId }
      ],
      isDeleted: false,
      'deletedBy.user': { $ne: currentUserId }
    })
      .populate([
        {
          path: 'sender',
          select: 'role',
          populate: {
            path: 'profile',
            select: 'firstName lastName profilePicture'
          }
        },
        {
          path: 'replyTo',
          select: 'content sender createdAt',
          populate: {
            path: 'sender',
            select: 'role',
            populate: {
              path: 'profile',
              select: 'firstName lastName'
            }
          }
        }
      ])
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    // Mark messages as read
    await Message.updateMany(
      {
        sender: otherUserId,
        receiver: currentUserId,
        isRead: false
      },
      {
        isRead: true,
        readAt: new Date()
      }
    );

    // Reverse to show oldest first
    messages.reverse();

    res.json({
      success: true,
      data: messages
    });

  } catch (error) {
    console.error('Get messages error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Send message
// @route   POST /api/messages/send
// @access  Private
export const sendMessage = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { receiver, content, messageType = 'text', replyTo, attachments } = req.body;
    const sender = req.user.id;

    // Verify receiver exists and is active
    const receiverUser = await User.findById(receiver);
    if (!receiverUser || !receiverUser.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Receiver not found'
      });
    }

    // Check privacy settings
    const receiverProfile = await Profile.findOne({ user: receiver });
    if (receiverProfile && !receiverProfile.privacySettings.allowMessages && 
        !['super_admin', 'institute_admin'].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'User has disabled messages'
      });
    }

    // Create message
    const message = await Message.create({
      sender,
      receiver,
      content,
      messageType,
      replyTo: replyTo || null,
      attachments: attachments || []
    });

    // Populate message data
    await message.populate([
      {
        path: 'sender',
        select: 'role',
        populate: {
          path: 'profile',
          select: 'firstName lastName profilePicture'
        }
      },
      {
        path: 'replyTo',
        select: 'content sender createdAt',
        populate: {
          path: 'sender',
          select: 'role',
          populate: {
            path: 'profile',
            select: 'firstName lastName'
          }
        }
      }
    ]);

    // Emit socket event for real-time messaging
    const io = req.app.get('io');
    if (io) {
      io.to(receiver.toString()).emit('new_message', {
        message: message,
        sender: {
          id: req.user.id,
          name: `${req.user.profile?.firstName} ${req.user.profile?.lastName}`,
          profilePicture: req.user.profile?.profilePicture
        }
      });
    }

    res.status(201).json({
      success: true,
      message: 'Message sent successfully',
      data: message
    });

  } catch (error) {
    console.error('Send message error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Delete message
// @route   DELETE /api/messages/:id
// @access  Private
export const deleteMessage = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const message = await Message.findById(id);
    if (!message) {
      return res.status(404).json({
        success: false,
        message: 'Message not found'
      });
    }

    // Check if user is part of this conversation
    if (message.sender.toString() !== userId && message.receiver.toString() !== userId) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this message'
      });
    }

    // Soft delete for user
    await message.deleteForUser(userId);

    res.json({
      success: true,
      message: 'Message deleted successfully'
    });

  } catch (error) {
    console.error('Delete message error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Mark message as read
// @route   PATCH /api/messages/:id/read
// @access  Private
export const markAsRead = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const message = await Message.findById(id);
    if (!message) {
      return res.status(404).json({
        success: false,
        message: 'Message not found'
      });
    }

    // Only receiver can mark as read
    if (message.receiver.toString() !== userId) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to mark this message as read'
      });
    }

    await message.markAsRead();

    res.json({
      success: true,
      message: 'Message marked as read'
    });

  } catch (error) {
    console.error('Mark as read error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Get unread messages count
// @route   GET /api/messages/unread-count
// @access  Private
export const getUnreadCount = async (req, res) => {
  try {
    const userId = req.user.id;

    const unreadCount = await Message.countDocuments({
      receiver: userId,
      isRead: false,
      isDeleted: false,
      'deletedBy.user': { $ne: userId }
    });

    res.json({
      success: true,
      data: { unreadCount }
    });

  } catch (error) {
    console.error('Get unread count error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Search messages
// @route   GET /api/messages/search
// @access  Private
export const searchMessages = async (req, res) => {
  try {
    const { q, conversationWith, limit = 20 } = req.query;
    const userId = req.user.id;

    if (!q) {
      return res.status(400).json({
        success: false,
        message: 'Search query is required'
      });
    }

    const query = {
      $or: [
        { sender: userId },
        { receiver: userId }
      ],
      content: { $regex: q, $options: 'i' },
      isDeleted: false,
      'deletedBy.user': { $ne: userId }
    };

    // Filter by conversation if specified
    if (conversationWith) {
      query.$and = [
        {
          $or: [
            { sender: userId, receiver: conversationWith },
            { sender: conversationWith, receiver: userId }
          ]
        }
      ];
    }

    const messages = await Message.find(query)
      .populate([
        {
          path: 'sender',
          select: 'role',
          populate: {
            path: 'profile',
            select: 'firstName lastName profilePicture'
          }
        },
        {
          path: 'receiver',
          select: 'role',
          populate: {
            path: 'profile',
            select: 'firstName lastName profilePicture'
          }
        }
      ])
      .sort({ createdAt: -1 })
      .limit(parseInt(limit));

    res.json({
      success: true,
      data: messages
    });

  } catch (error) {
    console.error('Search messages error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Block/Unblock user
// @route   POST /api/messages/block/:userId
// @access  Private
export const toggleBlockUser = async (req, res) => {
  try {
    const { userId: targetUserId } = req.params;
    const currentUserId = req.user.id;

    // Verify target user exists
    const targetUser = await User.findById(targetUserId);
    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Get current user's profile
    const currentProfile = await Profile.findOne({ user: currentUserId });
    if (!currentProfile) {
      return res.status(404).json({
        success: false,
        message: 'Profile not found'
      });
    }

    // Initialize blockedUsers array if it doesn't exist
    if (!currentProfile.blockedUsers) {
      currentProfile.blockedUsers = [];
    }

    // Check if user is already blocked
    const isBlocked = currentProfile.blockedUsers.includes(targetUserId);

    if (isBlocked) {
      // Unblock user
      currentProfile.blockedUsers = currentProfile.blockedUsers.filter(
        id => id.toString() !== targetUserId
      );
      await currentProfile.save();

      res.json({
        success: true,
        message: 'User unblocked successfully',
        data: { isBlocked: false }
      });
    } else {
      // Block user
      currentProfile.blockedUsers.push(targetUserId);
      await currentProfile.save();

      res.json({
        success: true,
        message: 'User blocked successfully',
        data: { isBlocked: true }
      });
    }

  } catch (error) {
    console.error('Toggle block user error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Get blocked users list
// @route   GET /api/messages/blocked
// @access  Private
export const getBlockedUsers = async (req, res) => {
  try {
    const userId = req.user.id;

    const profile = await Profile.findOne({ user: userId })
      .populate({
        path: 'blockedUsers',
        select: 'role',
        populate: {
          path: 'profile',
          select: 'firstName lastName profilePicture'
        }
      });

    const blockedUsers = profile?.blockedUsers || [];

    res.json({
      success: true,
      data: blockedUsers
    });

  } catch (error) {
    console.error('Get blocked users error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Add reaction to message
// @route   POST /api/messages/:id/react
// @access  Private
export const addReaction = async (req, res) => {
  try {
    const { id } = req.params;
    const { reaction } = req.body;
    const userId = req.user.id;

    const message = await Message.findById(id);
    if (!message) {
      return res.status(404).json({
        success: false,
        message: 'Message not found'
      });
    }

    // Check if user is part of this conversation
    if (message.sender.toString() !== userId && message.receiver.toString() !== userId) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to react to this message'
      });
    }

    // Validate reaction
    const validReactions = ['👍', '❤️', '😂', '😮', '😢', '😡'];
    if (!validReactions.includes(reaction)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid reaction'
      });
    }

    // Check if user already reacted
    const existingReactionIndex = message.reactions.findIndex(
      r => r.user.toString() === userId
    );

    if (existingReactionIndex > -1) {
      if (message.reactions[existingReactionIndex].reaction === reaction) {
        // Remove reaction if same
        message.reactions.splice(existingReactionIndex, 1);
      } else {
        // Update reaction
        message.reactions[existingReactionIndex].reaction = reaction;
        message.reactions[existingReactionIndex].createdAt = new Date();
      }
    } else {
      // Add new reaction
      message.reactions.push({
        user: userId,
        reaction,
        createdAt: new Date()
      });
    }

    await message.save();

    res.json({
      success: true,
      message: 'Reaction updated successfully',
      data: message.reactions
    });

  } catch (error) {
    console.error('Add reaction error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};