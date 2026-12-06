import { useEffect, useRef, useState } from "react";
import { Search, LogOut, Bell, X } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { supabase } from "../../services/supabase.js";
import { useAuth } from "../../context/useAuth.js";

// Remembers the last profile / unread count per user while the app is open,
// so the navbar paints instantly when you move between pages or remount.
const profileCache = new Map();
const unreadCache = new Map();

function Navbar() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const searchInputRef = useRef(null);

  // Depend on the id only: a new `user` object with the same id
  // (token refresh, tab focus) must not trigger new requests.
  const userId = user?.id ?? null;

  const [profile, setProfile] = useState(
    () => (userId ? profileCache.get(userId) ?? null : null)
  );
  const [unreadCount, setUnreadCount] = useState(
    () => (userId ? unreadCache.get(userId) ?? 0 : 0)
  );
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    if (!userId) {
      setProfile(null);
      return;
    }

    let active = true;

    // show the cached profile immediately, refresh in the background
    setProfile(profileCache.get(userId) ?? null);

    const fetchProfile = async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("full_name, username, avatar_url")
        .eq("id", userId)
        .maybeSingle();

      if (error) {
        console.error("Navbar profile error:", error.message);
        return;
      }

      if (active) {
        profileCache.set(userId, data);
        setProfile(data);
      }
    };

    fetchProfile();

    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      setUnreadCount(0);
      return;
    }

    let active = true;

    setUnreadCount(unreadCache.get(userId) ?? 0);

    const fetchUnreadCount = async () => {
      const { count, error } = await supabase
        .from("notifications")
        .select("*", {
          count: "exact",
          head: true,
        })
        .eq("user_id", userId)
        .eq("is_read", false);

      if (error) {
        console.error("Unread notification error:", error.message);
        return;
      }

      if (active) {
        unreadCache.set(userId, count || 0);
        setUnreadCount(count || 0);
      }
    };

    fetchUnreadCount();

    const channel = supabase
      .channel(`navbar-notifications-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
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
  }, [userId]);

  // Press "/" anywhere to jump to the search box
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      const target = event.target;
      const tag = target?.tagName;

      if (tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable) {
        return;
      }

      event.preventDefault();
      searchInputRef.current?.focus();
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleSearch = (event) => {
    event.preventDefault();

    const term = searchTerm.trim();

    if (!term) return;

    navigate(`/search?q=${encodeURIComponent(term)}`);
    setSearchTerm("");
  };

  const handleClearSearch = () => {
    setSearchTerm("");
    searchInputRef.current?.focus();
  };

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error("Logout error:", error.message);
      alert("Unable to log out. Please try again.");
      return;
    }

    profileCache.clear();
    unreadCache.clear();

    navigate("/login", { replace: true });
  };

  const userName =
    profile?.full_name ||
    user?.user_metadata?.full_name ||
    user?.email ||
    "User";

  const userInitial = userName.trim().charAt(0).toUpperCase() || "U";

  return (
    <header className="navbar">
      <form
        className="navbar-search"
        onSubmit={handleSearch}
        role="search"
      >
        <button
          type="submit"
          className="navbar-search-button"
          aria-label="Search Connectly"
          title="Search"
        >
          <Search size={18} />
        </button>

        <input
          ref={searchInputRef}
          type="text"
          placeholder="Search people, posts, ideas..."
          aria-label="Search Connectly"
          value={searchTerm}
          onChange={(event) => setSearchTerm(event.target.value)}
        />

        {searchTerm ? (
          <button
            type="button"
            className="navbar-search-clear"
            onClick={handleClearSearch}
            aria-label="Clear search"
            title="Clear"
          >
            <X size={15} />
          </button>
        ) : (
          <kbd className="navbar-search-kbd" aria-hidden="true">
            /
          </kbd>
        )}
      </form>

      <div className="navbar-profile">
        <button
          type="button"
          className={`navbar-notification-button${
            unreadCount > 0 ? " has-unread" : ""
          }`}
          onClick={() => navigate("/notifications")}
          title="Notifications"
          aria-label={`Notifications, ${unreadCount} unread`}
        >
          <Bell size={20} />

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
              alt={userName}
              className="navbar-avatar"
              decoding="async"
            />
          ) : (
            <span className="navbar-avatar navbar-avatar-fallback" aria-hidden="true">
              {userInitial}
            </span>
          )}

          <div className="navbar-user-text">
            <span className="navbar-user-name">{userName}</span>
            {profile?.username && (
              <span className="navbar-user-handle">@{profile.username}</span>
            )}
          </div>
        </div>

        <button
          type="button"
          className="navbar-logout"
          onClick={handleLogout}
          title="Logout"
          aria-label="Logout"
        >
          <LogOut size={17} />
          <span className="navbar-logout-label">Logout</span>
        </button>
      </div>
    </header>
  );
}

export default Navbar;