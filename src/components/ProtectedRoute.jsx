import { Navigate } from 'react-router-dom';
import { isAuthenticated, isAdmin, isStaff, isSuperAdmin } from '../utils/auth';

function ProtectedRoute({ children, requireAdmin = false, requireStaff = false, requireSuperAdmin = false }) {
  if (!isAuthenticated()) {
    if (requireAdmin) {
      return <Navigate to="/admin/login" replace />;
    }
    if (requireStaff) {
      return <Navigate to="/staff/login" replace />;
    }
    if (requireSuperAdmin) {
      return <Navigate to="/superadmin/login" replace />;
    }
    return <Navigate to="/" replace />;
  }

  if (requireAdmin && !isAdmin()) {
    return <Navigate to="/admin/login" replace />;
  }

  if (requireStaff && !isStaff()) {
    return <Navigate to="/staff/login" replace />;
  }

  if (requireSuperAdmin && !isSuperAdmin()) {
    return <Navigate to="/superadmin/login" replace />;
  }

  return children;
}

export default ProtectedRoute;

