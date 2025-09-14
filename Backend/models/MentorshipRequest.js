import mongoose from 'mongoose';
import mongoosePaginate from 'mongoose-paginate-v2';

const mentorshipRequestSchema = new mongoose.Schema({
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  alumni: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  
  // Request details
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 200
  },
  message: {
    type: String,
    required: true,
    maxlength: 1000
  },
  
  // Mentorship specifics
  mentorshipType: {
    type: String,
    enum: ['career_guidance', 'technical_skills', 'interview_prep', 'project_guidance', 'industry_insights', 'general', 'other'],
    required: true
  },
  duration: {
    type: String,
    enum: ['one_time', '1_month', '3_months', '6_months', 'ongoing'],
    required: true
  },
  preferredMode: {
    type: String,
    enum: ['online', 'offline', 'both'],
    default: 'online'
  },
  
  // Student background
  currentYear: Number,
  branch: String,
  cgpa: Number,
  interests: [String],
  skills: [String],
  careerGoals: String,
  previousExperience: String,
  
  // Specific requirements
  specificAreas: [String], // Areas where student needs guidance
  timeCommitment: {
    type: String,
    enum: ['1-2_hours_week', '3-5_hours_week', '5+_hours_week', 'flexible']
  },
  urgency: {
    type: String,
    enum: ['low', 'medium', 'high'],
    default: 'medium'
  },
  
  // Request status
  status: {
    type: String,
    enum: ['pending', 'accepted', 'rejected', 'expired', 'cancelled', 'completed'],
    default: 'pending'
  },
  
  // Response from alumni
  alumniResponse: {
    message: String,
    respondedAt: Date,
    conditions: String, // Any conditions or requirements from alumni
    suggestedSchedule: String
  },
  
  // If accepted, mentorship details
  mentorshipDetails: {
    startDate: Date,
    endDate: Date,
    meetingSchedule: String,
    communicationMethod: {
      type: String,
      enum: ['email', 'phone', 'video_call', 'in_person', 'chat']
    },
    goals: [String],
    milestones: [{
      title: String,
      description: String,
      targetDate: Date,
      status: {
        type: String,
        enum: ['pending', 'in_progress', 'completed'],
        default: 'pending'
      },
      completedAt: Date
    }]
  },
  
  // Communication history
  conversations: [{
    from: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    message: String,
    timestamp: {
      type: Date,
      default: Date.now
    },
    isRead: {
      type: Boolean,
      default: false
    }
  }],
  
  // Feedback and ratings (after completion)
  feedback: {
    studentFeedback: {
      rating: {
        type: Number,
        min: 1,
        max: 5
      },
      comment: String,
      skills_improved: [String],
      goals_achieved: [String],
      wouldRecommend: Boolean,
      submittedAt: Date
    },
    alumniFeedback: {
      rating: {
        type: Number,
        min: 1,
        max: 5
      },
      comment: String,
      studentEngagement: {
        type: String,
        enum: ['excellent', 'good', 'average', 'poor']
      },
      goalsAchieved: Boolean,
      wouldMentorAgain: Boolean,
      submittedAt: Date
    }
  },
  
  // Tracking
  viewedByAlumni: {
    type: Boolean,
    default: false
  },
  viewedAt: Date,
  
  // Auto-expiry
  expiresAt: {
    type: Date,
    default: function() {
      return new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days from now
    }
  },
  
  // Priority (for alumni to sort requests)
  priority: {
    type: Number,
    default: 0
  },
  
  // Tags for categorization
  tags: [String],
  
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
mentorshipRequestSchema.set('toJSON', { virtuals: true });
mentorshipRequestSchema.set('toObject', { virtuals: true });

// Pagination plugin
mentorshipRequestSchema.plugin(mongoosePaginate);

// Virtual for request age in days
mentorshipRequestSchema.virtual('ageInDays').get(function() {
  return Math.floor((new Date() - this.createdAt) / (1000 * 60 * 60 * 24));
});

// Virtual for mentorship progress percentage
mentorshipRequestSchema.virtual('progressPercentage').get(function() {
  if (!this.mentorshipDetails.milestones || this.mentorshipDetails.milestones.length === 0) {
    return 0;
  }
  
  const completedMilestones = this.mentorshipDetails.milestones.filter(m => m.status === 'completed').length;
  return Math.round((completedMilestones / this.mentorshipDetails.milestones.length) * 100);
});

// Method to accept mentorship request
mentorshipRequestSchema.methods.acceptRequest = function(alumniResponse, mentorshipDetails) {
  this.status = 'accepted';
  this.alumniResponse = {
    ...alumniResponse,
    respondedAt: new Date()
  };
  if (mentorshipDetails) {
    this.mentorshipDetails = mentorshipDetails;
  }
  this.updatedAt = new Date();
  return this.save();
};

// Method to reject mentorship request
mentorshipRequestSchema.methods.rejectRequest = function(message) {
  this.status = 'rejected';
  this.alumniResponse = {
    message,
    respondedAt: new Date()
  };
  this.updatedAt = new Date();
  return this.save();
};

// Method to add conversation
mentorshipRequestSchema.methods.addConversation = function(from, message) {
  this.conversations.push({
    from,
    message,
    timestamp: new Date()
  });
  this.updatedAt = new Date();
  return this.save();
};

// Method to complete milestone
mentorshipRequestSchema.methods.completeMilestone = function(milestoneId) {
  const milestone = this.mentorshipDetails.milestones.id(milestoneId);
  if (milestone) {
    milestone.status = 'completed';
    milestone.completedAt = new Date();
    this.updatedAt = new Date();
    return this.save();
  }
  throw new Error('Milestone not found');
};

// Method to check if request is expired
mentorshipRequestSchema.methods.isExpired = function() {
  return this.status === 'pending' && new Date() > this.expiresAt;
};

// Pre-save middleware to handle auto-expiry
mentorshipRequestSchema.pre('save', function(next) {
  if (this.isExpired() && this.status === 'pending') {
    this.status = 'expired';
  }
  this.updatedAt = new Date();
  next();
});

// Mark as viewed by alumni
mentorshipRequestSchema.methods.markAsViewed = function() {
  if (!this.viewedByAlumni) {
    this.viewedByAlumni = true;
    this.viewedAt = new Date();
    return this.save();
  }
};

// Indexes for better performance
mentorshipRequestSchema.index({ student: 1, createdAt: -1 });
mentorshipRequestSchema.index({ alumni: 1, status: 1 });
mentorshipRequestSchema.index({ status: 1, createdAt: -1 });
mentorshipRequestSchema.index({ mentorshipType: 1 });
mentorshipRequestSchema.index({ expiresAt: 1 });
mentorshipRequestSchema.index({ tags: 1 });

export default mongoose.model('MentorshipRequest', mentorshipRequestSchema);