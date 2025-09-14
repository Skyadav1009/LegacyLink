import axios from 'axios';

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

// Create axios instance
const api = axios.create({
  baseURL: BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Token expired or invalid
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Auth API calls
export const authAPI = {
  register: (userData) => api.post('/auth/register', userData),
  login: (credentials) => api.post('/auth/login', credentials),
  getCurrentUser: () => api.get('/auth/me'),
  updatePassword: (passwords) => api.put('/auth/updatepassword', passwords),
  forgotPassword: (email) => api.post('/auth/forgotpassword', { email }),
  resetPassword: (token, password) => api.post('/auth/resetpassword', { token, password }),
  logout: () => api.post('/auth/logout'),
};

// Users API calls
export const usersAPI = {
  updateProfile: (profileData) => api.put('/users/profile', profileData),
  getUserById: (userId) => api.get(`/users/${userId}`),
  searchUsers: (query, type, limit = 5) => 
    api.get(`/users/search?q=${query}&type=${type}&limit=${limit}`),
  getAlumniDirectory: (page = 1, limit = 10, search = '', graduationYear = '') =>
    api.get(`/users/alumni?page=${page}&limit=${limit}&search=${search}&graduationYear=${graduationYear}`),
};

export default api;