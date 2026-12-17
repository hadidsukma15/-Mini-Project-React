import { lazy, Suspense } from 'react'
import { Outlet, Route, Routes } from 'react-router-dom'
import Navbar from './components/Navbar'
import ScrollManager from './components/ScrollManager'
import ProtectedRoute from './components/ProtectedRoute'
import HomePage from './pages/HomePage'
import { LoadingBlock } from './components/ui/Spinner'

const LoginPage = lazy(() => import('./pages/LoginPage'))
const RegisterPage = lazy(() => import('./pages/RegisterPage'))
const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const UserDetailPage = lazy(() => import('./pages/UserDetailPage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))
const ChatWidget = lazy(() => import('./components/ChatWidget'))

function Layout() {
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#3f434a]">
      <Navbar />
      <main className="flex-1 pb-2">
        <Outlet />
      </main>
    </div>
  )
}

function App() {
  return (
    <>
      <ScrollManager />
      <Suspense
        fallback={
          <div className="mx-auto max-w-[1096px] px-8 py-10 max-[860px]:px-5">
            <LoadingBlock message="Memuat halaman…" />
          </div>
        }
      >
        <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="users/:id" element={<UserDetailPage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route
            path="dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
                <ChatWidget />
              </ProtectedRoute>
            }
          />
          <Route
            path="dashboard/users/:id"
            element={
              <ProtectedRoute>
                <UserDetailPage
                  backTo="/dashboard"
                  backLabel="Kembali ke dashboard"
                />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
        </Routes>
      </Suspense>
    </>
  )
}

export default App
