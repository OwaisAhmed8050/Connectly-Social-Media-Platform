
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  UserRound,
  CalendarDays,
  Image as ImageIcon,
  ArrowLeft,
  UserPlus,
  UserCheck,
  UserMinus,
  Check,
  X,
  Clock,
} from "lucide-react";

import { supabase } from "../services/supabase.js";
import { ensureProfileName } from "../services/profileService.js";
import { useAuth } from "../context/AuthContext.jsx";
import "../styles/user-profile.css";

async function getRelationship(currentUserId, profileUserId) {
  const { data, error } = await supabase
    .from("friend_requests")
    .select("id, requester_id, recipient_id, status")
    .or(
      `and(requester_id.eq.${currentUserId},recipient_id.eq.${profileUserId}),and(requester_id.eq.${profileUserId},recipient_id.eq.${currentUserId})`
    );

  if (error) {
    throw error;
  }

  const requests = data || [];

  const accepted = requests.find(
    (request) => request.status === "accepted"
  );

  if (accepted) {
    return { type: "friends", requestId: accepted.id };
  }

  const incoming = requests.find(
    (request) =>
      request.status === "pending" &&
      request.requester_id === profileUserId &&
      request.recipient_id === currentUserId
  );

  if (incoming) {
    return { type: "incoming", requestId: incoming.id };
  }

  const outgoing = requests.find(
    (request) =>
      request.status === "pending" &&
      request.requester_id === currentUserId &&
      request.recipient_id === profileUserId
  );

  if (outgoing) {
    return { type: "outgoing", requestId: outgoing.id };
  }

  return { type: "none", requestId: null };
}

