import Admin from './pages/Admin'
import Analytics from './pages/teacher/Analytics';
import Learning from './pages/teacher/Learning';
import CurriculumPage from './pages/teacher/CurriculumPage';
import React, { useEffect, useState } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AppProvider, useApp } from './state/AppContext';
import LoginPage from './pages/LoginPage';
import TeacherLayout from './components/layout/TeacherLayout';
import Dashboard from './pages/teacher/Dashboard';
import StudentsPage from './pages/teacher/StudentsPage';
import StudentProfilePage from './pages/teacher/StudentProfilePage';
import MaterialsPage from './pages/teacher/MaterialsPage';
import SmartSearchPage from './pages/teacher/SmartSearchPage';
import ActivityLibraryPage from './pages/teacher/ActivityLibraryPage';
import QuestionSetsPage from './pages/teacher/QuestionSetsPage';
import AssessmentSetupPage from './pages/teacher/AssessmentSetupPage';
import AssessmentHistoryPage from './pages/teacher/AssessmentHistoryPage';
import ReportsPage from './pages/teacher/ReportsPage';
import SettingsPage from './pages/teacher/SettingsPage';
import StudentWelcomePage from './pages/student/StudentWelcomePage';
import ActivityRunnerPage from './pages/student/ActivityRunnerPage';
import AssessmentCompletePage from './pages/student/AssessmentCompletePage';

function RequireTeacher({ children }: { children: React.ReactNode }) {
  const { teacher } = useApp();
  const loc = useLocation();
  if (!teacher) return <Navigate to="/login" state={{ from: loc }} replace />;
  if(teacher.role==="admin")return <Navigate to="/admin" replace/>;
  return <>{children}</>;
}

function AppRoutes() {
  const { settings,teacher,loading } = useApp();
  useEffect(() => {
    document.body.classList.toggle('reduce-motion', !!settings.reduceMotion);
  }, [settings.reduceMotion]);

  if(loading)return <p role="status">Opening workspace…</p>
  return (
    <Routes>
      <Route path="/admin" element={teacher?.role==="admin"?<Admin/>:<Navigate to="/" replace/>}/>
      <Route path="/login" element={teacher?<Navigate to="/" replace/>:<LoginPage />} />
      <Route path="/" element={<RequireTeacher><TeacherLayout /></RequireTeacher>}>
        <Route index element={<Dashboard />} />
        <Route path="students" element={<StudentsPage />} />
        <Route path="students/:id" element={<StudentProfilePage />} />
        <Route path="materials" element={<MaterialsPage />} />
        <Route path="smart-search" element={<SmartSearchPage />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="learn" element={<Learning />} />
        <Route path="curriculum" element={<CurriculumPage />} />
        <Route path="activities" element={<ActivityLibraryPage />} />
        <Route path="question-sets" element={<QuestionSetsPage />} />
        <Route path="assessment-setup" element={<AssessmentSetupPage />} />
        <Route path="history" element={<AssessmentHistoryPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>

      {/* Student-facing flow (teacher launches it, but screen is child-friendly) */}
      <Route path="/student/welcome/:assessmentId" element={<RequireTeacher><StudentWelcomePage /></RequireTeacher>} />
      <Route path="/student/run/:assessmentId" element={<RequireTeacher><ActivityRunnerPage /></RequireTeacher>} />
      <Route path="/student/complete/:assessmentId" element={<RequireTeacher><AssessmentCompletePage /></RequireTeacher>} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppRoutes />
    </AppProvider>
  );
}
