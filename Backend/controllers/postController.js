import { validationResult } from 'express-validator';
import Post from '../models/Post.js';
import Comment from '../models/Comment.js';
import User from '../models/User.js';
import Profile from '../models/Profile.js';
import { checkContentVisibility } from '../middleware/roles.js';

// @desc    Get feed posts
// @route   GET /api/posts/feed
// @access  Private
export const getFeed = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      type,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    // Build query based on user role and visibility
    const query = { isActive: true };

    // Filter by post type if specified
    if (type && type !== 'all') {
      query.type = type;
    }

    // Apply visibility filters based on user role
    const visibilityFilter = [];
    visibilityFilter.push('public');

    if (['alumni', 'faculty', 'institute_admin', 'super_admin'].includes(req.user.role)) {
      visibilityFilter.push('alumni_only');
    }

    if (req.user.role === 'student') {
      // Students can see public posts and some alumni posts
      query.visibility = { $in: ['public', 'alumni_only'] };
    } else {
      query.visibility = { $in: visibilityFilter };
    }

    const options = {
      page: parseInt(page),
      limit: parseInt(limit),
      sort: { [sortBy]: sortOrder === 'desc' ? -1 : 1 },
      populate: [
        {
          path: 'author',
          select: 'role',
          populate: {
            path: 'profile',
            select: 'firstName lastName profilePicture currentCompany currentPosition'
          }
        }
      ]
    };

    const posts = await Post.paginate(query, options);

    // Add engagement data
    const postsWithEngagement = await Promise.all(
      posts.docs.map(async (post) => {
        const commentCount = await Comment.countDocuments({ 
          post: post._id, 
          isActive: true 
        });

        return {
          ...post.toObject(),
          commentCount,
          isLikedByUser: post.isLikedBy(req.user.id),
          likesCount: post.likesCount
        };
      })
    );

    res.json({
      success: true,
      data: {
        posts: postsWithEngagement,
        pagination: {
          currentPage: posts.page,
          totalPages: posts.totalPages,
          totalItems: posts.totalDocs,
          hasNext: posts.hasNextPage,
          hasPrev: posts.hasPrevPage
        }
      }
    });

  } catch (error) {
    console.error('Get feed error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Create new post
// @route   POST /api/posts
// @access  Private
export const createPost = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { content, type, visibility, tags, images } = req.body;

    // Check if user can create posts with this visibility
    if (visibility === 'alumni_only' && req.user.role === 'student') {
      return res.status(403).json({
        success: false,
        message: 'Students cannot create alumni-only posts'
      });
    }

    const post = await Post.create({
      author: req.user.id,
      content,
      type: type || 'general',
      visibility: visibility || 'public',
      tags: tags || [],
      images: images || []
    });

    // Populate author information
    await post.populate([
      {
        path: 'author',
        select: 'role',
        populate: {
          path: 'profile',
          select: 'firstName lastName profilePicture currentCompany currentPosition'
        }
      }
    ]);

    res.status(201).json({
      success: true,
      message: 'Post created successfully',
      data: {
        ...post.toObject(),
        commentCount: 0,
        isLikedByUser: false,
        likesCount: 0
      }
    });

  } catch (error) {
    console.error('Create post error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Get single post
// @route   GET /api/posts/:id
// @access  Private
export const getPost = async (req, res) => {
  try {
    const { id } = req.params;

    const post = await Post.findById(id)
      .populate([
        {
          path: 'author',
          select: 'role',
          populate: {
            path: 'profile',
            select: 'firstName lastName profilePicture currentCompany currentPosition'
          }
        }
      ]);

    if (!post || !post.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Post not found'
      });
    }

    // Check if user can view this post
    const hasAccess = checkContentVisibility(post, req.user.role);
    if (!hasAccess) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view this post'
      });
    }

    // Increment view count
    post.viewCount += 1;
    await post.save();

    // Get comments
    const comments = await Comment.find({ 
      post: id, 
      isActive: true, 
      parentComment: null 
    })
      .populate([
        {
          path: 'author',
          select: 'role',
          populate: {
            path: 'profile',
            select: 'firstName lastName profilePicture'
          }
        }
      ])
      .sort({ createdAt: 1 });

    // Add engagement data
    const commentCount = await Comment.countDocuments({ 
      post: id, 
      isActive: true 
    });

    res.json({
      success: true,
      data: {
        post: {
          ...post.toObject(),
          commentCount,
          isLikedByUser: post.isLikedBy(req.user.id),
          likesCount: post.likesCount
        },
        comments: comments.map(comment => ({
          ...comment.toObject(),
          isLikedByUser: comment.isLikedBy(req.user.id),
          likesCount: comment.likesCount
        }))
      }
    });

  } catch (error) {
    console.error('Get post error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Update post
// @route   PUT /api/posts/:id
// @access  Private
export const updatePost = async (req, res) => {
  try {
    const { id } = req.params;
    const { content, type, visibility, tags, images } = req.body;

    const post = await Post.findById(id);
    if (!post) {
      return res.status(404).json({
        success: false,
        message: 'Post not found'
      });
    }

    // Check if user can update this post
    if (post.author.toString() !== req.user.id && !['super_admin', 'institute_admin'].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this post'
      });
    }

    // Update fields
    if (content !== undefined) post.content = content;
    if (type !== undefined) post.type = type;
    if (visibility !== undefined) post.visibility = visibility;
    if (tags !== undefined) post.tags = tags;
    if (images !== undefined) post.images = images;

    await post.save();

    await post.populate([
      {
        path: 'author',
        select: 'role',
        populate: {
          path: 'profile',
          select: 'firstName lastName profilePicture currentCompany currentPosition'
        }
      }
    ]);

    res.json({
      success: true,
      message: 'Post updated successfully',
      data: post
    });

  } catch (error) {
    console.error('Update post error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Delete post
// @route   DELETE /api/posts/:id
// @access  Private
export const deletePost = async (req, res) => {
  try {
    const { id } = req.params;

    const post = await Post.findById(id);
    if (!post) {
      return res.status(404).json({
        success: false,
        message: 'Post not found'
      });
    }

    // Check if user can delete this post
    if (post.author.toString() !== req.user.id && !['super_admin', 'institute_admin'].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this post'
      });
    }

    // Soft delete
    post.isActive = false;
    await post.save();

    res.json({
      success: true,
      message: 'Post deleted successfully'
    });

  } catch (error) {
    console.error('Delete post error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Toggle like on post
// @route   POST /api/posts/:id/like
// @access  Private
export const toggleLike = async (req, res) => {
  try {
    const { id } = req.params;

    const post = await Post.findById(id);
    if (!post || !post.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Post not found'
      });
    }

    // Check if user can view this post
    const hasAccess = checkContentVisibility(post, req.user.role);
    if (!hasAccess) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to like this post'
      });
    }

    const isLiked = post.toggleLike(req.user.id);
    await post.save();

    res.json({
      success: true,
      message: isLiked ? 'Post liked' : 'Post unliked',
      data: {
        isLiked,
        likesCount: post.likesCount
      }
    });

  } catch (error) {
    console.error('Toggle like error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Add comment to post
// @route   POST /api/posts/:id/comments
// @access  Private
export const addComment = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { id } = req.params;
    const { content, parentComment } = req.body;

    const post = await Post.findById(id);
    if (!post || !post.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Post not found'
      });
    }

    // Check if user can view this post
    const hasAccess = checkContentVisibility(post, req.user.role);
    if (!hasAccess) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to comment on this post'
      });
    }

    const comment = await Comment.create({
      post: id,
      author: req.user.id,
      content,
      parentComment: parentComment || null
    });

    await comment.populate([
      {
        path: 'author',
        select: 'role',
        populate: {
          path: 'profile',
          select: 'firstName lastName profilePicture'
        }
      }
    ]);

    res.status(201).json({
      success: true,
      message: 'Comment added successfully',
      data: {
        ...comment.toObject(),
        isLikedByUser: false,
        likesCount: 0
      }
    });

  } catch (error) {
    console.error('Add comment error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Get user's posts
// @route   GET /api/posts/user/:userId
// @access  Private
export const getUserPosts = async (req, res) => {
  try {
    const { userId } = req.params;
    const {
      page = 1,
      limit = 10,
      type
    } = req.query;

    // Build query
    const query = { 
      author: userId, 
      isActive: true 
    };

    if (type && type !== 'all') {
      query.type = type;
    }

    // Check visibility permissions
    if (req.user.id !== userId) {
      const allowedVisibility = ['public'];
      
      if (['alumni', 'faculty', 'institute_admin', 'super_admin'].includes(req.user.role)) {
        allowedVisibility.push('alumni_only');
      }
      
      query.visibility = { $in: allowedVisibility };
    }

    const options = {
      page: parseInt(page),
      limit: parseInt(limit),
      sort: { createdAt: -1 },
      populate: [
        {
          path: 'author',
          select: 'role',
          populate: {
            path: 'profile',
            select: 'firstName lastName profilePicture currentCompany currentPosition'
          }
        }
      ]
    };

    const posts = await Post.paginate(query, options);

    // Add engagement data
    const postsWithEngagement = await Promise.all(
      posts.docs.map(async (post) => {
        const commentCount = await Comment.countDocuments({ 
          post: post._id, 
          isActive: true 
        });

        return {
          ...post.toObject(),
          commentCount,
          isLikedByUser: post.isLikedBy(req.user.id),
          likesCount: post.likesCount
        };
      })
    );

    res.json({
      success: true,
      data: {
        posts: postsWithEngagement,
        pagination: {
          currentPage: posts.page,
          totalPages: posts.totalPages,
          totalItems: posts.totalDocs,
          hasNext: posts.hasNextPage,
          hasPrev: posts.hasPrevPage
        }
      }
    });

  } catch (error) {
    console.error('Get user posts error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Report post
// @route   POST /api/posts/:id/report
// @access  Private
export const reportPost = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    const post = await Post.findById(id);
    if (!post || !post.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Post not found'
      });
    }

    // Check if user already reported this post
    const existingReport = post.reports.find(
      report => report.reportedBy.toString() === req.user.id
    );

    if (existingReport) {
      return res.status(400).json({
        success: false,
        message: 'You have already reported this post'
      });
    }

    post.reports.push({
      reportedBy: req.user.id,
      reason
    });

    post.isReported = true;
    await post.save();

    res.json({
      success: true,
      message: 'Post reported successfully'
    });

  } catch (error) {
    console.error('Report post error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};