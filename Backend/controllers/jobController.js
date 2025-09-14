import { validationResult } from 'express-validator';
import Job from '../models/Job.js';
import User from '../models/User.js';

// Helper function to build the Mongoose query for fetching jobs
const buildJobsQuery = (req) => {
    const {
        status, jobType, workMode, experienceLevel, category,
        search, location, skills, minExp, maxExp, isRemote, mine
    } = req.query;

    const query = {};
    const andConditions = [];

    if (mine === 'true' && req.user) {
        query.employer = req.user.id;
        if (status && status !== 'all') {
            query.status = status;
        }
    } else {
        query.status = 'active';
        andConditions.push({
            $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gte: new Date() } }]
        });
        andConditions.push({
            $or: [{ applicationDeadline: { $exists: false } }, { applicationDeadline: { $gte: new Date() } }]
        });
    }

    if (jobType && jobType !== 'all') andConditions.push({ jobType });
    if (workMode && workMode !== 'all') andConditions.push({ workMode });
    if (experienceLevel && experienceLevel !== 'all') andConditions.push({ experienceLevel });
    if (category && category !== 'all') andConditions.push({ category });
    if (typeof isRemote !== 'undefined') andConditions.push({ 'location.isRemote': isRemote === 'true' });

    if (location) {
        const locRegex = { $regex: location, $options: 'i' };
        andConditions.push({
            $or: [{ 'location.city': locRegex }, { 'location.state': locRegex }, { 'location.country': locRegex }]
        });
    }

    const expConditions = {};
    if (minExp) expConditions.$gte = Number(minExp);
    if (maxExp) expConditions.$lte = Number(maxExp);
    if (Object.keys(expConditions).length > 0) {
        andConditions.push({
            $or: [
                { minimumExperience: expConditions },
                { maximumExperience: expConditions }
            ]
        });
    }
    
    if (skills) {
        const skillList = String(skills).split(',').map(s => s.trim()).filter(Boolean);
        if (skillList.length > 0) {
            const skillRegexList = skillList.map(skill => new RegExp(skill, 'i'));
            andConditions.push({
                $or: [{ requiredSkills: { $in: skillRegexList } }, { preferredSkills: { $in: skillRegexList } }]
            });
        }
    }

    if (search) {
        const searchRegex = { $regex: search, $options: 'i' };
        andConditions.push({
            $or: [{ title: searchRegex }, { description: searchRegex }, { 'company.name': searchRegex }]
        });
    }
    
    if (andConditions.length > 0) {
        query.$and = (query.$and || []).concat(andConditions);
    }

    return query;
};

