
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Users } from "lucide-react";
import { supabase } from "../services/supabase";
import AuthAlert from "../components/AuthAlert.jsx";
import "../styles/auth.css";

function Login() {
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [authAlert, setAuthAlert] = useState(null);

  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();

    if (loading) return;

    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        setAuthAlert({
          title: "Unable to log in",
          message: error.message,
        });
        return;
      }

      if (data.user) {
        navigate("/home", { replace: true });
      }
    } catch (error) {
      console.error("Login error:", error);
      setAuthAlert({
        title: "Unable to log in",
        message: "Please try again.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-left">
        <div className="brand">
          <Users size={35} />
          <h1>Connectly</h1>
        </div>

        <h2>Connect with people who matter.</h2>

        <p>
          Share your moments, discover new friends and
          stay connected with everyone.
        </p>
      </div>

      <div className="auth-right">
        <div className="auth-card">
          <h2>Welcome Back!</h2>

          <p className="auth-subtitle">
            Login to continue to Connectly
          </p>

          <form onSubmit={handleLogin}>
            <label>Email Address</label>

            <input
              type="email"
              placeholder="Enter your email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <label>Password</label>

            <div className="password-field">
              <input
                type={showPassword ? "text" : "password"}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />

              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((prev) => !prev)}
              >
                {showPassword ? <EyeOff /> : <Eye />}
              </button>
            </div>

            <button
              type="submit"
              className="auth-button"
              disabled={loading}
            >
              {loading ? "Logging in..." : "Login"}
            </button>
          </form>

          <p className="auth-footer">
            Don't have an account?
            <Link to="/register"> Create Account</Link>
          </p>
        </div>
      </div>

      {authAlert && (
        <AuthAlert
          title={authAlert.title}
          message={authAlert.message}
          onClose={() => setAuthAlert(null)}
        />
      )}
    </div>
  );
}

export default Login;
