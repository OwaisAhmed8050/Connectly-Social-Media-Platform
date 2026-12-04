
import { useEffect, useState } from "react";
import {
  Search,
  LogOut,
  UserCircle,
  Bell,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

import { supabase } from "../../services/supabase.js";
import { useAuth } from "../../context/useAuth.js";

function Navbar() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [profile, setProfile] = useState(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    let active = true;

    const fetchProfile = async () => {
      if (!user) {
        setProfile(null);
        return;
      }

      const { data, error } = await supabase
        .from("profiles")
        .select("full_name, username, avatar_url")
        .eq("id", user.id)
        .maybeSingle();

      if (error) {
        console.error("Navbar profile error:", error.message);
        return;
      }

      if (active) {
        setProfile(data);
      }
    };

    fetchProfile();

    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      return;
    }

    let active = true;

    const fetchUnreadCount = async () => {
      const { count, error } = await supabase
        .from("notifications")
        .select("*", {
          count: "exact",
          head: true,
        })
        .eq("user_id", user.id)
        .eq("is_read", false);

      if (error) {
        console.error("Unread notification error:", error.message);
        return;
      }

      if (active) {
        setUnreadCount(count || 0);
      }
    };

    fetchUnreadCount();

    const channel = supabase
      .channel(`navbar-notifications-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          fetchUnreadCount();
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [user]);

  const handleSearch = (event) => {
    event.preventDefault();

    const term = searchTerm.trim();

    if (!term) return;

    navigate(`/search?q=${encodeURIComponent(term)}`);
    setSearchTerm("");
  };

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error("Logout error:", error.message);
      alert("Unable to log out. Please try again.");
      return;
    }

    navigate("/login", { replace: true });
  };

  const userName =
    profile?.full_name ||
    user?.user_metadata?.full_name ||
    user?.email ||
    "User";

  return (
    <header className="navbar">
      <form
        className="navbar-search"
        onSubmit={handleSearch}
      >
        <button
          type="submit"
          className="navbar-search-button"
          aria-label="Search Connectly"
          title="Search"
        >
          <Search size={19} />
        </button>

        <input
          type="text"
          placeholder="Search Connectly..."
          value={searchTerm}
          onChange={(event) => setSearchTerm(event.target.value)}
        />
      </form>

      <div className="navbar-profile">
        <button
          type="button"
          className="navbar-notification-button"
          onClick={() => navigate("/notifications")}
          title="Notifications"
          aria-label={`Notifications, ${unreadCount} unread`}
        >
          <Bell size={21} />

          {unreadCount > 0 && (
            <span className="navbar-notification-badge">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>

        <div className="navbar-user-info">
          {profile?.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt="Profile"
              className="navbar-avatar"
            />
          ) : (
            <UserCircle size={28} />
          )}

          <span>{userName}</span>
        </div>

        <button
          type="button"
          className="navbar-logout"
          onClick={handleLogout}
          title="Logout"
        >
          <LogOut size={18} />
          <span>Logout</span>
        </button>
      </div>
    </header>
  );
}

export default Navbar;
