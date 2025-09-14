// Role-based access control middleware

// Check if user has required role(s)
export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized to access this route'
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Role ${req.user.role} is not authorized to access this route`
      });
    }

    next();
  };
};

// Check if user is admin (institute_admin or super_admin)
export const requireAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized to access this route'
    });
  }

  if (!['institute_admin', 'super_admin'].includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: 'Admin access required'
    });
  }

  next();
};

// Check if user is super admin
export const requireSuperAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized to access this route'
    });
  }

  if (req.user.role !== 'super_admin') {
    return res.status(403).json({
      success: false,
      message: 'Super admin access required'
    });
  }

  next();
};

// Check if user can access alumni features
export const requireAlumni = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized to access this route'
    });
  }

  if (req.user.role !== 'alumni') {
    return res.status(403).json({
      success: false,
      message: 'Alumni access required'
    });
  }

  next();
};

// Check if user can access student features
export const requireStudent = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized to access this route'
    });
  }

  if (req.user.role !== 'student') {
    return res.status(403).json({
      success: false,
      message: 'Student access required'
    });
  }

  next();
};

// Check if user can access employer features
export const requireEmployer = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized to access this route'
    });
  }

  if (req.user.role !== 'employer') {
    return res.status(403).json({
      success: false,
      message: 'Employer access required'
    });
  }

  next();
};

// Check if user can access faculty features
export const requireFaculty = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized to access this route'
    });
  }

  if (req.user.role !== 'faculty') {
    return res.status(403).json({
      success: false,
      message: 'Faculty access required'
    });
  }

  next();
};

// Check if user can perform specific actions on resources
export const canModifyResource = (resourceUserId) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized to access this route'
      });
    }

    // Super admin can modify anything
    if (req.user.role === 'super_admin') {
      return next();
    }

    // Institute admin can modify most things
    if (req.user.role === 'institute_admin') {
      return next();
    }

    // Users can only modify their own resources
    if (req.user._id.toString() !== resourceUserId.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to modify this resource'
      });
    }

    next();
  };
};

// Check if user can view specific content based on visibility settings
export const checkContentVisibility = (content, userRole) => {
  if (!content.visibility) return true;

  switch (content.visibility) {
    case 'public':
      return true;
    case 'alumni_only':
      return userRole === 'alumni' || ['institute_admin', 'super_admin', 'faculty'].includes(userRole);
    case 'students_only':
      return userRole === 'student' || ['institute_admin', 'super_admin', 'faculty'].includes(userRole);
    case 'faculty_only':
      return userRole === 'faculty' || ['institute_admin', 'super_admin'].includes(userRole);
    case 'private':
      return ['institute_admin', 'super_admin'].includes(userRole);
    default:
      return true;
  }
};

// Middleware to check content visibility
export const requireContentAccess = (getContentFn) => {
  return async (req, res, next) => {
    try {
      const content = await getContentFn(req);
      
      if (!content) {
        return res.status(404).json({
          success: false,
          message: 'Content not found'
        });
      }

      const hasAccess = checkContentVisibility(content, req.user?.role);
      
      if (!hasAccess) {
        return res.status(403).json({
          success: false,
          message: 'Not authorized to access this content'
        });
      }

      req.content = content;
      next();
    } catch (error) {
      next(error);
    }
  };
};