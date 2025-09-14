import mongoose from 'mongoose';
import mongoosePaginate from 'mongoose-paginate-v2';

const eventSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 200
  },
  description: {
    type: String,
    required: true,
    maxlength: 2000
  },
  organizer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  
  // Event details
  eventType: {
    type: String,
    enum: ['workshop', 'seminar', 'networking', 'reunion', 'job_fair', 'cultural', 'sports', 'conference', 'webinar', 'other'],
    required: true
  },
  category: {
    type: String,
    enum: ['academic', 'professional', 'social', 'cultural', 'sports', 'alumni', 'career'],
    required: true
  },
  
  // Date and time
  startDate: {
    type: Date,
    required: true
  },
  endDate: {
    type: Date,
    required: true
  },
  timezone: {
    type: String,
    default: 'Asia/Kolkata'
  },
  
  // Location
  venue: {
    type: String,
    required: true
  },
  address: {
    street: String,
    city: String,
    state: String,
    country: String,
    pincode: String
  },
  isOnline: {
    type: Boolean,
    default: false
  },
  meetingLink: {
    type: String,
    validate: {
      validator: function(v) {
        return !this.isOnline || (this.isOnline && v);
      },
      message: 'Meeting link is required for online events'
    }
  },
  
  // Registration
  registrationRequired: {
    type: Boolean,
    default: true
  },
  registrationDeadline: {
    type: Date
  },
  maxAttendees: {
    type: Number,
    min: 1
  },
  registrationFee: {
    type: Number,
    default: 0
  },
  
  // Visibility and permissions
  visibility: {
    type: String,
    enum: ['public', 'alumni_only', 'students_only', 'faculty_only', 'private'],
    default: 'public'
  },
  targetAudience: [{
    type: String,
    enum: ['students', 'alumni', 'faculty', 'employers', 'all']
  }],
  
  // Event content
  bannerImage: {
    url: String,
    publicId: String
  },
  gallery: [{
    url: String,
    publicId: String,
    caption: String
  }],
  agenda: [{
    time: String,
    title: String,
    description: String,
    speaker: String
  }],
  speakers: [{
    name: String,
    designation: String,
    company: String,
    bio: String,
    profileImage: String,
    socialLinks: {
      linkedin: String,
      twitter: String
    }
  }],
  
  // Attendees
  attendees: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    registeredAt: {
      type: Date,
      default: Date.now
    },
    status: {
      type: String,
      enum: ['registered', 'attended', 'cancelled', 'no_show'],
      default: 'registered'
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'refunded'],
      default: 'pending'
    }
  }],
  
  // Event status
  status: {
    type: String,
    enum: ['draft', 'published', 'ongoing', 'completed', 'cancelled'],
    default: 'draft'
  },
  
  // Additional features
  tags: [String],
  prerequisites: [String],
  whatToExpect: [String],
  contactEmail: {
    type: String,
    lowercase: true
  },
  contactPhone: {
    type: String
  },
  
  // Analytics
  viewCount: {
    type: Number,
    default: 0
  },
  
  // Feedback and ratings
  feedback: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    rating: {
      type: Number,
      min: 1,
      max: 5
    },
    comment: String,
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],
  
  // Reminders
  reminders: [{
    type: {
      type: String,
      enum: ['email', 'push']
    },
    sentAt: Date,
    recipientCount: Number
  }],
  
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Enable virtuals in JSON/Object output
eventSchema.set('toJSON', { virtuals: true });
eventSchema.set('toObject', { virtuals: true });

// Pagination plugin
eventSchema.plugin(mongoosePaginate);

// Virtual for attendees count
eventSchema.virtual('attendeesCount').get(function() {
  return this.attendees.filter(a => a.status === 'registered' || a.status === 'attended').length;
});

// Virtual for available spots
eventSchema.virtual('availableSpots').get(function() {
  if (!this.maxAttendees) return null;
  return this.maxAttendees - this.attendeesCount;
});

// Virtual for average rating
eventSchema.virtual('averageRating').get(function() {
  if (this.feedback.length === 0) return 0;
  const totalRating = this.feedback.reduce((sum, f) => sum + f.rating, 0);
  return (totalRating / this.feedback.length).toFixed(1);
});

// Method to check if user is registered
eventSchema.methods.isUserRegistered = function(userId) {
  return this.attendees.some(attendee => 
    attendee.user.toString() === userId.toString() && 
    (attendee.status === 'registered' || attendee.status === 'attended')
  );
};

// Method to register user
eventSchema.methods.registerUser = function(userId) {
  if (this.isUserRegistered(userId)) {
    throw new Error('User already registered');
  }
  
  if (this.maxAttendees && this.attendeesCount >= this.maxAttendees) {
    throw new Error('Event is full');
  }
  
  if (this.registrationDeadline && new Date() > this.registrationDeadline) {
    throw new Error('Registration deadline passed');
  }
  
  this.attendees.push({ user: userId });
  return this.save();
};

// Method to cancel registration
eventSchema.methods.cancelRegistration = function(userId) {
  const attendeeIndex = this.attendees.findIndex(attendee => 
    attendee.user.toString() === userId.toString()
  );
  
  if (attendeeIndex === -1) {
    throw new Error('User not registered');
  }
  
  this.attendees[attendeeIndex].status = 'cancelled';
  return this.save();
};

// Update updatedAt before saving
eventSchema.pre('save', function(next) {
  this.updatedAt = new Date();
  next();
});

// Validation for end date
eventSchema.pre('save', function(next) {
  if (this.endDate <= this.startDate) {
    next(new Error('End date must be after start date'));
  }
  next();
});

// Indexes for better performance
eventSchema.index({ organizer: 1 });
eventSchema.index({ startDate: 1 });
eventSchema.index({ status: 1 });
eventSchema.index({ visibility: 1 });
eventSchema.index({ eventType: 1 });
eventSchema.index({ category: 1 });
eventSchema.index({ tags: 1 });
eventSchema.index({ 'attendees.user': 1 });

export default mongoose.model('Event', eventSchema);