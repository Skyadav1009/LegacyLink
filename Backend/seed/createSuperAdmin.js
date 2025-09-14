const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Profile = require('../models/Profile');
const connectDB = require('../config/db');
require('dotenv').config();

const createSuperAdmin = async () => {
  try {
    // Connect to database
    await connectDB();

    // Check if super admin already exists
    const existingAdmin = await User.findOne({ 
      role: 'admin',
      email: process.env.ADMIN_EMAIL || 'admin@institute.com'
    });

    if (existingAdmin) {
      console.log('Super admin already exists');
      process.exit(1);
    }

    // Create super admin user
    const adminData = {
      name: process.env.ADMIN_NAME || 'Super Admin',
      email: process.env.ADMIN_EMAIL || 'admin@institute.com',
      password: process.env.ADMIN_PASSWORD || 'admin123456',
      role: 'admin',
      isActive: true,
      isEmailVerified: true
    };

    // Hash password
    const salt = await bcrypt.genSalt(10);
    adminData.password = await bcrypt.hash(adminData.password, salt);

    // Create user
    const adminUser = new User(adminData);
    await adminUser.save();

    console.log('Super admin user created:', adminUser._id);

    // Create admin profile
    const adminProfile = new Profile({
      user: adminUser._id,
      bio: 'System Administrator with full access to the alumni portal',
      location: 'Institute Campus',
      status: 'System Administrator',
      permissions: {
        canManageUsers: true,
        canManageEvents: true,
        canManagePosts: true,
        canViewAnalytics: true,
        canManageInstitute: true
      },
      privacy: {
        showEmail: false,
        showPhone: false,
        showSocial: false
      }
    });

    await adminProfile.save();
    console.log('Super admin profile created:', adminProfile._id);

    console.log('=====================================');
    console.log('Super Admin Account Created Successfully!');
    console.log('=====================================');
    console.log('Email:', adminData.email);
    console.log('Password:', process.env.ADMIN_PASSWORD || 'admin123456');
    console.log('Role: admin');
    console.log('=====================================');
    console.log('Please change the password after first login!');
    
    process.exit(0);

  } catch (error) {
    console.error('Error creating super admin:', error);
    process.exit(1);
  }
};

// Create institute admin helper function
const createInstituteAdmin = async (instituteData) => {
  try {
    const { name, email, password, instituteName, instituteCode } = instituteData;

    // Check if institute admin already exists
    const existingAdmin = await User.findOne({ 
      email: email,
      role: 'institute_admin'
    });

    if (existingAdmin) {
      console.log('Institute admin with this email already exists');
      return null;
    }

    // Create institute admin user
    const adminData = {
      name: name,
      email: email,
      password: password,
      role: 'institute_admin',
      isActive: true,
      isEmailVerified: true,
      instituteCode: instituteCode
    };

    // Hash password
    const salt = await bcrypt.genSalt(10);
    adminData.password = await bcrypt.hash(adminData.password, salt);

    // Create user
    const adminUser = new User(adminData);
    await adminUser.save();

    // Create admin profile
    const adminProfile = new Profile({
      user: adminUser._id,
      bio: `Institute Administrator for ${instituteName}`,
      location: 'Institute Campus',
      status: 'Institute Administrator',
      company: instituteName,
      permissions: {
        canManageEvents: true,
        canManagePosts: true,
        canViewStudents: true,
        canViewAlumni: true,
        canViewFaculty: true,
        canManageInstitute: true
      },
      privacy: {
        showEmail: false,
        showPhone: false,
        showSocial: false
      }
    });

    await adminProfile.save();

    console.log('Institute admin created:', adminUser._id);
    return adminUser;

  } catch (error) {
    console.error('Error creating institute admin:', error);
    return null;
  }
};

