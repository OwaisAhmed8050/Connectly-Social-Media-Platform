
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bell,
  UserCircle,
  UserPlus,
  UserCheck,
  Heart,
  MessageCircle,
  CheckCheck,
} from "lucide-react";

import Sidebar from "../components/layout/Sidebar.jsx";
import Navbar from "../components/layout/Navbar.jsx";
import { supabase } from "../services/supabase.js";
import { useAuth } from "../context/useAuth.js";
import "../styles/Notification.css";

function Notifications() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;

    let active = true;

    const fetchNotifications = async () => {
      const { data, error } = await supabase
        .from("notifications")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (!active) return;

      if (error) {
        console.error("Notifications error:", error.message);
        setError("Unable to load notifications.");
        setLoading(false);
        return;
      }

      const actorIds = [
        ...new Set(
          (data || [])
            .map((item) => item.actor_id)
            .filter(Boolean)
        ),
      ];

      let profilesMap = {};

      if (actorIds.length > 0) {
        const { data: profiles, error: profileError } = await supabase
          .from("profiles")
          .select("id, full_name, username, avatar_url")
          .in("id", actorIds);

        if (!active) return;

        if (profileError) {
          console.error("Profile fetch error:", profileError.message);
        } else {
          profilesMap = Object.fromEntries(
            (profiles || []).map((profile) => [
              profile.id,
              profile,
            ])
          );
        }
      }

      const updatedNotifications = (data || []).map((item) => ({
        ...item,
        actor: profilesMap[item.actor_id] || null,
      }));

      setNotifications(updatedNotifications);
      setLoading(false);
    };

    fetchNotifications();

    return () => {
      active = false;
    };
  }, [user]);

  const markAsRead = async (notificationId) => {
    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", notificationId)
      .eq("user_id", user.id);

    if (error) {
      console.error("Mark read error:", error.message);
      return;
    }

    setNotifications((previous) =>
      previous.map((item) =>
        item.id === notificationId
          ? { ...item, is_read: true }
          : item
      )
    );
  };

  const resolvePostId = async (notification) => {
    const directPostId =
      notification.post_id ||
      notification.postId ||
      notification.related_post_id ||
      notification.relatedPostId ||
      notification.target_post_id;

    if (directPostId) return directPostId;

    const interactionTable =
      notification.type === "like" ? "post_likes" : "post_comments";
    const { data: interactions, error: interactionsError } =
      await supabase
        .from(interactionTable)
        .select("*")
        .eq("user_id", notification.actor_id)
        .limit(100);

    if (interactionsError) {
      console.error("Notification post lookup error:", interactionsError.message);
      setError("Unable to find the post for this notification.");
      return null;
    }

    const postIds = [
      ...new Set((interactions || []).map((item) => item.post_id).filter(Boolean)),
    ];

    if (postIds.length === 0) {
      setError("The post for this notification could not be found.");
      return null;
    }

    const { data: ownPosts, error: postsError } = await supabase
      .from("posts")
      .select("id")
      .eq("user_id", user.id)
      .in("id", postIds);

    if (postsError) {
      console.error("Notification post lookup error:", postsError.message);
      setError("Unable to find the post for this notification.");
      return null;
    }

    const ownPostIds = new Set((ownPosts || []).map((post) => post.id));
    const matchingInteractions = (interactions || []).filter((item) =>
      ownPostIds.has(item.post_id)
    );

    if (matchingInteractions.length === 0) {
      setError("The post for this notification could not be found.");
      return null;
    }

    const notificationTime = Date.parse(notification.created_at);
    matchingInteractions.sort((first, second) => {
      const firstTime = Date.parse(first.created_at);
      const secondTime = Date.parse(second.created_at);

      if (Number.isNaN(notificationTime)) {
        const firstSortTime = Number.isNaN(firstTime)
          ? Number.NEGATIVE_INFINITY
          : firstTime;
        const secondSortTime = Number.isNaN(secondTime)
          ? Number.NEGATIVE_INFINITY
          : secondTime;

        return secondSortTime - firstSortTime;
      }

      const firstDistance = Number.isNaN(firstTime)
        ? Number.POSITIVE_INFINITY
        : Math.abs(firstTime - notificationTime);
      const secondDistance = Number.isNaN(secondTime)
        ? Number.POSITIVE_INFINITY
        : Math.abs(secondTime - notificationTime);

      return firstDistance - secondDistance;
    });

    return matchingInteractions[0].post_id;
  };

  const openPost = async (notification) => {
    const postId = await resolvePostId(notification);
    if (!postId) return;

    if (!notification.is_read) {
      await markAsRead(notification.id);
    }

    navigate(`/home?post=${encodeURIComponent(postId)}`);
  };

  const markAllAsRead = async () => {
    const unreadIds = notifications
      .filter((item) => !item.is_read)
      .map((item) => item.id);

    if (unreadIds.length === 0) return;

    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", user.id)
      .eq("is_read", false);

    if (error) {
      console.error("Mark all read error:", error.message);
      setError("Unable to mark notifications as read.");
      return;
    }

    setNotifications((previous) =>
      previous.map((item) => ({
        ...item,
        is_read: true,
      }))
    );
  };

  const getIcon = (type) => {
    switch (type) {
      case "friend_request":
        return <UserPlus size={20} />;
      case "friend_accepted":
        return <UserCheck size={20} />;
      case "like":
        return <Heart size={20} />;
      case "comment":
        return <MessageCircle size={20} />;
      default:
        return <Bell size={20} />;
    }
  };

  const getActorName = (notification) => {
    return (
      notification.actor?.full_name ||
      notification.actor?.username ||
      "Connectly User"
    );
  };

  const formatDate = (date) => {
    return new Date(date).toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const unreadCount = notifications.filter(
    (item) => !item.is_read
  ).length;

  return (
    <div className="dashboard-layout">
      <Sidebar />

      <div className="dashboard-content">
        <Navbar />

        <main className="dashboard-main notifications-main">
          <div className="notifications-header">
            <div>
              <h1>Notifications</h1>
              <p>Stay updated with your Connectly activity.</p>
            </div>

            {unreadCount > 0 && (
              <button
                className="mark-all-button"
                onClick={markAllAsRead}
                type="button"
              >
                <CheckCheck size={17} />
                Mark all as read
              </button>
            )}
          </div>

          {error && (
            <p className="error-message">{error}</p>
          )}

          {loading ? (
            <p className="notifications-status">
              Loading notifications...
            </p>
          ) : notifications.length === 0 ? (
            <div className="empty-notifications">
              <Bell size={42} />
              <h3>No notifications yet</h3>
              <p>
                When someone interacts with you, it will appear here.
              </p>
            </div>
          ) : (
            <div className="notifications-list">
              {notifications.map((notification) => (
                <div
                  className={`notification-card ${
                    !notification.is_read ? "unread" : ""
                  }`}
                  key={notification.id}
                >
                  <div className="notification-avatar">
                    {notification.actor?.avatar_url ? (
                      <img
                        src={notification.actor.avatar_url}
                        alt={getActorName(notification)}
                      />
                    ) : (
                      <UserCircle size={38} />
                    )}
                  </div>

                  <div className="notification-content">
                    {["like", "comment"].includes(notification.type) ? (
                      <button
                        type="button"
                        className="notification-post-link"
                        onClick={() => openPost(notification)}
                      >
                        <p>
                          <strong>{getActorName(notification)}</strong>{" "}
                          {notification.message}
                        </p>
                        <span>{formatDate(notification.created_at)}</span>
                      </button>
                    ) : (
                      <>
                        <p>
                          <strong>{getActorName(notification)}</strong>{" "}
                          {notification.message}
                        </p>
                        <span>{formatDate(notification.created_at)}</span>
                      </>
                    )}

                    {!notification.is_read && (
                      <button
                        className="mark-read-button"
                        type="button"
                        onClick={() =>
                          markAsRead(notification.id)
                        }
                      >
                        Mark as read
                      </button>
                    )}
                  </div>

                  <div className="notification-type-icon">
                    {getIcon(notification.type)}
                  </div>

                  {!notification.is_read && (
                    <span className="unread-dot"></span>
                  )}
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default Notifications;
