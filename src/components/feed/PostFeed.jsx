
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import {
  Heart,
  MessageCircle,
  Copy,
  Bookmark,
  BookmarkCheck,
  Send,
  Pencil,
  Trash2,
  Check,
  X,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

import { supabase } from "../../services/supabase.js";
import { useAuth } from "../../context/AuthContext.jsx";

function PostFeed({ posts = [], onUpdatePost, onDeletePost }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const targetPostId = searchParams.get("post");

  const [likes, setLikes] = useState({});
  const [likedPosts, setLikedPosts] = useState({});
  const [comments, setComments] = useState({});
  const [commentInputs, setCommentInputs] = useState({});
  const [profiles, setProfiles] = useState({});
  const [loadingActivity, setLoadingActivity] = useState(true);
  const [actionError, setActionError] = useState("");

  const [editingPostId, setEditingPostId] = useState(null);
  const [editContent, setEditContent] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [expandedComments, setExpandedComments] = useState({});
  const [processingLikes, setProcessingLikes] = useState({});
  const [sendingComments, setSendingComments] = useState({});

  // Bookmark states
  const [savedPosts, setSavedPosts] = useState({});
  const [showSavedOnly, setShowSavedOnly] = useState(false);

  // Toast notification
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (!targetPostId) return;

    const targetPost = document.getElementById(`post-${targetPostId}`);
    if (!targetPost) return;

    targetPost.scrollIntoView({ behavior: "smooth", block: "center" });
    targetPost.classList.add("post-highlighted");

    const timeout = window.setTimeout(() => {
      targetPost.classList.remove("post-highlighted");
    }, 3000);

    return () => window.clearTimeout(timeout);
  }, [loadingActivity, posts, targetPostId]);

  const storageKey = user?.id
    ? `connectly-bookmarks-${user.id}`
    : null;

  // Load bookmarks for the current user
  useEffect(() => {
    if (!storageKey) {
      setSavedPosts({});
      setShowSavedOnly(false);
      return;
    }

    try {
      const storedBookmarks = localStorage.getItem(storageKey);
      const parsedBookmarks = storedBookmarks
        ? JSON.parse(storedBookmarks)
        : {};

      setSavedPosts(
        parsedBookmarks &&
        typeof parsedBookmarks === "object" &&
        !Array.isArray(parsedBookmarks)
          ? parsedBookmarks
          : {}
      );
    } catch (error) {
      console.error("Unable to load bookmarks:", error);
      setSavedPosts({});
    }

    setShowSavedOnly(false);
  }, [storageKey]);

  // Automatically remove toast notifications
  useEffect(() => {
    if (!toast) return;

    const timer = window.setTimeout(() => {
      setToast(null);
    }, 2500);

    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = (message, type = "success") => {
    setToast({ message, type });
  };

  const openProfile = (userId) => {
    if (!userId) return;
    navigate(`/profile/${userId}`);
  };

  // Fetch likes, comments and profiles
  useEffect(() => {
    let active = true;

    const fetchActivity = async () => {
      if (!posts.length || !user) {
        setLikes({});
        setLikedPosts({});
        setComments({});
        setProfiles({});
        setLoadingActivity(false);
        return;
      }

      setLoadingActivity(true);
      setActionError("");

      const postIds = posts.map((post) => post.id);

      const [likesResult, commentsResult] = await Promise.all([
        supabase
          .from("post_likes")
          .select("post_id, user_id")
          .in("post_id", postIds),

        supabase
          .from("post_comments")
          .select("*")
          .in("post_id", postIds)
          .order("created_at", { ascending: true }),
      ]);

      if (!active) return;

      if (likesResult.error || commentsResult.error) {
        console.error(
          "Feed loading error:",
          likesResult.error || commentsResult.error
        );

        setActionError("Unable to load some post information.");
        setLoadingActivity(false);
        return;
      }

      const likeCounts = {};
      const userLikes = {};
      const commentLists = {};
      const profileMap = {};

      posts.forEach((post) => {
        likeCounts[post.id] = 0;
        commentLists[post.id] = [];
      });

      likesResult.data.forEach((like) => {
        likeCounts[like.post_id] =
          (likeCounts[like.post_id] || 0) + 1;

        if (like.user_id === user.id) {
          userLikes[like.post_id] = true;
        }
      });

      commentsResult.data.forEach((comment) => {
        if (!commentLists[comment.post_id]) {
          commentLists[comment.post_id] = [];
        }

        commentLists[comment.post_id].push(comment);
      });

      const userIds = [
        ...new Set([
          ...posts.map((post) => post.user_id),
          ...commentsResult.data.map((comment) => comment.user_id),
          user.id,
        ].filter(Boolean)),
      ];

      let profilesError = null;

      if (userIds.length > 0) {
        const profilesResult = await supabase
          .from("profiles")
          .select("id, full_name, username, avatar_url")
          .in("id", userIds);

        if (!active) return;

        profilesError = profilesResult.error;

        if (!profilesError) {
          profilesResult.data.forEach((profile) => {
            profileMap[profile.id] = profile;
          });
        }
      }

      if (profilesError) {
        console.error("Profile loading error:", profilesError);
        setActionError("Some profile information could not be loaded.");
      }

      setLikes(likeCounts);
      setLikedPosts(userLikes);
      setComments(commentLists);
      setProfiles(profileMap);
      setLoadingActivity(false);
    };

    fetchActivity();

    return () => {
      active = false;
    };
  }, [posts, user]);

  // Bookmark or remove a bookmark
  const toggleBookmark = (postId) => {
    if (!user || !storageKey) return;

    const isSaved = Boolean(savedPosts[postId]);
    const updatedBookmarks = { ...savedPosts };

    if (isSaved) {
      delete updatedBookmarks[postId];
    } else {
      updatedBookmarks[postId] = true;
    }

    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify(updatedBookmarks)
      );

      setSavedPosts(updatedBookmarks);

      showToast(
        isSaved ? "Bookmark removed." : "Post saved successfully."
      );
    } catch (error) {
      console.error("Unable to save bookmark:", error);
      showToast("Unable to update bookmark.", "error");
    }
  };

  // Copy post link
  const handleShare = async (postId) => {
    const postUrl = `${window.location.origin}/home?post=${postId}`;

    try {
      await navigator.clipboard.writeText(postUrl);

      setActionError("");
      showToast("Post link copied!");
    } catch (error) {
      console.error("Copy link error:", error);
      showToast("Unable to copy the post link.", "error");
    }
  };

  // Like or unlike a post
  const handleLike = async (postId) => {
    if (!user || loadingActivity || processingLikes[postId]) return;

    setProcessingLikes((previous) => ({
      ...previous,
      [postId]: true,
    }));

    setActionError("");

    const isLiked = Boolean(likedPosts[postId]);

    const { error } = isLiked
      ? await supabase
          .from("post_likes")
          .delete()
          .eq("post_id", postId)
          .eq("user_id", user.id)
      : await supabase
          .from("post_likes")
          .insert({
            post_id: postId,
            user_id: user.id,
          });

    if (error) {
      console.error("Like error:", error.message);

      setActionError(
        isLiked
          ? "Unable to remove like."
          : "Unable to like this post."
      );
    } else {
      setLikedPosts((previous) => ({
        ...previous,
        [postId]: !isLiked,
      }));

      setLikes((previous) => ({
        ...previous,
        [postId]: Math.max(
          0,
          (previous[postId] || 0) + (isLiked ? -1 : 1)
        ),
      }));
    }

    setProcessingLikes((previous) => ({
      ...previous,
      [postId]: false,
    }));
  };

  // Add a comment
  const handleComment = async (postId) => {
    const content = commentInputs[postId]?.trim();

    if (!content || !user || sendingComments[postId]) return;

    setSendingComments((previous) => ({
      ...previous,
      [postId]: true,
    }));

    setActionError("");

    const authorName =
      profiles[user.id]?.full_name ||
      user.user_metadata?.full_name ||
      user.email ||
      "User";

    const { data, error } = await supabase
      .from("post_comments")
      .insert({
        post_id: postId,
        user_id: user.id,
        author_name: authorName,
        content,
      })
      .select()
      .single();

    if (error) {
      console.error("Comment error:", error.message);
      setActionError("Unable to add your comment.");
    } else {
      setComments((previous) => ({
        ...previous,
        [postId]: [...(previous[postId] || []), data],
      }));

      setCommentInputs((previous) => ({
        ...previous,
        [postId]: "",
      }));

      setExpandedComments((previous) => ({
        ...previous,
        [postId]: true,
      }));
    }

    setSendingComments((previous) => ({
      ...previous,
      [postId]: false,
    }));
  };

  // Edit post
  const startEditing = (post) => {
    setEditingPostId(post.id);
    setEditContent(post.content || "");
    setActionError("");
  };

  const saveEdit = async (postId) => {
    const content = editContent.trim();

    if (!content || !onUpdatePost || savingEdit) return;

    setSavingEdit(true);
    setActionError("");

    const success = await onUpdatePost(postId, content);

    setSavingEdit(false);

    if (success) {
      setEditingPostId(null);
      setEditContent("");
    } else {
      setActionError("Unable to update your post. Please try again.");
    }
  };

  const cancelEditing = () => {
    setEditingPostId(null);
    setEditContent("");
    setActionError("");
  };

  // Delete post
  const deletePost = async (post) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this post? This action cannot be undone."
    );

    if (!confirmed || !onDeletePost) return;

    setActionError("");

    const success = await onDeletePost(post);

    if (!success) {
      setActionError("Unable to delete your post. Please try again.");
    }
  };

  const toggleComments = (postId) => {
    setExpandedComments((previous) => ({
      ...previous,
      [postId]: !previous[postId],
    }));
  };

  const formatDate = (date) => {
    if (!date) return "";

    return new Date(date).toLocaleString([], {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const renderSkeleton = () => (
    <div className="post-skeleton" aria-hidden="true">
      <div className="skeleton-header">
        <div className="skeleton-avatar" />

        <div className="skeleton-author">
          <div className="skeleton-line skeleton-name" />
          <div className="skeleton-line skeleton-date" />
        </div>
      </div>

      <div className="skeleton-line skeleton-content" />
      <div className="skeleton-line skeleton-content short" />

      <div className="skeleton-image" />

      <div className="skeleton-stats">
        <div className="skeleton-line skeleton-small" />
        <div className="skeleton-line skeleton-small" />
      </div>

      <div className="skeleton-actions">
        <div className="skeleton-line skeleton-action" />
        <div className="skeleton-line skeleton-action" />
        <div className="skeleton-line skeleton-action" />
      </div>
    </div>
  );

  const profileButtonStyle = {
    background: "none",
    border: "none",
    padding: 0,
    margin: 0,
    color: "inherit",
    font: "inherit",
    cursor: "pointer",
    textAlign: "left",
  };

  const visiblePosts = showSavedOnly
    ? posts.filter((post) => savedPosts[post.id])
    : posts;

  const savedCount = Object.keys(savedPosts).length;

  return (
    <div className="post-feed">
      <div className="post-feed-heading">
        <h3>Recent Posts</h3>
        <span>{posts.length} posts</span>
      </div>

      <div className="saved-posts-toolbar">
        <button
          type="button"
          className={`saved-posts-toggle ${showSavedOnly ? "active" : ""}`}
          onClick={() => setShowSavedOnly((previous) => !previous)}
        >
          {showSavedOnly ? (
            <BookmarkCheck size={17} />
          ) : (
            <Bookmark size={17} />
          )}

          {showSavedOnly ? "Show All Posts" : "Saved Posts"}

          <span>{savedCount}</span>
        </button>
      </div>

      {toast && (
        <div
          className={`post-toast ${toast.type}`}
          role="status"
          aria-live="polite"
        >
          {toast.type === "success" ? (
            <Check size={16} />
          ) : (
            <X size={16} />
          )}

          {toast.message}
        </div>
      )}

      {actionError && (
        <div className="error-message">
          {actionError}
        </div>
      )}

      {posts.length === 0 ? (
        <div className="feed-empty">
          <MessageCircle size={36} />
          <h4>No posts yet</h4>
          <p>Be the first to share something with your friends!</p>
        </div>
      ) : loadingActivity ? (
        <div className="post-skeleton-list">
          {renderSkeleton()}
          {renderSkeleton()}
        </div>
      ) : visiblePosts.length === 0 ? (
        <div className="feed-empty">
          <Bookmark size={36} />
          <h4>No saved posts</h4>
          <p>Bookmark posts to find them here later.</p>
        </div>
      ) : (
        visiblePosts.map((post) => {
          const profile = profiles[post.user_id];

          const authorName =
            profile?.full_name ||
            post.author_name ||
            "User";

          const avatarUrl = profile?.avatar_url;
          const initial = authorName.charAt(0).toUpperCase();

          const postComments = comments[post.id] || [];

          const isOwnPost = post.user_id === user?.id;
          const isEditing = editingPostId === post.id;
          const isLiked = Boolean(likedPosts[post.id]);
          const isSaved = Boolean(savedPosts[post.id]);
          const isExpanded = Boolean(expandedComments[post.id]);

          return (
            <article className="post-card" id={`post-${post.id}`} key={post.id}>
              <div className="post-header">
                <button
                  type="button"
                  className="post-avatar"
                  style={{
                    ...profileButtonStyle,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    overflow: "hidden",
                  }}
                  onClick={() => openProfile(post.user_id)}
                  aria-label={`Open ${authorName}'s profile`}
                  title={`View ${authorName}'s profile`}
                >
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={authorName}
                      className="post-avatar-image"
                    />
                  ) : (
                    initial
                  )}
                </button>

                <div className="post-author-info">
                  <h4>
                    <button
                      type="button"
                      style={profileButtonStyle}
                      onClick={() => openProfile(post.user_id)}
                      title={`View ${authorName}'s profile`}
                    >
                      {authorName}
                    </button>
                  </h4>

                  {profile?.username && (
                    <span className="post-username">
                      @{profile.username}
                    </span>
                  )}

                  <span className="post-date">
                    {formatDate(post.created_at)}
                  </span>
                </div>

                {isOwnPost && !isEditing && (
                  <div className="post-owner-actions">
                    <button
                      type="button"
                      className="post-edit-button"
                      onClick={() => startEditing(post)}
                      title="Edit post"
                    >
                      <Pencil size={16} />
                      Edit
                    </button>

                    <button
                      type="button"
                      className="post-delete-button"
                      onClick={() => deletePost(post)}
                      title="Delete post"
                    >
                      <Trash2 size={16} />
                      Delete
                    </button>
                  </div>
                )}
              </div>

              {isEditing ? (
                <div className="post-edit-area">
                  <textarea
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    placeholder="Write something..."
                    rows={4}
                    maxLength={2000}
                  />

                  <div className="post-edit-actions">
                    <span>{editContent.length}/2000</span>

                    <button
                      type="button"
                      className="post-save-button"
                      onClick={() => saveEdit(post.id)}
                      disabled={savingEdit || !editContent.trim()}
                    >
                      <Check size={17} />
                      {savingEdit ? "Saving..." : "Save"}
                    </button>

                    <button
                      type="button"
                      className="post-cancel-button"
                      onClick={cancelEditing}
                      disabled={savingEdit}
                    >
                      <X size={17} />
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                post.content && (
                  <p className="post-content">{post.content}</p>
                )
              )}

              {post.image_url && (
                <div className="post-image-container">
                  <img
                    src={post.image_url}
                    alt="Post attachment"
                    className="post-image"
                    loading="lazy"
                  />
                </div>
              )}

              <div className="post-stats">
                <span>
                  <Heart size={15} />
                  {likes[post.id] || 0} likes
                </span>

                <button
                  type="button"
                  onClick={() => toggleComments(post.id)}
                >
                  {postComments.length} comments
                </button>
              </div>

              <div className="post-actions">
                <button
                  type="button"
                  onClick={() => handleLike(post.id)}
                  className={isLiked ? "liked" : ""}
                  disabled={loadingActivity || processingLikes[post.id]}
                >
                  <Heart
                    size={19}
                    fill={isLiked ? "currentColor" : "none"}
                  />
                  {isLiked ? "Liked" : "Like"}
                </button>

                <button
                  type="button"
                  onClick={() => toggleComments(post.id)}
                >
                  <MessageCircle size={19} />
                  Comment
                  {isExpanded ? (
                    <ChevronUp size={15} />
                  ) : (
                    <ChevronDown size={15} />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleShare(post.id)}
                >
                  <Copy size={18} />
                  Copy link
                </button>

                <button
                  type="button"
                  className={`post-bookmark-button ${isSaved ? "saved" : ""}`}
                  onClick={() => toggleBookmark(post.id)}
                  title={isSaved ? "Remove bookmark" : "Bookmark post"}
                  aria-label={isSaved ? "Remove bookmark" : "Bookmark post"}
                >
                  {isSaved ? (
                    <BookmarkCheck size={19} />
                  ) : (
                    <Bookmark size={19} />
                  )}
                  {isSaved ? "Saved" : "Save"}
                </button>
              </div>

              {isExpanded && (
                <div className="comment-section">
                  <div className="comment-list">
                    {postComments.length === 0 ? (
                      <p className="no-comments">
                        No comments yet. Start the conversation!
                      </p>
                    ) : (
                      postComments.map((comment) => {
                        const commentProfile = profiles[comment.user_id];

                        const commentAuthor =
                          commentProfile?.full_name ||
                          comment.author_name ||
                          "User";

                        return (
                          <div
                            className="comment-item"
                            key={comment.id}
                          >
                            <button
                              type="button"
                              className="comment-avatar"
                              style={{
                                ...profileButtonStyle,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                overflow: "hidden",
                              }}
                              onClick={() => openProfile(comment.user_id)}
                              aria-label={`Open ${commentAuthor}'s profile`}
                              title={`View ${commentAuthor}'s profile`}
                            >
                              {commentProfile?.avatar_url ? (
                                <img
                                  src={commentProfile.avatar_url}
                                  alt={commentAuthor}
                                />
                              ) : (
                                commentAuthor.charAt(0).toUpperCase()
                              )}
                            </button>

                            <div className="comment-bubble">
                              <strong>
                                <button
                                  type="button"
                                  style={profileButtonStyle}
                                  onClick={() => openProfile(comment.user_id)}
                                  title={`View ${commentAuthor}'s profile`}
                                >
                                  {commentAuthor}
                                </button>
                              </strong>

                              {commentProfile?.username && (
                                <span className="comment-username">
                                  @{commentProfile.username}
                                </span>
                              )}

                              <p>{comment.content}</p>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="comment-input">
                    <input
                      type="text"
                      placeholder="Write a comment..."
                      value={commentInputs[post.id] || ""}
                      maxLength={500}
                      onChange={(e) =>
                        setCommentInputs((previous) => ({
                          ...previous,
                          [post.id]: e.target.value,
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          handleComment(post.id);
                        }
                      }}
                    />

                    <button
                      type="button"
                      onClick={() => handleComment(post.id)}
                      disabled={
                        !commentInputs[post.id]?.trim() ||
                        sendingComments[post.id]
                      }
                      title="Send comment"
                    >
                      <Send size={17} />
                    </button>
                  </div>
                </div>
              )}
            </article>
          );
        })
      )}
    </div>
  );
}

export default PostFeed;
