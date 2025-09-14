import { validationResult } from 'express-validator';
import Event from '../models/Event.js';
import User from '../models/User.js';
import Profile from '../models/Profile.js';
import { checkContentVisibility } from '../middleware/roles.js';
import { sendEmail } from '../utils/notifier.js';

// @desc    Get all events
// @route   GET /api/events
// @access  Private
export const getEvents = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 12,
      status = 'published',
      eventType,
      category,
      search,
      upcoming = 'true',
      sortBy = 'startDate',
      sortOrder = 'asc'
    } = req.query;

    // Build query
    const query = { status };

    // Filter by event type and category
    if (eventType && eventType !== 'all') {
      query.eventType = eventType;
    }
    
    if (category && category !== 'all') {
      query.category = category;
    }

    // Search functionality
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { venue: { $regex: search, $options: 'i' } }
      ];
    }

    // Filter upcoming/past events
    if (upcoming === 'true') {
      query.startDate = { $gte: new Date() };
    } else if (upcoming === 'false') {
      query.endDate = { $lt: new Date() };
    }

    // Apply visibility filters based on user role
    const visibilityFilter = [];
    
    if (req.user.role === 'student') {
      visibilityFilter.push('public', 'students_only');
    } else if (req.user.role === 'alumni') {
      visibilityFilter.push('public', 'alumni_only');
    } else if (req.user.role === 'faculty') {
      visibilityFilter.push('public', 'alumni_only', 'students_only', 'faculty_only');
    } else if (['institute_admin', 'super_admin'].includes(req.user.role)) {
      // Admins can see all events
      visibilityFilter.push('public', 'alumni_only', 'students_only', 'faculty_only', 'private');
    }

    if (visibilityFilter.length > 0) {
      query.visibility = { $in: visibilityFilter };
    }

    const options = {
      page: parseInt(page),
      limit: parseInt(limit),
      sort: { [sortBy]: sortOrder === 'desc' ? -1 : 1 },
      populate: [
        {
          path: 'organizer',
          select: 'role',
          populate: {
            path: 'profile',
            select: 'firstName lastName profilePicture'
          }
        }
      ]
    };

    const events = await Event.paginate(query, options);

    // Add user registration status and attendance count
    const eventsWithUserData = events.docs.map(event => ({
      ...event.toObject(),
      isRegistered: event.isUserRegistered(req.user.id),
      attendeesCount: event.attendeesCount,
      availableSpots: event.availableSpots
    }));

    res.json({
      success: true,
      data: {
        events: eventsWithUserData,
        pagination: {
          currentPage: events.page,
          totalPages: events.totalPages,
          totalItems: events.totalDocs,
          hasNext: events.hasNextPage,
          hasPrev: events.hasPrevPage
        }
      }
    });

  } catch (error) {
    console.error('Get events error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Get single event
// @route   GET /api/events/:id
// @access  Private
export const getEvent = async (req, res) => {
  try {
    const { id } = req.params;

    const event = await Event.findById(id)
      .populate([
        {
          path: 'organizer',
          select: 'role',
          populate: {
            path: 'profile',
            select: 'firstName lastName profilePicture contactEmail contactPhone'
          }
        },
        {
          path: 'attendees.user',
          select: 'role',
          populate: {
            path: 'profile',
            select: 'firstName lastName profilePicture currentCompany graduationYear'
          }
        }
      ]);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found'
      });
    }

    // Check if user can view this event
    const hasAccess = checkContentVisibility(event, req.user.role);
    if (!hasAccess) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view this event'
      });
    }

    // Increment view count
    event.viewCount += 1;
    await event.save();

    // Filter attendees based on privacy settings (only show confirmed attendees)
    const filteredAttendees = event.attendees
      .filter(attendee => attendee.status === 'registered' || attendee.status === 'attended')
      .map(attendee => ({
        user: attendee.user,
        registeredAt: attendee.registeredAt,
        status: attendee.status
      }));

    res.json({
      success: true,
      data: {
        ...event.toObject(),
        attendees: filteredAttendees,
        isRegistered: event.isUserRegistered(req.user.id),
        attendeesCount: event.attendeesCount,
        availableSpots: event.availableSpots,
        averageRating: event.averageRating
      }
    });

  } catch (error) {
    console.error('Get event error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Create new event
// @route   POST /api/events
// @access  Private (Institute Admin, Super Admin)
export const createEvent = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const eventData = {
      ...req.body,
      organizer: req.user.id
    };

    // Validate dates
    if (new Date(eventData.endDate) <= new Date(eventData.startDate)) {
      return res.status(400).json({
        success: false,
        message: 'End date must be after start date'
      });
    }

    if (eventData.registrationDeadline && 
        new Date(eventData.registrationDeadline) >= new Date(eventData.startDate)) {
      return res.status(400).json({
        success: false,
        message: 'Registration deadline must be before event start date'
      });
    }

    const event = await Event.create(eventData);

    await event.populate([
      {
        path: 'organizer',
        select: 'role',
        populate: {
          path: 'profile',
          select: 'firstName lastName profilePicture'
        }
      }
    ]);

    res.status(201).json({
      success: true,
      message: 'Event created successfully',
      data: event
    });

  } catch (error) {
    console.error('Create event error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Update event
// @route   PUT /api/events/:id
// @access  Private (Event Organizer, Institute Admin, Super Admin)
export const updateEvent = async (req, res) => {
  try {
    const { id } = req.params;
    
    const event = await Event.findById(id);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found'
      });
    }

    // Check if user can update this event
    if (event.organizer.toString() !== req.user.id && 
        !['institute_admin', 'super_admin'].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this event'
      });
    }

    const updateData = req.body;
    
    // Validate dates if being updated
    if (updateData.endDate && updateData.startDate) {
      if (new Date(updateData.endDate) <= new Date(updateData.startDate)) {
        return res.status(400).json({
          success: false,
          message: 'End date must be after start date'
        });
      }
    }

    // Update event
    const updatedEvent = await Event.findByIdAndUpdate(
      id,
      updateData,
      { new: true, runValidators: true }
    ).populate([
      {
        path: 'organizer',
        select: 'role',
        populate: {
          path: 'profile',
          select: 'firstName lastName profilePicture'
        }
      }
    ]);

    // Notify attendees of major changes (optional)
    if (updateData.startDate || updateData.venue || updateData.status === 'cancelled') {
      // Send notification emails to registered attendees
      const attendeeEmails = await User.find({
        _id: { $in: updatedEvent.attendees.map(a => a.user) }
      }).select('email');

      // Implementation for sending emails would go here
    }

    res.json({
      success: true,
      message: 'Event updated successfully',
      data: updatedEvent
    });

  } catch (error) {
    console.error('Update event error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Delete event
// @route   DELETE /api/events/:id
// @access  Private (Event Organizer, Institute Admin, Super Admin)
export const deleteEvent = async (req, res) => {
  try {
    const { id } = req.params;

    const event = await Event.findById(id);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found'
      });
    }

    // Check if user can delete this event
    if (event.organizer.toString() !== req.user.id && 
        !['institute_admin', 'super_admin'].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this event'
      });
    }

    // Soft delete - change status to cancelled
    event.status = 'cancelled';
    await event.save();

    res.json({
      success: true,
      message: 'Event cancelled successfully'
    });

  } catch (error) {
    console.error('Delete event error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Register for event
// @route   POST /api/events/:id/register
// @access  Private
export const registerForEvent = async (req, res) => {
  try {
    const { id } = req.params;

    const event = await Event.findById(id);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found'
      });
    }

    if (event.status !== 'published') {
      return res.status(400).json({
        success: false,
        message: 'Event is not open for registration'
      });
    }

    // Check if user can register for this event
    const hasAccess = checkContentVisibility(event, req.user.role);
    if (!hasAccess) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to register for this event'
      });
    }

    try {
      await event.registerUser(req.user.id);

      // Send confirmation email
      const userProfile = await Profile.findOne({ user: req.user.id });
      if (userProfile) {
        try {
          await sendEmail({
            to: req.user.email,
            subject: `Registration Confirmed: ${event.title}`,
            template: 'event-registration',
            context: {
              userName: `${userProfile.firstName} ${userProfile.lastName}`,
              eventTitle: event.title,
              eventDate: event.startDate,
              eventVenue: event.venue
            }
          });
        } catch (emailError) {
          console.error('Failed to send confirmation email:', emailError);
        }
      }

      res.json({
        success: true,
        message: 'Successfully registered for event',
        data: {
          isRegistered: true,
          attendeesCount: event.attendeesCount + 1
        }
      });

    } catch (regError) {
      res.status(400).json({
        success: false,
        message: regError.message
      });
    }

  } catch (error) {
    console.error('Register for event error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Cancel event registration
// @route   DELETE /api/events/:id/register
// @access  Private
export const cancelRegistration = async (req, res) => {
  try {
    const { id } = req.params;

    const event = await Event.findById(id);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found'
      });
    }

    try {
      await event.cancelRegistration(req.user.id);

      res.json({
        success: true,
        message: 'Registration cancelled successfully',
        data: {
          isRegistered: false,
          attendeesCount: Math.max(0, event.attendeesCount - 1)
        }
      });

    } catch (cancelError) {
      res.status(400).json({
        success: false,
        message: cancelError.message
      });
    }

  } catch (error) {
    console.error('Cancel registration error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Add event feedback
// @route   POST /api/events/:id/feedback
// @access  Private
export const addFeedback = async (req, res) => {
  try {
    const { id } = req.params;
    const { rating, comment } = req.body;

    const event = await Event.findById(id);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found'
      });
    }

    // Check if event has ended
    if (new Date() < event.endDate) {
      return res.status(400).json({
        success: false,
        message: 'Cannot provide feedback for ongoing events'
      });
    }

    // Check if user attended the event
    const attendance = event.attendees.find(
      attendee => attendee.user.toString() === req.user.id && 
      (attendee.status === 'attended' || attendee.status === 'registered')
    );

    if (!attendance) {
      return res.status(403).json({
        success: false,
        message: 'Only attendees can provide feedback'
      });
    }

    // Check if user already provided feedback
    const existingFeedback = event.feedback.find(
      fb => fb.user.toString() === req.user.id
    );

    if (existingFeedback) {
      // Update existing feedback
      existingFeedback.rating = rating;
      existingFeedback.comment = comment;
      existingFeedback.createdAt = new Date();
    } else {
      // Add new feedback
      event.feedback.push({
        user: req.user.id,
        rating,
        comment
      });
    }

    await event.save();

    res.json({
      success: true,
      message: 'Feedback submitted successfully',
      data: {
        averageRating: event.averageRating,
        feedbackCount: event.feedback.length
      }
    });

  } catch (error) {
    console.error('Add feedback error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// @desc    Get event statistics (for organizers/admins)
// @route   GET /api/events/:id/stats
// @access  Private
export const getEventStats = async (req, res) => {
  try {
    const { id } = req.params;

    const event = await Event.findById(id);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found'
      });
    }

    // Check if user can view stats
    if (event.organizer.toString() !== req.user.id && 
        !['institute_admin', 'super_admin'].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view event statistics'
      });
    }

    // Calculate statistics
    const stats = {
      totalRegistrations: event.attendees.length,
      confirmedAttendees: event.attendees.filter(a => a.status === 'registered').length,
      actualAttendees: event.attendees.filter(a => a.status === 'attended').length,
      noShows: event.attendees.filter(a => a.status === 'no_show').length,
      cancellations: event.attendees.filter(a => a.status === 'cancelled').length,
      viewCount: event.viewCount,
      averageRating: event.averageRating,
      feedbackCount: event.feedback.length,
      registrationRate: event.maxAttendees ? 
        ((event.attendees.length / event.maxAttendees) * 100).toFixed(1) + '%' : 'No limit'
    };

    res.json({
      success: true,
      data: stats
    });

  } catch (error) {
    console.error('Get event stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};