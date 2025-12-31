import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Home from './components/Home';
import Admin from './components/Admin';
import AdminLogin from './components/AdminLogin';
import StaffLogin from './components/StaffLogin';
import StaffPanel from './components/StaffPanel';
import SuperAdmin from './components/SuperAdmin';
import SuperAdminLogin from './components/SuperAdminLogin';
import CollegeLogin from './components/CollegeLogin';
import CollegeProgram from './components/CollegeProgram';
import CollegeAdmin from './components/CollegeAdmin';
import StudentRegistration from './components/StudentRegistration';
import ProtectedRoute from './components/ProtectedRoute';
import './App.css';

function App() {
  return (
    <Router
      future={{
        v7_startTransition: true,
        v7_relativeSplatPath: true
      }}
    >
      <Routes>
        {/* First page: College login */}
        <Route path="/" element={<CollegeLogin />} />
        {/* Campaign page shown after program selection */}
        <Route path="/campaign" element={<Home />} />
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/staff/login" element={<StaffLogin />} />
        <Route path="/superadmin/login" element={<SuperAdminLogin />} />
        <Route 
          path="/admin" 
          element={
            <ProtectedRoute requireAdmin={true}>
              <Admin />
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/staff" 
          element={
            <ProtectedRoute requireStaff={true}>
              <StaffPanel />
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/superadmin" 
          element={
            <ProtectedRoute requireSuperAdmin={true}>
              <SuperAdmin />
            </ProtectedRoute>
          } 
        />
        {/* College program selection (no ProtectedRoute, uses its own check) */}
        <Route path="/college/program" element={<CollegeProgram />} />
        {/* College admin page after program selection */}
        <Route path="/college/admin" element={<CollegeAdmin />} />
        {/* Public student registration page */}
        <Route path="/student/register" element={<StudentRegistration />} />
      </Routes>
    </Router>
  );
}

export default App;
