const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { checkRole } = require('../middleware/roles');
const User = require('../models/User');
const Profile = require('../models/Profile');

// @route   GET /api/profile/me
// @desc    Get current user's profile
// @access  Private
router.get('/me', auth, async (req, res) => {
  try {
    const profile = await Profile.findOne({ user: req.user.id })
      .populate('user', ['name', 'email', 'role', 'avatar']);

    if (!profile) {
      return res.status(404).json({ msg: 'Profile not found' });
    }

    res.json(profile);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// @route   POST /api/profile
// @desc    Create or update user profile
// @access  Private
router.post('/', auth, async (req, res) => {
  const {
    company,
    website,
    location,
    bio,
    status,
    skills,
    youtube,
    twitter,
    instagram,
    linkedin,
    facebook,
    github,
    graduationYear,
    department,
    currentPosition,
    experience,
    achievements,
    specialization,
    employeeCount,
    companyType,
    industry,
    establishedYear
  } = req.body;

  // Build profile object based on user role
  const profileFields = {};
  profileFields.user = req.user.id;
  
  // Common fields
  if (bio) profileFields.bio = bio;
  if (location) profileFields.location = location;
  if (website) profileFields.website = website;

  // Role-specific fields
  const userRole = req.user.role;
  
  if (userRole === 'alumni') {
    if (company) profileFields.company = company;
    if (status) profileFields.status = status;
    if (graduationYear) profileFields.graduationYear = graduationYear;
    if (department) profileFields.department = department;
    if (currentPosition) profileFields.currentPosition = currentPosition;
    if (experience) profileFields.experience = experience;
    if (achievements) profileFields.achievements = achievements;
    if (skills) profileFields.skills = skills.split(',').map(skill => skill.trim());
  }

  if (userRole === 'faculty') {
    if (department) profileFields.department = department;
    if (specialization) profileFields.specialization = specialization;
    if (experience) profileFields.experience = experience;
  }

  if (userRole === 'employer') {
    if (company) profileFields.company = company;
    if (employeeCount) profileFields.employeeCount = employeeCount;
    if (companyType) profileFields.companyType = companyType;
    if (industry) profileFields.industry = industry;
    if (establishedYear) profileFields.establishedYear = establishedYear;
  }

  // Build social object
  profileFields.social = {};
  if (youtube) profileFields.social.youtube = youtube;
  if (twitter) profileFields.social.twitter = twitter;
  if (facebook) profileFields.social.facebook = facebook;
  if (linkedin) profileFields.social.linkedin = linkedin;
  if (instagram) profileFields.social.instagram = instagram;
  if (github) profileFields.social.github = github;

  try {
    let profile = await Profile.findOne({ user: req.user.id });

    if (profile) {
      // Update
      profile = await Profile.findOneAndUpdate(
        { user: req.user.id },
        { $set: profileFields },
        { new: true }
      ).populate('user', ['name', 'email', 'role', 'avatar']);

      return res.json(profile);
    }

    // Create
    profile = new Profile(profileFields);
    await profile.save();
    
    profile = await Profile.findById(profile.id)
      .populate('user', ['name', 'email', 'role', 'avatar']);

    res.json(profile);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// @route   GET /api/profile
// @desc    Get all profiles (filtered by role if specified)
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const { role, department, graduationYear, company } = req.query;
    let filter = {};

    // Build filter based on query parameters
    if (role) {
      // First get users with specified role
      const users = await User.find({ role }).select('_id');
      const userIds = users.map(user => user._id);
      filter.user = { $in: userIds };
    }

    if (department) filter.department = new RegExp(department, 'i');
    if (graduationYear) filter.graduationYear = graduationYear;
    if (company) filter.company = new RegExp(company, 'i');

    const profiles = await Profile.find(filter)
      .populate('user', ['name', 'email', 'role', 'avatar'])
      .sort({ date: -1 });

    res.json(profiles);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// @route   GET /api/profile/user/:user_id
// @desc    Get profile by user ID
// @access  Private
router.get('/user/:user_id', auth, async (req, res) => {
  try {
    const profile = await Profile.findOne({ user: req.params.user_id })
      .populate('user', ['name', 'email', 'role', 'avatar']);

    if (!profile) {
      return res.status(404).json({ msg: 'Profile not found' });
    }

    res.json(profile);
  } catch (err) {
    console.error(err.message);
    if (err.kind === 'ObjectId') {
      return res.status(404).json({ msg: 'Profile not found' });
    }
    res.status(500).send('Server Error');
  }
});

// @route   DELETE /api/profile
// @desc    Delete profile and user
// @access  Private
router.delete('/', auth, async (req, res) => {
  try {
    // Remove profile
    await Profile.findOneAndRemove({ user: req.user.id });
    
    // Remove user
    await User.findOneAndRemove({ _id: req.user.id });

    res.json({ msg: 'User deleted' });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// @route   GET /api/profile/alumni
// @desc    Get all alumni profiles
// @access  Private
router.get('/alumni', auth, async (req, res) => {
  try {
    const { department, graduationYear, skills, company } = req.query;
    
    // Get all alumni users
    const alumniUsers = await User.find({ role: 'alumni' }).select('_id');
    const alumniUserIds = alumniUsers.map(user => user._id);
    
    let filter = { user: { $in: alumniUserIds } };

    if (department) filter.department = new RegExp(department, 'i');
    if (graduationYear) filter.graduationYear = graduationYear;
    if (company) filter.company = new RegExp(company, 'i');
    if (skills) {
      const skillsArray = skills.split(',').map(skill => skill.trim());
      filter.skills = { $in: skillsArray };
    }

    const profiles = await Profile.find(filter)
      .populate('user', ['name', 'email', 'avatar'])
      .sort({ graduationYear: -1 });

    res.json(profiles);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// @route   GET /api/profile/faculty
// @desc    Get all faculty profiles
// @access  Private (Admin, Institute Admin only)
router.get('/faculty', auth, checkRole(['admin', 'institute_admin']), async (req, res) => {
  try {
    const facultyUsers = await User.find({ role: 'faculty' }).select('_id');
    const facultyUserIds = facultyUsers.map(user => user._id);
    
    const profiles = await Profile.find({ user: { $in: facultyUserIds } })
      .populate('user', ['name', 'email', 'avatar'])
      .sort({ date: -1 });

    res.json(profiles);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// @route   GET /api/profile/employers
// @desc    Get all employer profiles
// @access  Private
router.get('/employers', auth, async (req, res) => {
  try {
    const { industry, companyType } = req.query;
    
    const employerUsers = await User.find({ role: 'employer' }).select('_id');
    const employerUserIds = employerUsers.map(user => user._id);
    
    let filter = { user: { $in: employerUserIds } };
    
    if (industry) filter.industry = new RegExp(industry, 'i');
    if (companyType) filter.companyType = companyType;

    const profiles = await Profile.find(filter)
      .populate('user', ['name', 'email', 'avatar'])
      .sort({ date: -1 });

    res.json(profiles);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// @route   PUT /api/profile/visibility
// @desc    Update profile visibility settings
// @access  Private
router.put('/visibility', auth, async (req, res) => {
  try {
    const { showEmail, showPhone, showSocial } = req.body;

    const profile = await Profile.findOneAndUpdate(
      { user: req.user.id },
      {
        $set: {
          'privacy.showEmail': showEmail,
          'privacy.showPhone': showPhone,
          'privacy.showSocial': showSocial
        }
      },
      { new: true }
    ).populate('user', ['name', 'email', 'role', 'avatar']);

    if (!profile) {
      return res.status(404).json({ msg: 'Profile not found' });
    }

    res.json(profile);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

module.exports = router;