// @desc    Get jobs with filters/pagination
// @route   GET /api/jobs
// @access  Public / Private
export const getJobs = async (req, res) => {
    try {
        const { page = 1, limit = 12, sortBy = 'createdAt', sortOrder = 'desc' } = req.query;

        const query = buildJobsQuery(req);
        const sortOption = { [sortBy]: sortOrder === 'desc' ? -1 : 1 };
        
        const jobs = await Job.paginate(query, {
            page: parseInt(page),
            limit: parseInt(limit),
            sort: sortOption,
            populate: { path: 'employer', select: 'profile', populate: { path: 'profile', select: 'companyName profilePicture' } }
        });

        const jobsWithFlags = jobs.docs.map(doc => ({
            ...doc.toObject(),
            hasApplied: req.user ? doc.hasUserApplied(req.user.id) : false
        }));

        res.json({
            success: true,
            data: {
                jobs: jobsWithFlags,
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
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Get a single job by ID
// @route   GET /api/jobs/:id
// @access  Public / Private
export const getJob = async (req, res) => {
    try {
        const job = await Job.findById(req.params.id)
            .populate({ path: 'employer', select: 'profile', populate: { path: 'profile' } });

        if (!job) {
            return res.status(404).json({ success: false, message: 'Job not found' });
        }
        
        const isOwner = req.user && job.employer && job.employer._id.toString() === req.user.id;
        const isAdmin = req.user && ['institute_admin', 'super_admin'].includes(req.user.role);

        if (job.status !== 'active' && !isOwner && !isAdmin) {
            return res.status(403).json({ success: false, message: 'Not authorized to view this job' });
        }

        if (!isOwner) {
            job.viewCount += 1;
            await job.save({ validateBeforeSave: false });
        }

        res.json({
            success: true,
            data: { ...job.toObject(), hasApplied: req.user ? job.hasUserApplied(req.user.id) : false }
        });
    } catch (error) {
        console.error('Get job error:', error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Create a job
// @route   POST /api/jobs
// @access  Private (Employer/Admin)
export const createJob = async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: 'Validation failed', errors: errors.array() });
    }

    try {
        const job = await Job.create({ ...req.body, employer: req.user.id });
        res.status(201).json({ success: true, message: 'Job created successfully', data: job });
    } catch (error) {
        console.error('Create job error:', error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Update a job
// @route   PUT /api/jobs/:id
// @access  Private (Employer/Admin)
export const updateJob = async (req, res) => {
    try {
        let job = await Job.findById(req.params.id);
        if (!job) return res.status(404).json({ success: false, message: 'Job not found' });
        
        if (job.employer.toString() !== req.user.id && !['institute_admin', 'super_admin'].includes(req.user.role)) {
            return res.status(403).json({ success: false, message: 'Not authorized' });
        }

        job = await Job.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
        res.json({ success: true, message: 'Job updated successfully', data: job });
    } catch (error) {
        console.error('Update job error:', error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Delete (cancel) a job
// @route   DELETE /api/jobs/:id
// @access  Private (Employer/Admin)
export const deleteJob = async (req, res) => {
    try {
        let job = await Job.findById(req.params.id);
        if (!job) return res.status(404).json({ success: false, message: 'Job not found' });

        if (job.employer.toString() !== req.user.id && !['institute_admin', 'super_admin'].includes(req.user.role)) {
            return res.status(403).json({ success: false, message: 'Not authorized' });
        }

        job.status = 'cancelled';
        await job.save();
        res.json({ success: true, message: 'Job cancelled successfully' });
    } catch (error) {
        console.error('Delete job error:', error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Apply for a job
// @route   POST /api/jobs/:id/apply
// @access  Private (Student/Alumni)
export const applyForJob = async (req, res) => {
    try {
        const job = await Job.findById(req.params.id);
        if (!job) return res.status(404).json({ success: false, message: 'Job not found' });

        await job.applyForJob(req.user.id, req.body);
        res.json({ success: true, message: 'Applied successfully' });
    } catch (error) {
        console.error('Apply for job error:', error);
        res.status(400).json({ success: false, message: error.message });
    }
};

// @desc    Get applications for a specific job
// @route   GET /api/jobs/:jobId/applications
// @access  Private (Employer/Admin)
export const getJobApplications = async (req, res) => {
    try {
        const { jobId } = req.params;
        const job = await Job.findById(jobId).populate({
            path: 'applications.applicant',
            select: 'profile',
            populate: { path: 'profile', select: 'firstName lastName profilePicture' }
        });

        if (!job) return res.status(404).json({ success: false, message: 'Job not found' });

        if (job.employer.toString() !== req.user.id && !['institute_admin', 'super_admin'].includes(req.user.role)) {
            return res.status(403).json({ success: false, message: 'Not authorized' });
        }
        
        res.json({ success: true, data: { applications: job.applications } });
    } catch (error) {
        console.error('Get applications error:', error);
        res.status(500).json({ success: false, message: 'Server Error' });
    }
};

// @desc    Update an application's status
// @route   PATCH /api/jobs/:jobId/applications/:applicationId
// @access  Private (Employer/Admin)
export const updateApplicationStatus = async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
    }

    try {
        const { jobId, applicationId } = req.params;
        const { status, feedback, notes } = req.body;
        
        const job = await Job.findById(jobId);
        if (!job) return res.status(404).json({ success: false, message: 'Job not found' });

        if (job.employer.toString() !== req.user.id && !['institute_admin', 'super_admin'].includes(req.user.role)) {
            return res.status(403).json({ success: false, message: 'Not authorized' });
        }

        await job.updateApplicationStatus(applicationId, status, feedback, notes);
        const updatedApplication = job.applications.id(applicationId);

        res.json({ success: true, message: 'Application status updated', data: updatedApplication });
    } catch (error) {
        console.error('Update application status error:', error);
        res.status(400).json({ success: false, message: error.message });
    }
};