import { lazy, Suspense, useEffect } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

// Entry pages stay in the main bundle so they open instantly.
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import Home from "./pages/Home.jsx";

import ProtectedRoute from "./components/ProtectedRoute.jsx";
import DashboardLayout from "./components/layout/DashboardLayout.jsx";

// Everything else is split into small chunks...
const pageLoaders = {
  profile: () => import("./pages/Profile.jsx"),
  userProfile: () => import("./pages/UserProfile.jsx"),
  friends: () => import("./pages/Friends.jsx"),
  notifications: () => import("./pages/Notification.jsx"),
  messages: () => import("./pages/Messages.jsx"),
  search: () => import("./pages/Search.jsx"),
  settings: () => import("./pages/Settings.jsx"),
};

const Profile = lazy(pageLoaders.profile);
const UserProfile = lazy(pageLoaders.userProfile);
const Friends = lazy(pageLoaders.friends);
const Notifications = lazy(pageLoaders.notifications);
const Messages = lazy(pageLoaders.messages);
const Search = lazy(pageLoaders.search);
const Settings = lazy(pageLoaders.settings);

// ...and downloaded in the background once the browser is idle, so by the
// time the user clicks a sidebar link the page is already there.
function usePreloadPages() {
  useEffect(() => {
    const preload = () =>
      Object.values(pageLoaders).forEach((load) => load().catch(() => {}));

    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(preload, { timeout: 2000 });
      return () => window.cancelIdleCallback(id);
    }

    const timer = setTimeout(preload, 1200);
    return () => clearTimeout(timer);
  }, []);
}

// No spinner: the sidebar/topbar stay on screen and only the content
// area updates when a page chunk arrives.
function Page({ children }) {
  return <Suspense fallback={null}>{children}</Suspense>;
}

function App() {
  usePreloadPages();

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/home" replace />} />

        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<DashboardLayout />}>
            <Route path="/home" element={<Home />} />
            <Route
              path="/profile"
              element={
                <Page>
                  <Profile />
                </Page>
              }
            />
            <Route
              path="/profile/:userId"
              element={
                <Page>
                  <UserProfile />
                </Page>
              }
            />
            <Route
              path="/friends"
              element={
                <Page>
                  <Friends />
                </Page>
              }
            />
            <Route
              path="/notifications"
              element={
                <Page>
                  <Notifications />
                </Page>
              }
            />
            <Route
              path="/messages"
              element={
                <Page>
                  <Messages />
                </Page>
              }
            />
            <Route
              path="/search"
              element={
                <Page>
                  <Search />
                </Page>
              }
            />
            <Route
              path="/settings"
              element={
                <Page>
                  <Settings />
                </Page>
              }
            />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/home" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;