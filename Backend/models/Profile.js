import mongoose from 'mongoose';
import mongoosePaginate from 'mongoose-paginate-v2';

const profileSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  firstName: {
    type: String,
    required: true,
    trim: true
  },
  lastName: {
    type: String,
    required: true,
    trim: true
  },
  profilePicture: {
    type: String,
    default: ''
  },
  bio: {
    type: String,
    maxlength: 500
  },
  phone: {
    type: String,
    trim: true
  },
  dateOfBirth: {
    type: Date
  },
  gender: {
    type: String,
    enum: ['male', 'female', 'other', 'prefer_not_to_say']
  },
  
  // Student specific fields
  studentId: {
    type: String,
    sparse: true
  },
  currentYear: {
    type: Number,
    min: 1,
    max: 6
  },
  branch: {
    type: String,
    trim: true
  },
  
  // Alumni specific fields
  graduationYear: {
    type: Number
  },
  degree: {
    type: String,
    trim: true
  },
  currentCompany: {
    type: String,
    trim: true
  },
  currentPosition: {
    type: String,
    trim: true
  },
  workExperience: [{
    company: String,
    position: String,
    startDate: Date,
    endDate: Date,
    description: String,
    isCurrentJob: { type: Boolean, default: false }
  }],
  achievements: [String],
  skills: [String],
  linkedinUrl: String,
  githubUrl: String,
  portfolioUrl: String,
  
  // Faculty specific fields
  employeeId: {
    type: String,
    sparse: true
  },
  department: {
    type: String,
    trim: true
  },
  designation: {
    type: String,
    trim: true
  },
  specialization: [String],
  education: [{
    degree: String,
    institution: String,
    year: Number
  }],
  publications: [{
    title: String,
    journal: String,
    year: Number,
    url: String
  }],
  
  // Institute Admin specific fields
  adminLevel: {
    type: String,
    enum: ['department', 'institute', 'super']
  },
  permissions: [{
    module: String,
    actions: [String] // create, read, update, delete
  }],
  
  // Employer specific fields
  companyName: {
    type: String,
    trim: true
  },
  companyWebsite: {
    type: String,
    trim: true
  },
  companyDescription: {
    type: String,
    maxlength: 1000
  },
  companySize: {
    type: String,
    enum: ['1-10', '11-50', '51-200', '201-500', '501-1000', '1000+']
  },
  industry: {
    type: String,
    trim: true
  },
  hrContactEmail: {
    type: String,
    lowercase: true,
    trim: true
  },
  
  // Location
  location: {
    city: String,
    state: String,
    country: String
  },
  
  // Social links
  socialLinks: {
    twitter: String,
    facebook: String,
    instagram: String,
    youtube: String
  },

  // Messaging controls
  blockedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  
  // Privacy settings
  privacySettings: {
    showEmail: { type: Boolean, default: false },
    showPhone: { type: Boolean, default: false },
    showLocation: { type: Boolean, default: true },
    allowMessages: { type: Boolean, default: true },
    allowMentorshipRequests: { type: Boolean, default: true }
  },
  
  // Notification preferences
  notificationSettings: {
    emailNotifications: { type: Boolean, default: true },
    pushNotifications: { type: Boolean, default: true },
    messageNotifications: { type: Boolean, default: true },
    eventNotifications: { type: Boolean, default: true },
    jobNotifications: { type: Boolean, default: true }
  },
  
  isProfileComplete: {
    type: Boolean,
    default: false
  },
  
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
profileSchema.set('toJSON', { virtuals: true });
profileSchema.set('toObject', { virtuals: true });

// Pagination plugin
profileSchema.plugin(mongoosePaginate);

// Update the updatedAt field before saving
profileSchema.pre('save', function(next) {
  this.updatedAt = new Date();
  
  // Check if profile is complete based on role
  const user = this.populated('user') || this.user;
  this.isProfileComplete = this.checkProfileCompleteness();
  
  next();
});

// Method to check profile completeness based on role
profileSchema.methods.checkProfileCompleteness = function() {
  const requiredFields = ['firstName', 'lastName'];
  
  // Check basic required fields
  for (let field of requiredFields) {
    if (!this[field]) return false;
  }
  
  return true; // Simplified check, can be enhanced based on role requirements
};

// Indexes for better query performance
profileSchema.index({ user: 1 });
profileSchema.index({ 'user': 1, 'graduationYear': 1 });
profileSchema.index({ 'currentCompany': 1 });
profileSchema.index({ 'skills': 1 });
profileSchema.index({ 'location.city': 1 });

export default mongoose.model('Profile', profileSchema);