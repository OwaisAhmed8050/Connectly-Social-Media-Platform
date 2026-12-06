import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";

import {
  Home,
  Search,
  Users,
  MessageCircle,
  Bell,
  UserRound,
  Settings,
  UsersRound,
} from "lucide-react";

import { supabase } from "../../services/supabase.js";
import { useAuth } from "../../context/AuthContext.jsx";

let nextSidebarChannelId = 0;

function Sidebar() {
  const { user } = useAuth();

  const [unreadCount, setUnreadCount] = useState({
    userId: null,
    count: 0,
  });

  useEffect(() => {
    if (!user) {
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
        console.error(
          "Notification count error:",
          error.message
        );
        return;
      }

      if (active) {
        setUnreadCount({
          userId: user.id,
          count: count || 0,
        });
      }
    };

    fetchUnreadCount();

    const channel = supabase
      .channel(`sidebar-notifications-${user.id}-${++nextSidebarChannelId}`)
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

  const menuItems = [
    {
      name: "Home",
      path: "/home",
      icon: Home,
    },
    {
      name: "Search",
      path: "/search",
      icon: Search,
    },
    {
      name: "Friends",
      path: "/friends",
      icon: Users,
    },
    {
      name: "Messages",
      path: "/messages",
      icon: MessageCircle,
    },
    {
      name: "Notifications",
      path: "/notifications",
      icon: Bell,
      badge:
        unreadCount.userId === user?.id
          ? unreadCount.count
          : 0,
    },
    {
      name: "Profile",
      path: "/profile",
      icon: UserRound,
    },
    {
      name: "Settings",
      path: "/settings",
      icon: Settings,
    },
  ];

  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <UsersRound size={29} />
        <h2>Connectly</h2>
      </div>

      <nav className="sidebar-nav">
        {menuItems.map((item) => {
          const Icon = item.icon;

          return (
            <NavLink
              key={item.name}
              to={item.path}
              aria-label={item.name}
              title={item.name}
              className={({ isActive }) =>
                isActive
                  ? "sidebar-link active"
                  : "sidebar-link"
              }
            >
              <Icon size={20} />

              <span>{item.name}</span>

              {item.badge > 0 && (
                <span className="sidebar-notification-badge">
                  {item.badge > 99 ? "99+" : item.badge}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>
    </aside>
  );
}

export default Sidebar;