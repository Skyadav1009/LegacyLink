// src/utils/constants.js
export const USER_ROLES = {
  STUDENT: 'student',
  ALUMNI: 'alumni',
  FACULTY: 'faculty',
  EMPLOYER: 'employer',
  ADMIN: 'admin',
};

export const API_ENDPOINTS = {
  AUTH: {
    LOGIN: '/auth/login',
    REGISTER: '/auth/register',
    LOGOUT: '/auth/logout',
    ME: '/auth/me',
    UPDATE_PASSWORD: '/auth/updatepassword',
    FORGOT_PASSWORD: '/auth/forgotpassword',
    RESET_PASSWORD: '/auth/resetpassword',
  },
  USERS: {
    PROFILE: '/users/profile',
    BY_ID: (id) => `/users/${id}`,
    SEARCH: '/users/search',
    ALUMNI: '/users/alumni',
    STATS: '/users/stats',
    TOGGLE_STATUS: (id) => `/users/${id}/toggle-status`,
  },
};

export const VALIDATION_RULES = {
  EMAIL: {
    REQUIRED: 'Email is required',
    PATTERN: {
      value: /^\S+@\S+$/i,
      message: 'Invalid email address',
    },
  },
  PASSWORD: {
    REQUIRED: 'Password is required',
    MIN_LENGTH: {
      value: 8,
      message: 'Password must be at least 8 characters',
    },
    PATTERN: {
      value: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/,
      message: 'Password must contain uppercase, lowercase, number and special character',
    },
  },
  NAME: {
    REQUIRED: 'This field is required',
    MIN_LENGTH: {
      value: 2,
      message: 'Must be at least 2 characters',
    },
  },
};

export const TOAST_MESSAGES = {
  AUTH: {
    LOGIN_SUCCESS: 'Login successful!',
    LOGIN_ERROR: 'Login failed',
    REGISTER_SUCCESS: 'Registration successful!',
    REGISTER_ERROR: 'Registration failed',
    LOGOUT_SUCCESS: 'Logged out successfully',
    PASSWORD_UPDATED: 'Password updated successfully',
    PASSWORD_RESET_SENT: 'Password reset link sent to your email',
    PASSWORD_RESET_SUCCESS: 'Password reset successful',
  },
  GENERAL: {
    LOADING: 'Loading...',
    ERROR: 'Something went wrong',
    SUCCESS: 'Operation successful',
  },
};

