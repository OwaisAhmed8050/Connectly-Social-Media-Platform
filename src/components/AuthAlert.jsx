function AuthAlert({ title, message, onClose }) {
  return (
    <div className="auth-alert-backdrop">
      <section
        className="auth-alert"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="auth-alert-title"
        aria-describedby="auth-alert-message"
      >
        <h2 id="auth-alert-title">{title}</h2>
        <p id="auth-alert-message">{message}</p>
        <button
          type="button"
          className="auth-alert-button"
          onClick={onClose}
          autoFocus
        >
          OK
        </button>
      </section>
    </div>
  );
}

export default AuthAlert;
