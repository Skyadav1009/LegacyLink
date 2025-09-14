import { validationResult } from 'express-validator';
import User from '../models/User.js';
import Profile from '../models/Profile.js';
import Job from '../models/Job.js';

// @desc    Get all users (admin only)
// @route   GET /api/users
// @access  Private/Admin
export const getUsers = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      role,
      search,
      isActive,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    // Build query
    const query = {};
    
    if (role) {
      query.role = role;
    }
    
    if (isActive !== undefined) {
      query.isActive = isActive === 'true';
    }

    if (search) {
      // Search in email and profile names
      const profiles = await Profile.find({
        $or: [
          { firstName: { $regex: search, $options: 'i' } },
          { lastName: { $regex: search, $options: 'i' } }
        ]
      }).distinct('user');

      query.$or = [
        { email: { $regex: search, $options: 'i' } },
        { _id: { $in: profiles } }
      ];
    }

    const options = {
      page: parseInt(page),
      limit: parseInt(limit),
      sort: { [sortBy]: sortOrder === 'desc' ? -1 : 1 },
      populate: {
        path: 'profile',
        select: 'firstName lastName profilePicture currentCompany currentPosition graduationYear'
      }
    };

    const users = await User.paginate(query, options);

    res.json({
      success: true,
      data: users
    });

  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Get user profile