function UserProfile() {
  const { userId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [profile, setProfile] = useState(null);
  const [posts, setPosts] = useState([]);
  const [relationship, setRelationship] = useState({
    type: "none",
    requestId: null,
  });

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState("");
  const [actionMessage, setActionMessage] = useState("");

  useEffect(() => {
    if (user && userId === user.id) {
      navigate("/profile", { replace: true });
      return;
    }

    let active = true;

    const fetchUserProfile = async () => {
      setLoading(true);
      setError("");

      const { data: profileData, error: profileError } =
        await supabase
          .from("profiles")
          .select(
            "id, full_name, username, bio, avatar_url, updated_at"
          )
          .eq("id", userId)
          .maybeSingle();

      if (profileError) {
        console.error("Profile error:", profileError.message);

        if (active) {
          setError("Unable to load this profile.");
          setLoading(false);
        }

        return;
      }

      if (!profileData) {
        if (active) {
          setError("This user profile could not be found.");
          setLoading(false);
        }

        return;
      }

      const { data: postsData, error: postsError } =
        await supabase
          .from("posts")
          .select(
            "id, user_id, author_name, content, image_url, created_at"
          )
          .eq("user_id", userId)
          .order("created_at", { ascending: false });

      if (postsError) {
        console.error("User posts error:", postsError.message);
      }

      let currentRelationship = {
        type: "none",
        requestId: null,
      };

      try {
        currentRelationship = await getRelationship(
          user.id,
          userId
        );
      } catch (relationshipError) {
        console.error(
          "Friendship status error:",
          relationshipError.message
        );
      }

      if (active) {
        setProfile(profileData);
        setPosts(postsData || []);
        setRelationship(currentRelationship);
        setLoading(false);
      }
    };

    if (userId && user) {
      fetchUserProfile();
    }

    return () => {
      active = false;
    };
  }, [userId, user, navigate]);

  const handleFriendAction = async (action) => {
    if (!user || !userId || actionLoading) return;

    setActionLoading(true);
    setActionMessage("");

    try {
      if (action === "add") {
        await ensureProfileName(user);

        const { error } = await supabase
          .from("friend_requests")
          .insert({
            requester_id: user.id,
            recipient_id: userId,
            status: "pending",
          });

        if (error) throw error;

        setRelationship({ type: "outgoing", requestId: null });
        setActionMessage("Friend request sent.");
      }

      if (
        action === "cancel" ||
        action === "decline" ||
        action === "remove"
      ) {
        if (!relationship.requestId) {
          throw new Error("Friend request could not be identified.");
        }

        const { error } = await supabase
          .from("friend_requests")
          .delete()
          .eq("id", relationship.requestId);

        if (error) throw error;

        setRelationship({ type: "none", requestId: null });

        if (action === "cancel") {
          setActionMessage("Friend request cancelled.");
        } else if (action === "decline") {
          setActionMessage("Friend request declined.");
        } else {
          setActionMessage("Friend removed.");
        }
      }

      if (action === "accept") {
        if (!relationship.requestId) {
          throw new Error("Friend request could not be identified.");
        }

        const { error } = await supabase
          .from("friend_requests")
          .update({ status: "accepted" })
          .eq("id", relationship.requestId)
          .eq("recipient_id", user.id)
          .eq("status", "pending");

        if (error) throw error;

        setRelationship({
          type: "friends",
          requestId: relationship.requestId,
        });

        setActionMessage("You are now friends.");
      }
    } catch (actionError) {
      console.error("Friend action error:", actionError.message);
      setActionMessage(
        actionError.message || "Unable to complete this action."
      );
    } finally {
      setActionLoading(false);
    }
  };

  const displayName =
    profile?.full_name ||
    profile?.username ||
    "Connectly User";

  const formatDate = (date) => {
    if (!date) return "";

    return new Date(date).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  };

  const renderFriendButton = () => {
    switch (relationship.type) {
      case "friends":
        return (
          <button
            type="button"
            className="friend-action-button friends-button"
            onClick={() => {
              if (window.confirm("Remove this friend?")) {
                handleFriendAction("remove");
              }
            }}
            disabled={actionLoading}
          >
            <UserCheck size={18} />
            Friends
            <UserMinus size={16} />
          </button>
        );

      case "outgoing":
        return (
          <button
            type="button"
            className="friend-action-button pending-button"
            onClick={() => handleFriendAction("cancel")}
            disabled={actionLoading}
          >
            <Clock size={18} />
            {actionLoading ? "Please wait..." : "Request Sent"}
          </button>
        );

      case "incoming":
        return (
          <div className="friend-request-actions">
            <button
              type="button"
              className="friend-action-button accept-button"
              onClick={() => handleFriendAction("accept")}
              disabled={actionLoading}
            >
              <Check size={18} />
              Accept
            </button>

            <button
              type="button"
              className="friend-action-button decline-button"
              onClick={() => handleFriendAction("decline")}
              disabled={actionLoading}
            >
              <X size={18} />
              Decline
            </button>
          </div>
        );

      default:
        return (
          <button
            type="button"
            className="friend-action-button add-friend-button"
            onClick={() => handleFriendAction("add")}
            disabled={actionLoading}
          >
            <UserPlus size={18} />
            {actionLoading ? "Sending..." : "Add Friend"}
          </button>
        );
    }
  };

  return (
    <main className="dashboard-main user-profile-main">
      <div className="user-profile-container">
        <button
          className="user-profile-back"
          type="button"
          onClick={() => navigate(-1)}
        >
          <ArrowLeft size={18} />
          Back
        </button>

        {loading ? (
          <div className="user-profile-message">
            Loading profile...
          </div>
        ) : error ? (
          <div className="user-profile-message user-profile-error">
            {error}
          </div>
        ) : profile ? (
          <>
            <section className="public-profile-card">
              <div className="public-profile-cover" />

              <div className="public-profile-details">
                <div className="public-profile-avatar">
                  {profile.avatar_url ? (
                    <img
                      src={profile.avatar_url}
                      alt={displayName}
                    />
                  ) : (
                    <UserRound size={48} />
                  )}
                </div>

                <div className="public-profile-info">
                  <h1>{displayName}</h1>

                  {profile.username && (
                    <p className="public-profile-username">
                      @{profile.username}
                    </p>
                  )}

                  <p className="public-profile-bio">
                    {profile.bio || "No bio added yet."}
                  </p>

                  <div className="public-profile-meta">
                    <span>
                      <ImageIcon size={17} />
                      {posts.length}{" "}
                      {posts.length === 1 ? "Post" : "Posts"}
                    </span>

                    {profile.updated_at && (
                      <span>
                        <CalendarDays size={17} />
                        Profile updated {formatDate(profile.updated_at)}
                      </span>
                    )}
                  </div>

                  <div className="public-profile-friend-action">
                    {renderFriendButton()}
                  </div>

                  {actionMessage && (
                    <p className="friend-action-message">
                      {actionMessage}
                    </p>
                  )}
                </div>
              </div>
            </section>

            <section className="public-posts-section">
              <div className="public-posts-heading">
                <h2>Posts</h2>
                <span>{posts.length} total</span>
              </div>

              {posts.length === 0 ? (
                <div className="public-no-posts">
                  <ImageIcon size={38} />
                  <h3>No posts yet</h3>
                  <p>This user hasn't shared any posts.</p>
                </div>
              ) : (
                <div className="public-posts-list">
                  {posts.map((post) => (
                    <article
                      className="public-post-card"
                      key={post.id}
                    >
                      <div className="public-post-header">
                        {profile.avatar_url ? (
                          <img
                            src={profile.avatar_url}
                            alt={displayName}
                            className="public-post-avatar"
                          />
                        ) : (
                          <div className="public-post-avatar public-post-avatar-fallback">
                            <UserRound size={21} />
                          </div>
                        )}

                        <div>
                          <h3>{displayName}</h3>
                          <span>{formatDate(post.created_at)}</span>
                        </div>
                      </div>

                      {post.content && (
                        <p className="public-post-content">
                          {post.content}
                        </p>
                      )}

                      {post.image_url && (
                        <img
                          src={post.image_url}
                          alt="Post"
                          className="public-post-image"
                        />
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        ) : null}
      </div>
    </main>
  );
}

export default UserProfile;
