import ProfileSummaryCard from '../components/ProfileSummaryCard';

export default function ProfilePage({ session }) {
  return (
    <div className="d-grid gap-4">
      <div>
        <h1 className="h3 mb-1">Profile Settings</h1>
        <p className="text-secondary mb-0">
          Your name, email, and role come from your school registration and Google account.
        </p>
      </div>
      <ProfileSummaryCard session={session} />
    </div>
  );
}