// Bulk create sample users for testing
const createSampleUsers = async () => {
  try {
    await connectDB();

    console.log('Creating sample users...');

    // Sample Alumni
    const alumniData = [
      {
        name: 'John Doe',
        email: 'john.alumni@example.com',
        password: 'password123',
        role: 'alumni',
        graduationYear: 2018,
        department: 'Computer Science',
        company: 'Google',
        currentPosition: 'Senior Software Engineer'
      },
      {
        name: 'Jane Smith',
        email: 'jane.alumni@example.com',
        password: 'password123',
        role: 'alumni',
        graduationYear: 2019,
        department: 'Mechanical Engineering',
        company: 'Tesla',
        currentPosition: 'Design Engineer'
      }
    ];

    // Sample Students
    const studentData = [
      {
        name: 'Mike Johnson',
        email: 'mike.student@example.com',
        password: 'password123',
        role: 'student',
        currentYear: '3rd Year',
        department: 'Computer Science'
      },
      {
        name: 'Sarah Wilson',
        email: 'sarah.student@example.com',
        password: 'password123',
        role: 'student',
        currentYear: '2nd Year',
        department: 'Electronics Engineering'
      }
    ];

    // Sample Faculty
    const facultyData = [
      {
        name: 'Dr. Robert Brown',
        email: 'robert.faculty@example.com',
        password: 'password123',
        role: 'faculty',
        department: 'Computer Science',
        specialization: 'Machine Learning',
        experience: '15 years'
      }
    ];

    // Sample Employer
    const employerData = [
      {
        name: 'HR Manager',
        email: 'hr@techcorp.com',
        password: 'password123',
        role: 'employer',
        company: 'TechCorp Solutions',
        industry: 'Information Technology',
        companyType: 'Private'
      }
    ];

    const salt = await bcrypt.genSalt(10);

    // Create alumni users
    for (let alumni of alumniData) {
      alumni.password = await bcrypt.hash(alumni.password, salt);
      alumni.isActive = true;
      alumni.isEmailVerified = true;
      
      const user = new User(alumni);
      await user.save();

      const profile = new Profile({
        user: user._id,
        bio: `Alumni from ${alumni.department} department`,
        graduationYear: alumni.graduationYear,
        department: alumni.department,
        company: alumni.company,
        currentPosition: alumni.currentPosition,
        status: `${alumni.currentPosition} at ${alumni.company}`,
        skills: ['JavaScript', 'Python', 'React', 'Node.js']
      });
      await profile.save();
    }

    // Create student users
    for (let student of studentData) {
      student.password = await bcrypt.hash(student.password, salt);
      student.isActive = true;
      student.isEmailVerified = true;
      
      const user = new User(student);
      await user.save();

      const profile = new Profile({
        user: user._id,
        bio: `${student.currentYear} student in ${student.department}`,
        department: student.department,
        status: `${student.currentYear} Student`,
        skills: ['C++', 'Java', 'Python']
      });
      await profile.save();
    }

    // Create faculty users
    for (let faculty of facultyData) {
      faculty.password = await bcrypt.hash(faculty.password, salt);
      faculty.isActive = true;
      faculty.isEmailVerified = true;
      
      const user = new User(faculty);
      await user.save();

      const profile = new Profile({
        user: user._id,
        bio: `Faculty member specializing in ${faculty.specialization}`,
        department: faculty.department,
        specialization: faculty.specialization,
        experience: faculty.experience,
        status: `Professor - ${faculty.department}`
      });
      await profile.save();
    }

    // Create employer users
    for (let employer of employerData) {
      employer.password = await bcrypt.hash(employer.password, salt);
      employer.isActive = true;
      employer.isEmailVerified = true;
      
      const user = new User(employer);
      await user.save();

      const profile = new Profile({
        user: user._id,
        bio: `Hiring manager at ${employer.company}`,
        company: employer.company,
        industry: employer.industry,
        companyType: employer.companyType,
        status: `Recruiter at ${employer.company}`
      });
      await profile.save();
    }

    console.log('Sample users created successfully!');
    process.exit(0);

  } catch (error) {
    console.error('Error creating sample users:', error);
    process.exit(1);
  }
};

// Command line arguments handling
const args = process.argv.slice(2);
const command = args[0];

switch (command) {
  case 'admin':
    createSuperAdmin();
    break;
  case 'sample':
    createSampleUsers();
    break;
  case 'institute':
    if (args.length < 5) {
      console.log('Usage: node createSuperAdmin.js institute <name> <email> <password> <instituteName> <instituteCode>');
      process.exit(1);
    }
    connectDB().then(() => {
      createInstituteAdmin({
        name: args[1],
        email: args[2],
        password: args[3],
        instituteName: args[4],
        instituteCode: args[5]
      });
    });
    break;
  default:
    createSuperAdmin();
}

module.exports = { createSuperAdmin, createInstituteAdmin, createSampleUsers };