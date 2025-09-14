// src/utils/helpers.js
export const formatDate = (date) => {
  if (!date) return '';
  return new Date(date).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
};

export const formatDateTime = (date) => {
  if (!date) return '';
  return new Date(date).toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const truncateText = (text, maxLength = 100) => {
  if (!text || text.length <= maxLength) return text;
  return text.substring(0, maxLength) + '...';
};

export const capitalizeFirst = (str) => {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
};

export const formatUserRole = (role) => {
  const roleMap = {
    student: 'Student',
    alumni: 'Alumni',
    faculty: 'Faculty',
    employer: 'Employer',
    admin: 'Administrator',
  };
  return roleMap[role] || role;
};

export const getInitials = (firstName, lastName) => {
  if (!firstName && !lastName) return 'U';
  const first = firstName ? firstName.charAt(0).toUpperCase() : '';
  const last = lastName ? lastName.charAt(0).toUpperCase() : '';
  return first + last;
};

export const isValidEmail = (email) => {
  const emailRegex = /^\S+@\S+$/i;
  return emailRegex.test(email);
};

export const generateAvatarUrl = (name, size = 40) => {
  const initials = encodeURIComponent(getInitials(name?.split(' ')[0], name?.split(' ')[1]));
  return `https://ui-avatars.com/api/?name=${initials}&size=${size}&background=3b82f6&color=ffffff&format=svg`;
};

