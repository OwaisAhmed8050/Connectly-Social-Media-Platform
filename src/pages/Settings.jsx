
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  UserRound,
  Lock,
  LogOut,
  ShieldCheck,
  Save,
  KeyRound,
  Moon,
  Sun,
} from "lucide-react";

import { supabase } from "../services/supabase.js";
import { useAuth } from "../context/AuthContext.jsx";
import "../styles/settings.css";

function Settings() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [profile, setProfile] = useState({
    full_name: "",
    username: "",
    bio: "",
  });

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const [isDarkMode, setIsDarkMode] = useState(
    () => localStorage.getItem("connectly-theme") === "dark"
  );

  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState("");

  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");

  const [logoutError, setLogoutError] = useState("");

  useEffect(() => {
    document.body.classList.toggle("dark-theme", isDarkMode);
    localStorage.setItem(
      "connectly-theme",
      isDarkMode ? "dark" : "light"
    );
  }, [isDarkMode]);

  useEffect(() => {
    if (user) {
      fetchProfile();
    }
  }, [user]);

  const fetchProfile = async () => {
    setLoading(true);

    const { data, error } = await supabase
      .from("profiles")
      .select("full_name, username, bio")
      .eq("id", user.id)
      .maybeSingle();

    if (error) {
      console.error("Settings profile error:", error.message);
      setProfileError("Unable to load your profile information.");
    } else if (data) {
      setProfile({
        full_name: data.full_name || "",
        username: data.username || "",
        bio: data.bio || "",
      });
    }

    setLoading(false);
  };

  const handleProfileChange = (event) => {
    const { name, value } = event.target;

    setProfile((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSaveProfile = async (event) => {
    event.preventDefault();

    setProfileMessage("");
    setProfileError("");

    const fullName = profile.full_name.trim();
    const username = profile.username.trim().toLowerCase();
    const bio = profile.bio.trim();

    if (!fullName) {
      setProfileError("Full name is required.");
      return;
    }

    if (!username) {
      setProfileError("Username is required.");
      return;
    }

    if (!/^[a-z0-9_.]+$/.test(username)) {
      setProfileError(
        "Username can contain lowercase letters, numbers, underscores and periods only."
      );
      return;
    }

    setSavingProfile(true);

    const { error } = await supabase
      .from("profiles")
      .upsert(
        {
          id: user.id,
          full_name: fullName,
          username,
          bio,
          updated_at: new Date().toISOString(),
        },
        {
          onConflict: "id",
        }
      );

    if (error) {
      console.error("Save profile error:", error.message);

      if (error.code === "23505") {
        setProfileError("This username is already taken.");
      } else {
        setProfileError(
          "Unable to update your profile. Please try again."
        );
      }
    } else {
      setProfile({
        full_name: fullName,
        username,
        bio,
      });

      setProfileMessage("Profile settings updated successfully.");
    }

    setSavingProfile(false);
  };

  const handleChangePassword = async (event) => {
    event.preventDefault();

    setPasswordMessage("");
    setPasswordError("");

    if (password.length < 6) {
      setPasswordError(
        "Your password must contain at least 6 characters."
      );
      return;
    }

    if (password !== confirmPassword) {
      setPasswordError("Passwords do not match.");
      return;
    }

    setChangingPassword(true);

    const { error } = await supabase.auth.updateUser({
      password,
    });

    if (error) {
      console.error("Password update error:", error.message);
      setPasswordError(error.message);
    } else {
      setPasswordMessage("Password changed successfully.");
      setPassword("");
      setConfirmPassword("");
    }

    setChangingPassword(false);
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    setLogoutError("");

    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error("Logout error:", error.message);
      setLogoutError("Unable to log out. Please try again.");
      setLoggingOut(false);
      return;
    }

    navigate("/login", { replace: true });
  };

  return (
    <main className="dashboard-main settings-main">
      <div className="settings-heading">
        <h1>Settings</h1>
        <p>Manage your account and preferences.</p>
      </div>

      <section className="settings-card settings-theme-card">
        <div className="settings-card-heading">
          <div className="settings-icon">
            {isDarkMode ? <Moon size={21} /> : <Sun size={21} />}
          </div>

          <div>
            <h2>Appearance</h2>
            <p>Choose how Connectly looks on your device.</p>
          </div>
        </div>

        <div className="settings-theme-row">
          <div>
            <h3>{isDarkMode ? "Dark Mode" : "Light Mode"}</h3>
            <p>
              {isDarkMode
                ? "Purple and black theme with white text."
                : "Use the default light appearance."}
            </p>
          </div>

          <button
            type="button"
            className={`settings-theme-toggle ${
              isDarkMode ? "active" : ""
            }`}
            role="switch"
            aria-checked={isDarkMode}
            aria-label="Toggle dark mode"
            onClick={() => setIsDarkMode((previous) => !previous)}
          >
            <span />
          </button>
        </div>
      </section>

      {loading ? (
        <p className="settings-loading">
          Loading account settings...
        </p>
      ) : (
        <>
          <section className="settings-card">
            <div className="settings-card-heading">
              <div className="settings-icon">
                <UserRound size={21} />
              </div>

              <div>
                <h2>Account Information</h2>
                <p>Manage your personal profile details.</p>
              </div>
            </div>

            <form className="settings-form" onSubmit={handleSaveProfile}>
              <div className="settings-field">
                <label>Email Address</label>
                <input
                  type="email"
                  value={user?.email || ""}
                  disabled
                />
                <small>
                  Your email address is managed by your login account.
                </small>
              </div>

              <div className="settings-field">
                <label htmlFor="settings-full-name">Full Name</label>
                <input
                  id="settings-full-name"
                  type="text"
                  name="full_name"
                  value={profile.full_name}
                  onChange={handleProfileChange}
                  placeholder="Enter your full name"
                  maxLength={80}
                  required
                />
              </div>

              <div className="settings-field">
                <label htmlFor="settings-username">Username</label>
                <input
                  id="settings-username"
                  type="text"
                  name="username"
                  value={profile.username}
                  onChange={handleProfileChange}
                  placeholder="Enter your username"
                  maxLength={30}
                  required
                />
                <small>
                  Use lowercase letters, numbers, underscores or periods.
                </small>
              </div>

              <div className="settings-field">
                <label htmlFor="settings-bio">Bio</label>
                <textarea
                  id="settings-bio"
                  name="bio"
                  value={profile.bio}
                  onChange={handleProfileChange}
                  placeholder="Write something about yourself"
                  rows={4}
                  maxLength={250}
                />
                <small>{profile.bio.length}/250 characters</small>
              </div>

              {profileError && (
                <p className="settings-error">{profileError}</p>
              )}

              {profileMessage && (
                <p className="settings-success">{profileMessage}</p>
              )}

              <button
                type="submit"
                className="settings-primary-button"
                disabled={savingProfile}
              >
                <Save size={17} />
                {savingProfile ? "Saving..." : "Save Changes"}
              </button>
            </form>
          </section>

          <section className="settings-card">
            <div className="settings-card-heading">
              <div className="settings-icon">
                <Lock size={21} />
              </div>

              <div>
                <h2>Change Password</h2>
                <p>Choose a new password for your account.</p>
              </div>
            </div>

            <form
              className="settings-form"
              onSubmit={handleChangePassword}
            >
              <div className="settings-field">
                <label htmlFor="settings-password">New Password</label>
                <input
                  id="settings-password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter new password"
                  minLength={6}
                  autoComplete="new-password"
                  required
                />
              </div>

              <div className="settings-field">
                <label htmlFor="settings-confirm-password">
                  Confirm New Password
                </label>
                <input
                  id="settings-confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(event) =>
                    setConfirmPassword(event.target.value)
                  }
                  placeholder="Confirm new password"
                  minLength={6}
                  autoComplete="new-password"
                  required
                />
              </div>

              {passwordError && (
                <p className="settings-error">{passwordError}</p>
              )}

              {passwordMessage && (
                <p className="settings-success">{passwordMessage}</p>
              )}

              <button
                type="submit"
                className="settings-primary-button"
                disabled={changingPassword}
              >
                <KeyRound size={17} />
                {changingPassword ? "Updating..." : "Update Password"}
              </button>
            </form>
          </section>

          <section className="settings-card">
            <div className="settings-card-heading">
              <div className="settings-icon">
                <ShieldCheck size={21} />
              </div>

              <div>
                <h2>Privacy and Security</h2>
                <p>Information about your account privacy.</p>
              </div>
            </div>

            <div className="settings-privacy-content">
              <h3>Profile visibility</h3>
              <p>
                Your Connectly profile and posts are currently
                discoverable by authenticated users. Your account
                data is protected by the Supabase security policies
                configured for this application.
              </p>

              <h3>Account security</h3>
              <p>
                Never share your password with anyone. Use the
                Change Password section above to update it.
              </p>
            </div>
          </section>

          <section className="settings-card settings-logout-card">
            <div className="settings-card-heading">
              <div className="settings-icon settings-logout-icon">
                <LogOut size={21} />
              </div>

              <div>
                <h2>Logout</h2>
                <p>Sign out of your Connectly account.</p>
              </div>
            </div>

            {logoutError && (
              <p className="settings-error">{logoutError}</p>
            )}

            <button
              type="button"
              className="settings-logout-button"
              onClick={handleLogout}
              disabled={loggingOut}
            >
              <LogOut size={17} />
              {loggingOut ? "Logging out..." : "Logout"}
            </button>
          </section>
        </>
      )}
    </main>
  );
}

export default Settings;
