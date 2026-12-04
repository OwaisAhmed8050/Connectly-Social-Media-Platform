
import { Outlet, useLocation } from "react-router-dom";
import Sidebar from "./Sidebar.jsx";
import Navbar from "./Navbar.jsx";

function DashboardLayout() {
  const location = useLocation();

  const showSharedLayout =
    location.pathname === "/profile" ||
    location.pathname.startsWith("/profile/") ||
    location.pathname === "/settings";

  if (!showSharedLayout) {
    return <Outlet />;
  }

  return (
    <div className="dashboard-layout">
      <Sidebar />

      <div className="dashboard-content">
        <Navbar />
        <Outlet />
      </div>
    </div>
  );
}

export default DashboardLayout;
