import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { UserRound } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { profileApi } from "../services/api";
import { formatDateTime } from "../utils/formatters";
import { ErrorBanner, LoadingState } from "../components/StatusStates";
import ThemeToggle from "../components/ThemeToggle";
import ChangePasswordForm from "../components/ChangePasswordForm";

export default function ProfilePage() {
  const { updateUser, githubConnection } = useAuth();
  const [profile, setProfile] = useState(null);
  const [name, setName] = useState("");
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    profileApi.get(controller.signal).then((data) => {
      setProfile(data);
      setName(data.displayName || "");
    }).catch((err) => {
      if (err.name !== "AbortError") setError(err.message);
    });
    return () => controller.abort();
  }, [attempt]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    setSaving(true);
    try {
      const data = await profileApi.update({ displayName: name.trim() || null });
      setProfile(data);
      setName(data.displayName || "");
      updateUser(data);
      setSaved(true);
    } catch (err) {
      setError(err.message || "Could not save your profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div><h1 className="page-title">Your profile</h1><p className="page-subtitle">Manage your account and workspace preferences.</p></div>
      </div>
      <div className="profile-grid">
        <section className="card">
          <h2 className="card-title"><UserRound size={18} aria-hidden="true" /> Account details</h2>
          {error && <ErrorBanner message={error} onRetry={!profile ? () => setAttempt((n) => n + 1) : undefined} />}
          {!profile && !error && <LoadingState label="Loading profile..." />}
          {profile && <form onSubmit={handleSubmit} className="profile-form">
            <div className="form-field">
              <label className="form-label" htmlFor="display-name">Display name</label>
              <input id="display-name" className="input" value={name} maxLength={80} onChange={(event) => { setName(event.target.value); setSaved(false); }} placeholder="Your name" autoComplete="name" />
              <span className="form-hint">Shown in your workspace. Leave blank to use your email.</span>
            </div>
            <div className="form-field">
              <span className="form-label">Email address</span>
              <span>{profile.email}</span>
            </div>
            <div className="form-field">
              <span className="form-label">Member since</span>
              <span>{formatDateTime(profile.createdAt)}</span>
            </div>
            <div><button className="btn btn-primary" type="submit" disabled={saving}>{saving ? "Saving..." : "Save profile"}</button></div>
            {saved && <p className="success-text" role="status">Profile saved.</p>}
          </form>}
        </section>
        <section className="card profile-form">
          <h2 className="card-title">Preferences</h2>
          <div className="form-field"><span className="form-label">Appearance</span><ThemeToggle /></div>
          <div className="form-field">
            <span className="form-label">GitHub account</span>
            <span>{githubConnection.connected ? `Connected as @${githubConnection.account?.username || "GitHub"}` : "Not connected"}</span>
            <Link to="/settings/github">Manage GitHub connection</Link>
          </div>
        </section>
      </div>
      <ChangePasswordForm />
    </div>
  );
}
