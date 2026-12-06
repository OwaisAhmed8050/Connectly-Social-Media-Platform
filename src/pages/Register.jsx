
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Users, Eye, EyeOff } from "lucide-react";
import { supabase } from "../services/supabase";
import AuthAlert from "../components/AuthAlert.jsx";
import "../styles/auth.css";

function Register() {
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [alert, setAlert] = useState(null);

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
  });

  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleRegister = async (e) => {
    e.preventDefault();

    if (formData.password.length < 6) {
      setAlert({
        title: "Check your password",
        message: "Password must contain at least 6 characters.",
      });
      return;
    }

    setLoading(true);

    const { error } = await supabase.auth.signUp({
      email: formData.email,
      password: formData.password,
      options: {
        data: {
          full_name: formData.name,
        },
      },
    });

    setLoading(false);

    if (error) {
      setAlert({
        title: "Unable to create account",
        message: error.message,
      });
      return;
    }

    setAlert({
      title: "Registration successful",
      message:
        "Check your email if confirmation is required.",
      redirect: true,
    });
  };

  const closeAlert = () => {
    const shouldRedirect = alert?.redirect;
    setAlert(null);

    if (shouldRedirect) {
      navigate("/login");
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-left">
        <div className="brand">
          <Users size={35} />
          <h1>Connectly</h1>
        </div>

        <h2>Your people. Your moments. Your community.</h2>

        <p>
          Join Connectly and start sharing your
          experiences with friends.
        </p>
      </div>

      <div className="auth-right">
        <div className="auth-card">
          <h2>Create Account</h2>

          <p className="auth-subtitle">
            Join our community today
          </p>

          <form onSubmit={handleRegister}>
            <label>Full Name</label>

            <input
              type="text"
              name="name"
              placeholder="Enter your full name"
              value={formData.name}
              onChange={handleChange}
              required
            />

            <label>Email Address</label>

            <input
              type="email"
              name="email"
              placeholder="Enter your email"
              value={formData.email}
              onChange={handleChange}
              required
            />

            <label>Password</label>

            <div className="password-field">
              <input
                type={showPassword ? "text" : "password"}
                name="password"
                placeholder="Create a password"
                value={formData.password}
                onChange={handleChange}
                required
                minLength={6}
              />

              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? <EyeOff /> : <Eye />}
              </button>
            </div>

            <button
              type="submit"
              className="auth-button"
              disabled={loading}
            >
              {loading ? "Creating Account..." : "Create Account"}
            </button>
          </form>

          <p className="auth-footer">
            Already have an account?
            <Link to="/login"> Login</Link>
          </p>
        </div>
      </div>

      {alert && (
        <AuthAlert
          title={alert.title}
          message={alert.message}
          onClose={closeAlert}
        />
      )}
    </div>
  );
}

export default Register;