// @route   GET /api/users/:id
// @access  Private
export const getUserProfile = async (req, res) => {
  try {
    const { id } = req.params;

    const user = await User.findById(id).select('-password');
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    const profile = await Profile.findOne({ user: id });

    // Check if current user can view this profile
    const canViewFullProfile = req.user.id === id || ['super_admin', 'institute_admin'].includes(req.user.role);
    
    let responseProfile = profile;
    if (profile && !canViewFullProfile) {
      // Filter sensitive information based on privacy settings
      responseProfile = {
        ...profile.toObject(),
        email: profile.privacySettings?.showEmail ? user.email : undefined,
        phone: profile.privacySettings?.showPhone ? profile.phone : undefined,
      };
    }

    res.json({
      success: true,
      data: {
        user: {
          id: user._id,
          email: canViewFullProfile ? user.email : undefined,
          role: user.role,
          isVerified: user.isVerified,
          lastLogin: canViewFullProfile ? user.lastLogin : undefined,
          createdAt: user.createdAt
        },
        profile: responseProfile
      }
    });

  } catch (error) {
    console.error('Get user profile error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Update user profile
// @route   PUT /api/users/profile
// @access  Private
export const updateProfile = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const profileData = req.body;
    
    // Remove fields that shouldn't be updated directly
    delete profileData.user;
    delete profileData._id;
    delete profileData.createdAt;

    let profile = await Profile.findOne({ user: req.user.id });
    
    if (!profile) {
      // Create new profile if doesn't exist
      profile = await Profile.create({
        user: req.user.id,
        ...profileData
      });
    } else {
      // Update existing profile
      profile = await Profile.findOneAndUpdate(
        { user: req.user.id },
        profileData,
        { new: true, runValidators: true }
      );
    }

    res.json({
      success: true,
      message: 'Profile updated successfully',
      data: profile
    });

  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Get alumni directory
// @route   GET /api/users/alumni
// @access  Private
export const getAlumniDirectory = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 12,
      search,
      graduationYear,
      company,
      location,
      skills,
      branch,
      sortBy = 'graduationYear',
      sortOrder = 'desc'
    } = req.query;

    // Build aggregation pipeline
    const pipeline = [
      // Match alumni users
      {
        $lookup: {
          from: 'users',
          localField: 'user',
          foreignField: '_id',
          as: 'user'
        }
      },
      {
        $unwind: '$user'
      },
      {
        $match: {
          'user.role': 'alumni',
          'user.isActive': true
        }
      }
    ];

    // Add search filters
    const matchConditions = {};

    if (search) {
      matchConditions.$or = [
        { firstName: { $regex: search, $options: 'i' } },
        { lastName: { $regex: search, $options: 'i' } },
        { currentCompany: { $regex: search, $options: 'i' } },
        { currentPosition: { $regex: search, $options: 'i' } }
      ];
    }

    if (graduationYear) {
      matchConditions.graduationYear = parseInt(graduationYear);
    }

    if (company) {
      matchConditions.currentCompany = { $regex: company, $options: 'i' };
    }

    if (location) {
      matchConditions['location.city'] = { $regex: location, $options: 'i' };
    }

    if (skills) {
      const skillsArray = skills.split(',').map(skill => skill.trim());
      matchConditions.skills = { $in: skillsArray };
    }

    if (branch) {
      matchConditions.branch = { $regex: branch, $options: 'i' };
    }

    if (Object.keys(matchConditions).length > 0) {
      pipeline.push({ $match: matchConditions });
    }

    // Add sorting
    const sortStage = {};
    sortStage[sortBy] = sortOrder === 'desc' ? -1 : 1;
    pipeline.push({ $sort: sortStage });

    // Add pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);
    pipeline.push({ $skip: skip });
    pipeline.push({ $limit: parseInt(limit) });

    // Project fields
    pipeline.push({
      $project: {
        firstName: 1,
        lastName: 1,
        profilePicture: 1,
        currentCompany: 1,
        currentPosition: 1,
        graduationYear: 1,
        location: 1,
        skills: 1,
        branch: 1,
        bio: 1,
        linkedinUrl: 1,
        user: {
          _id: 1,
          email: { $cond: ['$privacySettings.showEmail', '$user.email', null] },
          isVerified: 1
        }
      }
    });

    const alumni = await Profile.aggregate(pipeline);

    // Get total count for pagination
    const totalPipeline = [...pipeline.slice(0, -3)]; // Remove skip, limit, and project
    totalPipeline.push({ $count: 'total' });
    const totalResult = await Profile.aggregate(totalPipeline);
    const total = totalResult.length > 0 ? totalResult[0].total : 0;

    res.json({
      success: true,
      data: {
        alumni,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(total / parseInt(limit)),
          totalItems: total,
          hasNext: skip + alumni.length < total,
          hasPrev: parseInt(page) > 1
        }
      }
    });

  } catch (error) {
    console.error('Get alumni directory error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Search users
// @route   GET /api/users/search
// @access  Private
export const searchUsers = async (req, res) => {
  try {
    const { q, type = 'all', limit = 10 } = req.query;

    if (!q) {
      return res.status(400).json({
        success: false,
        message: 'Search query is required'
      });
    }

    // Build search query
    const searchQuery = {};
    
    if (type !== 'all') {
      searchQuery['user.role'] = type;
    }

    const pipeline = [
      {
        $lookup: {
          from: 'users',
          localField: 'user',
          foreignField: '_id',
          as: 'user'
        }
      },
      {
        $unwind: '$user'
      },
      {
        $match: {
          ...searchQuery,
          'user.isActive': true,
          $or: [
            { firstName: { $regex: q, $options: 'i' } },
            { lastName: { $regex: q, $options: 'i' } },
            { currentCompany: { $regex: q, $options: 'i' } },
            { currentPosition: { $regex: q, $options: 'i' } },
            { skills: { $in: [new RegExp(q, 'i')] } }
          ]
        }
      },
      {
        $limit: parseInt(limit)
      },
      {
        $project: {
          firstName: 1,
          lastName: 1,
          profilePicture: 1,
          currentCompany: 1,
          currentPosition: 1,
          user: {
            _id: 1,
            role: 1
          }
        }
      }
    ];

    const results = await Profile.aggregate(pipeline);

    res.json({
      success: true,
      data: results
    });

  } catch (error) {
    console.error('Search users error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Toggle user active status (admin only)
// @route   PATCH /api/users/:id/toggle-status
// @access  Private/Admin
export const toggleUserStatus = async (req, res) => {
  try {
    const { id } = req.params;

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    user.isActive = !user.isActive;
    await user.save();

    res.json({
      success: true,
      message: `User ${user.isActive ? 'activated' : 'deactivated'} successfully`,
      data: {
        id: user._id,
        isActive: user.isActive
      }
    });

  } catch (error) {
    console.error('Toggle user status error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Delete user (admin only)
// @route   DELETE /api/users/:id
// @access  Private/Admin
export const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;

    // Prevent deleting super admin
    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    if (user.role === 'super_admin') {
      return res.status(403).json({
        success: false,
        message: 'Cannot delete super admin'
      });
    }

    // Delete user and associated profile
    await Promise.all([
      User.findByIdAndDelete(id),
      Profile.findOneAndDelete({ user: id })
    ]);

    res.json({
      success: true,
      message: 'User deleted successfully'
    });

  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Get user stats (admin only)
// @route   GET /api/users/stats
// @access  Private/Admin
export const getUserStats = async (req, res) => {
  try {
    const stats = await User.aggregate([
      {
        $group: {
          _id: '$role',
          count: { $sum: 1 },
          active: {
            $sum: {
              $cond: ['$isActive', 1, 0]
            }
          },
          verified: {
            $sum: {
              $cond: ['$isVerified', 1, 0]
            }
          }
        }
      }
    ]);

    const totalUsers = await User.countDocuments();
    const recentUsers = await User.countDocuments({
      createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
    });

    res.json({
      success: true,
      data: {
        roleStats: stats,
        totalUsers,
        recentUsers
      }
    });

  } catch (error) {
    console.error('Get user stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};