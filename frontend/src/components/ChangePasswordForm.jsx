import { useState } from "react";
import { profileApi } from "../services/api";
import { ErrorBanner } from "./StatusStates";
import { getUtf8ByteLength, validatePassword } from "../utils/formatters";

export default function ChangePasswordForm() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    const validation = validatePassword(newPassword, { isRegistration: true });
    if (!currentPassword || getUtf8ByteLength(currentPassword) > 72) {
      setError("Enter your current password.");
      return;
    }
    if (validation) { setError(validation); return; }
    if (newPassword !== confirmation) { setError("The new passwords do not match."); return; }
    setSaving(true);
    try {
      await profileApi.changePassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmation("");
      setSaved(true);
    } catch (err) {
      setError(err.message || "Could not change your password.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="card password-card">
      <h2 className="card-title">Change password</h2>
      <p className="page-subtitle">Existing sessions remain valid until they expire.</p>
      <form className="profile-form" onSubmit={submit}>
        {[
          ["current-password", "Current password", currentPassword, setCurrentPassword, "current-password"],
          ["new-password", "New password", newPassword, setNewPassword, "new-password"],
          ["confirm-password", "Confirm new password", confirmation, setConfirmation, "new-password"],
        ].map(([id, label, value, setter, autocomplete]) => <div className="form-field" key={id}>
          <label className="form-label" htmlFor={id}>{label}</label>
          <input className="input" id={id} type="password" autoComplete={autocomplete} value={value} onChange={(event) => { setter(event.target.value); setSaved(false); }} required />
        </div>)}
        <p className="form-hint">Use at least 12 characters and at most 72 UTF-8 bytes.</p>
        {error && <ErrorBanner message={error} />}
        {saved && <p className="success-text" role="status">Password updated.</p>}
        <div><button className="btn btn-primary" type="submit" disabled={saving}>{saving ? "Updating..." : "Update password"}</button></div>
      </form>
    </section>
  );
}
