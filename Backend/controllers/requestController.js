import { validationResult } from 'express-validator';
import MentorshipRequest from '../models/MentorshipRequest.js';
import Job from '../models/Job.js';
import User from '../models/User.js';
import Profile from '../models/Profile.js';
import { sendEmail } from '../utils/notifier.js';

// MENTORSHIP REQUESTS

// @desc    Create mentorship request
// @route   POST /api/requests/mentorship
// @access  Private (Students only)
export const createMentorshipRequest = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { alumni, ...requestData } = req.body;

    // Verify alumni exists and is active
    const alumniUser = await User.findById(alumni);
    if (!alumniUser || alumniUser.role !== 'alumni' || !alumniUser.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Alumni not found'
      });
    }

    // Check if alumni accepts mentorship requests
    const alumniProfile = await Profile.findOne({ user: alumni });
    if (alumniProfile && !alumniProfile.privacySettings.allowMentorshipRequests) {
      return res.status(403).json({
        success: false,
        message: 'This alumni is not accepting mentorship requests'
      });
    }

    // Check for existing pending request
    const existingRequest = await MentorshipRequest.findOne({
      student: req.user.id,
      alumni,
      status: 'pending'
    });

    if (existingRequest) {
      return res.status(400).json({
        success: false,
        message: 'You already have a pending request with this alumni'
      });
    }

    // Get student profile for additional data
    const studentProfile = await Profile.findOne({ user: req.user.id });

    const mentorshipRequest = await MentorshipRequest.create({
      student: req.user.id,
      alumni,
      ...requestData,
      // Add student background from profile
      currentYear: studentProfile?.currentYear,
      branch: studentProfile?.branch,
      cgpa: studentProfile?.cgpa || requestData.cgpa
    });

    await mentorshipRequest.populate([
      {
        path: 'student',
        select: 'email role',
        populate: {
          path: 'profile',
          select: 'firstName lastName profilePicture currentYear branch'
        }
      },
      {
        path: 'alumni',
        select: 'email role',
        populate: {
          path: 'profile',
          select: 'firstName lastName profilePicture currentCompany currentPosition'
        }
      }
    ]);

    // Send notification email to alumni
    try {
      await sendEmail({
        to: alumniUser.email,
        subject: 'New Mentorship Request',
        template: 'mentorship-request',
        context: {
          alumniName: alumniProfile?.firstName || 'Alumni',
          studentName: `${studentProfile?.firstName} ${studentProfile?.lastName}`,
          requestTitle: mentorshipRequest.title,
          mentorshipType: mentorshipRequest.mentorshipType,
          requestUrl: `${process.env.CLIENT_URL}/mentorship/requests/${mentorshipRequest._id}`
        }
      });
    } catch (emailError) {
      console.error('Failed to send mentorship request email:', emailError);
    }

    res.status(201).json({
      success: true,
      message: 'Mentorship request sent successfully',
      data: mentorshipRequest
    });

  } catch (error) {
    console.error('Create mentorship request error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Get mentorship requests (for students - their requests, for alumni - requests to them)
// @route   GET /api/requests/mentorship
// @access  Private
export const getMentorshipRequests = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      status,
      type,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    let query = {};

    // Build query based on user role
    if (req.user.role === 'student') {
      query.student = req.user.id;
    } else if (req.user.role === 'alumni') {
      query.alumni = req.user.id;
    } else if (['institute_admin', 'super_admin'].includes(req.user.role)) {
      // Admins can see all requests
    } else {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view mentorship requests'
      });
    }

    // Filter by status
    if (status && status !== 'all') {
      query.status = status;
    }

    // Filter by mentorship type
    if (type && type !== 'all') {
      query.mentorshipType = type;
    }

    const options = {
      page: parseInt(page),
      limit: parseInt(limit),
      sort: { [sortBy]: sortOrder === 'desc' ? -1 : 1 },
      populate: [
        {
          path: 'student',
          select: 'email role',
          populate: {
            path: 'profile',
            select: 'firstName lastName profilePicture currentYear branch cgpa'
          }
        },
        {
          path: 'alumni',
          select: 'email role',
          populate: {
            path: 'profile',
            select: 'firstName lastName profilePicture currentCompany currentPosition'
          }
        }
      ]
    };

    const requests = await MentorshipRequest.paginate(query, options);

    // Mark requests as viewed if alumni is viewing
    if (req.user.role === 'alumni') {
      const unviewedRequests = requests.docs.filter(req => !req.viewedByAlumni);
      if (unviewedRequests.length > 0) {
        await Promise.all(
          unviewedRequests.map(request => request.markAsViewed())
        );
      }
    }

    res.json({
      success: true,
      data: {
        requests: requests.docs,
        pagination: {
          currentPage: requests.page,
          totalPages: requests.totalPages,
          totalItems: requests.totalDocs,
          hasNext: requests.hasNextPage,
          hasPrev: requests.hasPrevPage
        }
      }
    });

  } catch (error) {
    console.error('Get mentorship requests error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Get single mentorship request
// @route   GET /api/requests/mentorship/:id
// @access  Private
export const getMentorshipRequest = async (req, res) => {
  try {
    const { id } = req.params;

    const request = await MentorshipRequest.findById(id)
      .populate([
        {
          path: 'student',
          select: 'email role',
          populate: {
            path: 'profile',
            select: 'firstName lastName profilePicture currentYear branch cgpa skills interests'
          }
        },
        {
          path: 'alumni',
          select: 'email role',
          populate: {
            path: 'profile',
            select: 'firstName lastName profilePicture currentCompany currentPosition workExperience skills'
          }
        }
      ]);

    if (!request) {
      return res.status(404).json({
        success: false,
        message: 'Mentorship request not found'
      });
    }

    // Check if user can view this request
    if (request.student._id.toString() !== req.user.id && 
        request.alumni._id.toString() !== req.user.id &&
        !['institute_admin', 'super_admin'].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view this request'
      });
    }

    // Mark as viewed if alumni is viewing for first time
    if (req.user.id === request.alumni._id.toString() && !request.viewedByAlumni) {
      await request.markAsViewed();
    }

    res.json({
      success: true,
      data: request
    });

  } catch (error) {
    console.error('Get mentorship request error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Respond to mentorship request (accept/reject)
// @route   POST /api/requests/mentorship/:id/respond
// @access  Private (Alumni only)
export const respondToMentorshipRequest = async (req, res) => {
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
    const { action, message, mentorshipDetails } = req.body;

    const request = await MentorshipRequest.findById(id)
      .populate([
        {
          path: 'student',
          select: 'email',
          populate: {
            path: 'profile',
            select: 'firstName lastName'
          }
        },
        {
          path: 'alumni',
          select: 'email',
          populate: {
            path: 'profile',
            select: 'firstName lastName'
          }
        }
      ]);

    if (!request) {
      return res.status(404).json({
        success: false,
        message: 'Mentorship request not found'
      });
    }

    // Check if user is the alumni for this request
    if (request.alumni._id.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to respond to this request'
      });
    }

    if (request.status !== 'pending') {
      return res.status(400).json({
        success: false,
        message: 'Request has already been responded to'
      });
    }

    let updatedRequest;

    if (action === 'accept') {
      updatedRequest = await request.acceptRequest({ message }, mentorshipDetails);
      
      // Send acceptance email to student
      try {
        await sendEmail({
          to: request.student.email,
          subject: 'Mentorship Request Accepted!',
          template: 'mentorship-accepted',
          context: {
            studentName: `${request.student.profile.firstName} ${request.student.profile.lastName}`,
            alumniName: `${request.alumni.profile.firstName} ${request.alumni.profile.lastName}`,
            requestTitle: request.title,
            message: message,
            dashboardUrl: `${process.env.CLIENT_URL}/mentorship/dashboard`
          }
        });
      } catch (emailError) {
        console.error('Failed to send acceptance email:', emailError);
      }
    } else if (action === 'reject') {
      updatedRequest = await request.rejectRequest(message);
      
      // Send rejection email to student
      try {
        await sendEmail({
          to: request.student.email,
          subject: 'Mentorship Request Response',
          template: 'mentorship-rejected',
          context: {
            studentName: `${request.student.profile.firstName} ${request.student.profile.lastName}`,
            alumniName: `${request.alumni.profile.firstName} ${request.alumni.profile.lastName}`,
            requestTitle: request.title,
            message: message
          }
        });
      } catch (emailError) {
        console.error('Failed to send rejection email:', emailError);
      }
    } else {
      return res.status(400).json({
        success: false,
        message: 'Invalid action. Must be accept or reject'
      });
    }

    res.json({
      success: true,
      message: `Request ${action}ed successfully`,
      data: updatedRequest
    });

  } catch (error) {
    console.error('Respond to mentorship request error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Add conversation to mentorship request
// @route   POST /api/requests/mentorship/:id/conversation
// @access  Private
export const addConversation = async (req, res) => {
  try {
    const { id } = req.params;
    const { message } = req.body;

    const request = await MentorshipRequest.findById(id);
    if (!request) {
      return res.status(404).json({
        success: false,
        message: 'Mentorship request not found'
      });
    }

    // Check if user is part of this mentorship
    if (request.student.toString() !== req.user.id && 
        request.alumni.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to add conversation to this request'
      });
    }

    await request.addConversation(req.user.id, message);

    res.json({
      success: true,
      message: 'Conversation added successfully'
    });

  } catch (error) {
    console.error('Add conversation error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Complete milestone
// @route   POST /api/requests/mentorship/:id/milestones/:milestoneId/complete
// @access  Private
export const completeMilestone = async (req, res) => {
  try {
    const { id, milestoneId } = req.params;

    const request = await MentorshipRequest.findById(id);
    if (!request) {
      return res.status(404).json({
        success: false,
        message: 'Mentorship request not found'
      });
    }

    // Check if user is part of this mentorship
    if (request.student.toString() !== req.user.id && 
        request.alumni.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to modify milestones for this request'
      });
    }

    if (request.status !== 'accepted') {
      return res.status(400).json({
        success: false,
        message: 'Can only complete milestones for accepted requests'
      });
    }

    await request.completeMilestone(milestoneId);

    res.json({
      success: true,
      message: 'Milestone completed successfully',
      data: {
        progressPercentage: request.progressPercentage
      }
    });

  } catch (error) {
    console.error('Complete milestone error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Server error'
    });
  }
};

// JOB-RELATED ENDPOINTS

// @desc    Create job posting
// @route   POST /api/requests/jobs
// @access  Private (Employers only)
export const createJob = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const jobData = {
      ...req.body,
      employer: req.user.id
    };

    // Get employer profile for company details
    const employerProfile = await Profile.findOne({ user: req.user.id });
    if (employerProfile) {
      if (!jobData.company && employerProfile.companyName) {
        jobData.company = {
          name: employerProfile.companyName,
          website: employerProfile.companyWebsite,
          industry: employerProfile.industry,
          size: employerProfile.companySize
        };
      }
    }

    const job = await Job.create(jobData);

    await job.populate([
      {
        path: 'employer',
        select: 'role',
        populate: {
          path: 'profile',
          select: 'firstName lastName companyName'
        }
      }
    ]);

    res.status(201).json({
      success: true,
      message: 'Job posted successfully',
      data: job
    });

  } catch (error) {
    console.error('Create job error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Get all jobs
// @route   GET /api/requests/jobs
// @access  Private
export const getJobs = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 12,
      jobType,
      workMode,
      experienceLevel,
      location,
      skills,
      search,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    // Build query
    const query = { status: 'active' };

    // Filter by job criteria
    if (jobType && jobType !== 'all') {
      query.jobType = jobType;
    }
    
    if (workMode && workMode !== 'all') {
      query.workMode = workMode;
    }
    
    if (experienceLevel && experienceLevel !== 'all') {
      query.experienceLevel = experienceLevel;
    }

    if (location) {
      query['location.city'] = { $regex: location, $options: 'i' };
    }

    if (skills) {
      const skillsArray = skills.split(',').map(skill => skill.trim());
      query.requiredSkills = { $in: skillsArray };
    }

    // Search functionality
    if (search) {
      query.$text = { $search: search };
    }

    const options = {
      page: parseInt(page),
      limit: parseInt(limit),
      sort: { [sortBy]: sortOrder === 'desc' ? -1 : 1 },
      populate: [
        {
          path: 'employer',
          select: 'role',
          populate: {
            path: 'profile',
            select: 'firstName lastName companyName profilePicture'
          }
        }
      ]
    };

    const jobs = await Job.paginate(query, options);

    // Add user application status
    const jobsWithUserData = jobs.docs.map(job => ({
      ...job.toObject(),
      hasApplied: job.hasUserApplied(req.user.id),
      applicationsCount: job.applicationsCount
    }));

    res.json({
      success: true,
      data: {
        jobs: jobsWithUserData,
        pagination: {
          currentPage: jobs.page,
          totalPages: jobs.totalPages,
          totalItems: jobs.totalDocs,
          hasNext: jobs.hasNextPage,
          hasPrev: jobs.hasPrevPage
        }
      }
    });

  } catch (error) {
    console.error('Get jobs error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Get single job
// @route   GET /api/requests/jobs/:id
// @access  Private
export const getJob = async (req, res) => {
  try {
    const { id } = req.params;

    const job = await Job.findById(id)
      .populate([
        {
          path: 'employer',
          select: 'role email',
          populate: {
            path: 'profile',
            select: 'firstName lastName companyName companyWebsite companyDescription profilePicture'
          }
        }
      ]);

    if (!job || job.status !== 'active') {
      return res.status(404).json({
        success: false,
        message: 'Job not found'
      });
    }

    // Increment view count
    job.viewCount += 1;
    await job.save();

    res.json({
      success: true,
      data: {
        ...job.toObject(),
        hasApplied: job.hasUserApplied(req.user.id),
        applicationsCount: job.applicationsCount
      }
    });

  } catch (error) {
    console.error('Get job error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Apply for job
// @route   POST /api/requests/jobs/:id/apply
// @access  Private
export const applyForJob = async (req, res) => {
  try {
    const { id } = req.params;
    const { coverLetter, resume, additionalDocuments } = req.body;

    const job = await Job.findById(id);
    if (!job || job.status !== 'active') {
      return res.status(404).json({
        success: false,
        message: 'Job not found or not accepting applications'
      });
    }

    try {
      await job.applyForJob(req.user.id, {
        coverLetter,
        resume,
        additionalDocuments: additionalDocuments || []
      });

      // Send confirmation email to applicant
      const userProfile = await Profile.findOne({ user: req.user.id });
      if (userProfile) {
        try {
          await sendEmail({
            to: req.user.email,
            subject: `Application Submitted: ${job.title}`,
            template: 'job-application',
            context: {
              userName: `${userProfile.firstName} ${userProfile.lastName}`,
              jobTitle: job.title,
              companyName: job.company?.name || job.employer.profile?.companyName
            }
          });
        } catch (emailError) {
          console.error('Failed to send application confirmation email:', emailError);
        }
      }

      res.json({
        success: true,
        message: 'Application submitted successfully',
        data: {
          hasApplied: true,
          applicationsCount: job.applicationsCount + 1
        }
      });

    } catch (appError) {
      res.status(400).json({
        success: false,
        message: appError.message
      });
    }

  } catch (error) {
    console.error('Apply for job error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Get job applications (for employers)
// @route   GET /api/requests/jobs/:id/applications
// @access  Private (Employer only)
export const getJobApplications = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, page = 1, limit = 20 } = req.query;

    const job = await Job.findById(id);
    if (!job) {
      return res.status(404).json({
        success: false,
        message: 'Job not found'
      });
    }

    // Check if user is the employer
    if (job.employer.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view applications for this job'
      });
    }

    // Filter applications by status if provided
    let applications = job.applications;
    if (status && status !== 'all') {
      applications = applications.filter(app => app.status === status);
    }

    // Populate applicant data
    await job.populate({
      path: 'applications.applicant',
      select: 'email role',
      populate: {
        path: 'profile',
        select: 'firstName lastName profilePicture currentYear branch cgpa skills workExperience'
      }
    });

    // Pagination
    const startIndex = (parseInt(page) - 1) * parseInt(limit);
    const endIndex = startIndex + parseInt(limit);
    const paginatedApplications = applications.slice(startIndex, endIndex);

    res.json({
      success: true,
      data: {
        applications: paginatedApplications,
        pagination: {
          currentPage: parseInt(page),
          totalItems: applications.length,
          totalPages: Math.ceil(applications.length / parseInt(limit)),
          hasNext: endIndex < applications.length,
          hasPrev: parseInt(page) > 1
        }
      }
    });

  } catch (error) {
    console.error('Get job applications error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Update application status
// @route   PATCH /api/requests/jobs/:jobId/applications/:applicationId
// @access  Private (Employer only)
export const updateApplicationStatus = async (req, res) => {
  try {
    const { jobId, applicationId } = req.params;
    const { status, feedback, notes } = req.body;

    const job = await Job.findById(jobId)
      .populate({
        path: 'applications.applicant',
        select: 'email',
        populate: {
          path: 'profile',
          select: 'firstName lastName'
        }
      });

    if (!job) {
      return res.status(404).json({
        success: false,
        message: 'Job not found'
      });
    }

    // Check if user is the employer
    if (job.employer.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update applications for this job'
      });
    }

    try {
      await job.updateApplicationStatus(applicationId, status, feedback, notes);

      // Send notification email to applicant based on status
      const application = job.applications.id(applicationId);
      if (application && ['shortlisted', 'interviewed', 'offered', 'rejected', 'hired'].includes(status)) {
        try {
          await sendEmail({
            to: application.applicant.email,
            subject: `Application Update: ${job.title}`,
            template: 'application-status-update',
            context: {
              applicantName: `${application.applicant.profile.firstName} ${application.applicant.profile.lastName}`,
              jobTitle: job.title,
              status: status,
              feedback: feedback
            }
          });
        } catch (emailError) {
          console.error('Failed to send application status email:', emailError);
        }
      }

      res.json({
        success: true,
        message: 'Application status updated successfully',
        data: {
          applicationId,
          status,
          updatedAt: new Date()
        }
      });

    } catch (updateError) {
      res.status(400).json({
        success: false,
        message: updateError.message
      });
    }

  } catch (error) {
    console.error('Update application status error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};