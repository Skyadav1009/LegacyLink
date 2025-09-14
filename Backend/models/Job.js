// models/Job.js
import mongoose from 'mongoose';
import mongoosePaginate from 'mongoose-paginate-v2';

const jobSchema = new mongoose.Schema({
  employer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  description: { type: String, required: true, maxlength: 3000 },
  shortDescription: { type: String, maxlength: 300 },
  jobType: { type: String, enum: ['full_time', 'part_time', 'contract', 'internship', 'freelance'], required: true },
  workMode: { type: String, enum: ['onsite', 'remote', 'hybrid'], required: true },
  experienceLevel: { type: String, enum: ['entry', 'junior', 'mid', 'senior', 'lead', 'executive'], required: true },
  salary: {
    min: Number,
    max: Number,
    currency: { type: String, default: 'INR' },
    period: { type: String, enum: ['hourly', 'monthly', 'yearly'], default: 'yearly' },
    isNegotiable: { type: Boolean, default: false }
  },
  requiredSkills: [String],
  preferredSkills: [String],
  minimumExperience: { type: Number, default: 0 },
  maximumExperience: Number,
  educationRequirement: [{ degree: String, field: String, isRequired: Boolean }],
  certifications: [String],
  location: { city: String, state: String, country: String, isRemote: { type: Boolean, default: false } },
  company: { name: String, website: String, industry: String, size: { type: String, enum: ['1-10', '11-50', '51-200', '201-500', '501-1000', '1000+'] } },
  applicationDeadline: Date,
  startDate: Date,
  applicationMethod: { type: String, enum: ['internal', 'external_link', 'email'], default: 'internal' },
  applicationLink: String,
  applicationEmail: String,
  applicationInstructions: String,
  benefits: [String],
  perks: [String],
  targetAudience: [{ type: String, enum: ['students', 'alumni', 'all'], default: 'all' }],
  preferredBranches: [String],
  preferredGraduationYears: [{ from: Number, to: Number }],
  applications: [{
    applicant: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    appliedAt: { type: Date, default: Date.now },
    status: { type: String, enum: ['applied', 'reviewed', 'shortlisted', 'interviewed', 'offered', 'rejected', 'hired'], default: 'applied' },
    coverLetter: String,
    resume: { url: String, publicId: String, fileName: String },
    additionalDocuments: [{ url: String, publicId: String, fileName: String, documentType: String }],
    notes: String,
    feedback: String,
    updatedAt: { type: Date, default: Date.now }
  }],
  status: { type: String, enum: ['draft', 'active', 'paused', 'filled', 'expired', 'cancelled'], default: 'draft' },
  viewCount: { type: Number, default: 0 },
  tags: [String],
  category: { type: String, enum: ['engineering', 'marketing', 'sales', 'design', 'product', 'data', 'operations', 'finance', 'hr', 'other'] },
  urgency: { type: String, enum: ['low', 'medium', 'high', 'urgent'], default: 'medium' },
  isPinned: { type: Boolean, default: false },
  isExternal: { type: Boolean, default: false },
  externalJobId: String,
  source: String,
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, default: function() { return new Date(Date.now() + 60 * 24 * 60 * 60 * 1000); } } // 60 days
});

jobSchema.set('toJSON', { virtuals: true });
jobSchema.set('toObject', { virtuals: true });

jobSchema.plugin(mongoosePaginate);

jobSchema.virtual('applicationsCount').get(function() {
  return this.applications.length;
});

jobSchema.virtual('activeApplicationsCount').get(function() {
  return this.applications.filter(app => !['rejected', 'hired'].includes(app.status)).length;
});

jobSchema.methods.hasUserApplied = function(userId) {
  return this.applications.some(app => String(app.applicant) === String(userId));
};

// make applyForJob async so controller can get created subdoc easily
jobSchema.methods.applyForJob = async function(userId, applicationData = {}) {
  if (this.hasUserApplied(userId)) {
    throw new Error('User has already applied for this job');
  }

  if (this.applicationDeadline && new Date() > new Date(this.applicationDeadline)) {
    throw new Error('Application deadline has passed');
  }

  if (this.status !== 'active') {
    throw new Error('Job is not accepting applications');
  }

  const app = {
    applicant: userId,
    coverLetter: applicationData.coverLetter || '',
    resume: applicationData.resume || {},
    additionalDocuments: applicationData.additionalDocuments || [],
    notes: applicationData.notes || '',
    appliedAt: new Date()
  };

  this.applications.push(app);

  await this.save();

  // return the newly pushed application (last element)
  return this.applications[this.applications.length - 1];
};

jobSchema.methods.updateApplicationStatus = async function(applicationId, status, feedback = null, notes = null) {
  const application = this.applications.id(applicationId);
  if (!application) {
    throw new Error('Application not found');
  }

  application.status = status;
  application.updatedAt = new Date();

  if (feedback !== null && typeof feedback !== 'undefined') application.feedback = feedback;
  if (notes !== null && typeof notes !== 'undefined') application.notes = notes;

  await this.save();
  return this;
};

jobSchema.methods.isExpired = function() {
  return new Date() > this.expiresAt || (this.applicationDeadline && new Date() > new Date(this.applicationDeadline));
};

jobSchema.pre('save', function(next) {
  this.updatedAt = new Date();
  if (this.isExpired() && this.status === 'active') {
    this.status = 'expired';
  }
  next();
});

// Indexes
jobSchema.index({ employer: 1, createdAt: -1 });
jobSchema.index({ status: 1, createdAt: -1 });
jobSchema.index({ jobType: 1 });
jobSchema.index({ workMode: 1 });
jobSchema.index({ experienceLevel: 1 });
jobSchema.index({ 'location.city': 1 });
jobSchema.index({ requiredSkills: 1 });
jobSchema.index({ tags: 1 });
jobSchema.index({ category: 1 });
jobSchema.index({ expiresAt: 1 });
jobSchema.index({ applicationDeadline: 1 });
jobSchema.index({ 'applications.applicant': 1 });

jobSchema.index({
  title: 'text',
  description: 'text',
  requiredSkills: 'text',
  'company.name': 'text'
});

export default mongoose.model('Job', jobSchema);