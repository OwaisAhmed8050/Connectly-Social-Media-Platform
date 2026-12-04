
import { useCallback, useEffect, useState } from "react";
import { Users, Globe, UserRound, RefreshCw } from "lucide-react";

import Sidebar from "../components/layout/Sidebar.jsx";
import Navbar from "../components/layout/Navbar.jsx";
import CreatePost from "../components/feed/CreatePost.jsx";
import PostFeed from "../components/feed/PostFeed.jsx";

import { supabase } from "../services/supabase.js";
import { useAuth } from "../context/AuthContext.jsx";

import "../styles/dashboard.css";

function Home() {
  const { user } = useAuth();

  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");
  const [refreshing, setRefreshing] = useState(false);

  const fetchPosts = useCallback(
    async (showLoader = true) => {
      if (!user) {
        setPosts([]);
        setLoading(false);
        return;
      }

      if (showLoader) {
        setLoading(true);
      }

      setError("");

      try {
        let query = supabase
          .from("posts")
          .select("*")
          .order("created_at", { ascending: false });

        if (activeFilter === "mine") {
          query = query.eq("user_id", user.id);
        }

        if (activeFilter === "friends") {
          const { data: requests, error: requestsError } =
            await supabase
              .from("friend_requests")
              .select("requester_id, recipient_id")
              .eq("status", "accepted")
              .or(
                `requester_id.eq.${user.id},recipient_id.eq.${user.id}`
              );

          if (requestsError) {
            throw requestsError;
          }

          const friendIds = (requests || []).map((request) =>
            request.requester_id === user.id
              ? request.recipient_id
              : request.requester_id
          );

          if (friendIds.length === 0) {
            setPosts([]);
            return;
          }

          query = query.in("user_id", friendIds);
        }

        const { data, error: postsError } = await query;

        if (postsError) {
          throw postsError;
        }

        setPosts(data || []);
      } catch (fetchError) {
        console.error("Fetch posts error:", fetchError.message);
        setError("Unable to load posts. Please try again.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user, activeFilter]
  );

  useEffect(() => {
    let active = true;

    const loadPosts = async () => {
      if (!user) {
        setPosts([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");

      try {
        let query = supabase
          .from("posts")
          .select("*")
          .order("created_at", { ascending: false });

        if (activeFilter === "mine") {
          query = query.eq("user_id", user.id);
        }

        if (activeFilter === "friends") {
          const { data: requests, error: requestsError } =
            await supabase
              .from("friend_requests")
              .select("requester_id, recipient_id")
              .eq("status", "accepted")
              .or(
                `requester_id.eq.${user.id},recipient_id.eq.${user.id}`
              );

          if (requestsError) {
            throw requestsError;
          }

          const friendIds = (requests || []).map((request) =>
            request.requester_id === user.id
              ? request.recipient_id
              : request.requester_id
          );

          if (friendIds.length === 0) {
            if (active) {
              setPosts([]);
            }
            return;
          }

          query = query.in("user_id", friendIds);
        }

        const { data, error: postsError } = await query;

        if (postsError) {
          throw postsError;
        }

        if (active) {
          setPosts(data || []);
        }
      } catch (fetchError) {
        console.error("Fetch posts error:", fetchError.message);

        if (active) {
          setError("Unable to load posts. Please try again.");
        }
      } finally {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    };

    loadPosts();

    if (!user) return () => {
      active = false;
    };

    const channel = supabase
      .channel(`home-posts-${user.id}-${activeFilter}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "posts",
        },
        () => {
          if (active) {
            fetchPosts(false);
          }
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [user, activeFilter, fetchPosts]);

  const handleNewPost = async (content, imageFile) => {
    if (!user) {
      setError("Please log in to create a post.");
      return false;
    }

    setError("");

    let imageUrl = null;
    let uploadedFilePath = null;

    try {
      if (imageFile) {
        const extension = imageFile.name
          .split(".")
          .pop()
          ?.toLowerCase();

        const safeExtension = /^[a-z0-9]+$/.test(extension || "")
          ? extension
          : "jpg";

        uploadedFilePath =
          `${user.id}/${crypto.randomUUID()}.${safeExtension}`;

        const { error: uploadError } = await supabase.storage
          .from("post-images")
          .upload(uploadedFilePath, imageFile, {
            cacheControl: "3600",
            upsert: false,
            contentType: imageFile.type,
          });

        if (uploadError) {
          throw uploadError;
        }

        const { data: publicUrlData } = supabase.storage
          .from("post-images")
          .getPublicUrl(uploadedFilePath);

        imageUrl = publicUrlData.publicUrl;
      }

      const authorName =
        user.user_metadata?.full_name ||
        user.email ||
        "User";

      const { data, error: insertError } = await supabase
        .from("posts")
        .insert({
          user_id: user.id,
          author_name: authorName,
          content: content || "",
          image_url: imageUrl,
        })
        .select()
        .single();

      if (insertError) {
        throw insertError;
      }

      if (activeFilter !== "friends") {
        setPosts((previousPosts) => [
          data,
          ...previousPosts.filter((post) => post.id !== data.id),
        ]);
      }

      setError("");
      return true;
    } catch (postError) {
      console.error("Create post error:", postError.message || postError);

      if (uploadedFilePath) {
        const { error: cleanupError } = await supabase.storage
          .from("post-images")
          .remove([uploadedFilePath]);

        if (cleanupError) {
          console.error("Image cleanup error:", cleanupError.message);
        }
      }

      setError(
        imageFile
          ? "Unable to publish your post or upload its image. Please try again."
          : "Unable to publish your post. Please try again."
      );

      return false;
    }
  };

  const handleUpdatePost = async (postId, newContent) => {
    const { data, error: updateError } = await supabase
      .from("posts")
      .update({
        content: newContent,
      })
      .eq("id", postId)
      .eq("user_id", user.id)
      .select()
      .single();

    if (updateError) {
      console.error("Update post error:", updateError.message);
      return false;
    }

    setPosts((previousPosts) =>
      previousPosts.map((post) =>
        post.id === postId ? data : post
      )
    );

    return true;
  };

  const handleDeletePost = async (post) => {
    const { error: deleteError } = await supabase
      .from("posts")
      .delete()
      .eq("id", post.id)
      .eq("user_id", user.id);

    if (deleteError) {
      console.error("Delete post error:", deleteError.message);
      return false;
    }

    setPosts((previousPosts) =>
      previousPosts.filter((item) => item.id !== post.id)
    );

    if (post.image_url) {
      try {
        const marker = "/storage/v1/object/public/post-images/";
        const imagePath = post.image_url.split(marker)[1];

        if (imagePath) {
          const decodedPath = decodeURIComponent(imagePath);

          const { error: storageError } = await supabase.storage
            .from("post-images")
            .remove([decodedPath]);

          if (storageError) {
            console.error(
              "Image cleanup error:",
              storageError.message
            );
          }
        }
      } catch (storageError) {
        console.error("Image cleanup error:", storageError);
      }
    }

    return true;
  };

  const handleRefresh = () => {
    setRefreshing(true);
    fetchPosts(false);
  };

  const filters = [
    {
      id: "all",
      label: "All Posts",
      icon: Globe,
    },
    {
      id: "friends",
      label: "Friends",
      icon: Users,
    },
    {
      id: "mine",
      label: "My Posts",
      icon: UserRound,
    },
  ];

  return (
    <div className="dashboard-layout">
      <Sidebar />

      <div className="dashboard-content">
        <Navbar />

        <main className="dashboard-main">
          <div className="home-feed-heading">
            <div>
              <h1>Welcome to Connectly</h1>
              <p>Your community, your connections, your moments.</p>
            </div>

            <button
              type="button"
              className="home-refresh-button"
              onClick={handleRefresh}
              disabled={refreshing}
              title="Refresh feed"
            >
              <RefreshCw
                size={17}
                className={refreshing ? "refresh-spinning" : ""}
              />
              Refresh
            </button>
          </div>

          <CreatePost onCreatePost={handleNewPost} />

          {error && (
            <p className="error-message">{error}</p>
          )}

          <div className="feed-filter-bar">
            {filters.map((filter) => {
              const Icon = filter.icon;

              return (
                <button
                  key={filter.id}
                  type="button"
                  className={
                    activeFilter === filter.id
                      ? "feed-filter-button active"
                      : "feed-filter-button"
                  }
                  onClick={() => setActiveFilter(filter.id)}
                >
                  <Icon size={18} />
                  {filter.label}
                </button>
              );
            })}
          </div>

          {loading ? (
            <p>Loading posts...</p>
          ) : (
            <PostFeed
              posts={posts}
              onUpdatePost={handleUpdatePost}
              onDeletePost={handleDeletePost}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default Home;
