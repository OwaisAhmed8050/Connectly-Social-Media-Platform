import { useEffect, useState } from "react";
import {
  Camera,
  UserCircle,
  Save,
  Pencil,
  Image as ImageIcon,
} from "lucide-react";
import { supabase } from "../services/supabase.js";
import { useAuth } from "../context/useAuth.js";
import PostFeed from "../components/feed/PostFeed.jsx";
import "../styles/profile.css";

function Profile() {
  const { user } = useAuth();

  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [selectedImage, setSelectedImage] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [hasProfile, setHasProfile] = useState(false);
  const [isEditing, setIsEditing] = useState(true);
  const [savedProfile, setSavedProfile] = useState(null);
  const [posts, setPosts] = useState([]);
  const [postsLoading, setPostsLoading] = useState(true);
  const [postsError, setPostsError] = useState("");

  useEffect(() => {
    if (!user) return;

    let active = true;

    const fetchProfile = async () => {
      const [profileResult, postsResult] = await Promise.all([
        supabase
          .from("profiles")
          .select("*")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("posts")
          .select("*")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false }),
      ]);

      if (!active) return;

      if (profileResult.error) {
        console.error("Profile loading error:", profileResult.error.message);
        setMessage("Unable to load your profile.");
      } else if (profileResult.data) {
        const profileValues = {
          fullName: profileResult.data.full_name || "",
          username: profileResult.data.username || "",
          bio: profileResult.data.bio || "",
          avatarUrl: profileResult.data.avatar_url || "",
        };

        setHasProfile(true);
        setIsEditing(false);
        setSavedProfile(profileValues);
        setFullName(profileValues.fullName);
        setUsername(profileValues.username);
        setBio(profileValues.bio);
        setAvatarUrl(profileValues.avatarUrl);
      } else {
        setFullName(user.user_metadata?.full_name || "");
      }

      if (postsResult.error) {
        console.error("Profile posts loading error:", postsResult.error.message);
        setPostsError("Unable to load your posts.");
      } else {
        setPosts(postsResult.data || []);
      }

      setLoading(false);
      setPostsLoading(false);
    };

    fetchProfile();

    return () => {
      active = false;
    };
  }, [user]);

  const handleImageChange = (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setMessage("Please select a valid image.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setMessage("Image size must be less than 5 MB.");
      return;
    }

    setSelectedImage(file);
    setAvatarUrl(URL.createObjectURL(file));
    setMessage("");
  };

  const uploadAvatar = async () => {
    if (!selectedImage) return avatarUrl;

    const fileExtension =
      selectedImage.name.split(".").pop()?.toLowerCase() || "jpg";

    const filePath = `${user.id}/${Date.now()}.${fileExtension}`;

    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(filePath, selectedImage, {
        upsert: true,
        contentType: selectedImage.type,
      });

    if (uploadError) {
      throw uploadError;
    }

    const { data } = supabase.storage
      .from("avatars")
      .getPublicUrl(filePath);

    return data.publicUrl;
  };

  const handleSave = async (event) => {
    event.preventDefault();

    if (!fullName.trim()) {
      setMessage("Please enter your full name.");
      return;
    }

    setSaving(true);
    setMessage("");

    try {
      const uploadedAvatar = await uploadAvatar();

      const cleanUsername = username.trim()
        ? username.trim().replace(/^@/, "")
        : null;

      const { error } = await supabase
        .from("profiles")
        .upsert(
          {
            id: user.id,
            full_name: fullName.trim(),
            username: cleanUsername,
            bio: bio.trim(),
            avatar_url: uploadedAvatar || null,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "id" }
        );

      if (error) throw error;

      setAvatarUrl(uploadedAvatar);
      setSelectedImage(null);
      setHasProfile(true);
      setIsEditing(false);
      setSavedProfile({
        fullName: fullName.trim(),
        username: cleanUsername || "",
        bio: bio.trim(),
        avatarUrl: uploadedAvatar || "",
      });
      setMessage("Profile updated successfully!");
    } catch (error) {
      console.error("Profile save error:", error.message);

      if (error.code === "23505") {
        setMessage("This username is already taken.");
      } else {
        setMessage(error.message || "Unable to update profile.");
      }
    }

    setSaving(false);
  };

  const handleUpdatePost = async (postId, content) => {
    const { data, error } = await supabase
      .from("posts")
      .update({ content })
      .eq("id", postId)
      .eq("user_id", user.id)
      .select()
      .single();

    if (error) {
      console.error("Profile post update error:", error.message);
      return false;
    }

    setPosts((previous) =>
      previous.map((post) => (post.id === postId ? data : post))
    );
    return true;
  };

  const handleDeletePost = async (post) => {
    const { error } = await supabase
      .from("posts")
      .delete()
      .eq("id", post.id)
      .eq("user_id", user.id);

    if (error) {
      console.error("Profile post deletion error:", error.message);
      return false;
    }

    setPosts((previous) =>
      previous.filter((item) => item.id !== post.id)
    );
    return true;
  };

  if (loading) {
    return <div className="profile-loading">Loading profile...</div>;
  }

  return (
    <main className="dashboard-main profile-main">
      <div className="profile-heading">
        <h1>My Profile</h1>
        <p>Manage your personal information.</p>
      </div>

      {hasProfile && !isEditing ? (
        <section className="profile-card profile-summary-card">
          <div className="profile-cover">
            <div className="profile-avatar-wrapper">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={fullName || "Profile"}
                  className="profile-avatar-image"
                />
              ) : (
                <UserCircle size={100} className="profile-default-avatar" />
              )}
            </div>
          </div>

          <div className="profile-summary">
            <div className="profile-email">
              <strong>{fullName}</strong>
              <span>{user.email}</span>
            </div>

            {username && <p className="profile-summary-username">@{username}</p>}
            <p className="profile-summary-bio">{bio || "No bio added yet."}</p>

            <button
              type="button"
              className="profile-save-button"
              onClick={() => {
                setIsEditing(true);
                setMessage("");
              }}
            >
              <Pencil size={18} />
              Edit Profile
            </button>
          </div>
        </section>
      ) : (
        <form className="profile-card" onSubmit={handleSave}>
          <div className="profile-cover">
            <div className="profile-avatar-wrapper">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt="Profile"
                  className="profile-avatar-image"
                />
              ) : (
                <UserCircle size={100} className="profile-default-avatar" />
              )}

              <label
                htmlFor="profile-image"
                className="profile-camera-button"
                title="Change profile picture"
              >
                <Camera size={18} />
              </label>

              <input
                id="profile-image"
                type="file"
                accept="image/*"
                onChange={handleImageChange}
                hidden
              />
            </div>
          </div>

          <div className="profile-form">
            <div className="profile-email">
              <strong>{user.email}</strong>
              <span>Account email</span>
            </div>

            <div className="profile-field">
              <label>Full Name</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter your full name"
                required
              />
            </div>

            <div className="profile-field">
              <label>Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Choose a username"
              />
            </div>

            <div className="profile-field">
              <label>Bio</label>
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell people something about yourself..."
                rows="4"
                maxLength="250"
              />
              <small>{bio.length}/250 characters</small>
            </div>

            {message && <p className="profile-message">{message}</p>}

            <button
              type="submit"
              className="profile-save-button"
              disabled={saving}
            >
              <Save size={18} />
              {saving ? "Saving..." : "Save Profile"}
            </button>

            {hasProfile && (
              <button
                type="button"
                className="profile-cancel-button"
                onClick={() => {
                  if (savedProfile) {
                    setFullName(savedProfile.fullName);
                    setUsername(savedProfile.username);
                    setBio(savedProfile.bio);
                    setAvatarUrl(savedProfile.avatarUrl);
                  }
                  if (selectedImage && avatarUrl.startsWith("blob:")) {
                    URL.revokeObjectURL(avatarUrl);
                  }
                  setSelectedImage(null);
                  setIsEditing(false);
                  setMessage("");
                }}
                disabled={saving}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      )}

      <section className="profile-posts-section">
        <div className="profile-posts-heading">
          <h2>My Posts</h2>
          <span>{posts.length} {posts.length === 1 ? "post" : "posts"}</span>
        </div>

        {postsError ? (
          <p className="error-message">{postsError}</p>
        ) : postsLoading ? (
          <p className="profile-posts-status">Loading your posts...</p>
        ) : posts.length === 0 ? (
          <div className="profile-no-posts">
            <ImageIcon size={38} />
            <h3>No posts yet</h3>
            <p>Your posts will appear here after you share them.</p>
          </div>
        ) : (
          <PostFeed
            posts={posts}
            onUpdatePost={handleUpdatePost}
            onDeletePost={handleDeletePost}
          />
        )}
      </section>
    </main>
  );
}

export default Profile;