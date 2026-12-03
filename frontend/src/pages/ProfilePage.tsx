import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Sun, Moon, LogOut, Key } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { AppShell } from '../components/AppShell';
import { Badge, Button, Card, IdentityAvatar, Input } from '../components/ui';
import { disconnectSocket } from '../sockets/socket';
import { useAuthStore } from '../stores/authStore';

export function ProfilePage() {
  const { user, setUser, theme, toggleTheme, clearAuth } = useAuthStore();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [collegeName, setCollegeName] = useState(user?.collegeName || '');
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);

  const identitiesQuery = useQuery({
    queryKey: ['my-identities'],
    queryFn: async () => {
      const res = await apiClient.get('/users/me/identities');
      return res.data.data.identities as Array<{
        id: string;
        displayName: string;
        avatarColor: string;
        community: { id: string; name: string; collegeName: string; course: string };
      }>;
    },
  });

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    const res = await apiClient.patch('/users/me', { fullName, collegeName });
    setUser(res.data.data.user);
    setProfileMsg('Profile updated.');
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwMsg(null);
    try {
      await apiClient.post('/users/me/password', pwForm);
      setPwMsg('Password changed successfully.');
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      setPwError(getApiErrorMessage(err));
    }
  };

  const handleLogout = async () => {
    await apiClient.post('/auth/logout').catch(() => {});
    disconnectSocket();
    clearAuth();
    navigate('/login');
  };

  return (
    <AppShell>
      <div className="max-w-3xl w-full mx-auto p-4 sm:p-6 space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Profile & Settings</h1>
          <p className="text-sm text-muted">
            Manage your private account details, class aliases, and appearance.
          </p>
        </div>

        {/* Account Info */}
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-base">Private Account Info</h2>
            {user?.isVerifiedCollege && (
              <Badge variant="success">
                <ShieldCheck className="w-3 h-3" /> Verified .edu
              </Badge>
            )}
          </div>
          <form onSubmit={handleSaveProfile} className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-muted">Full Name (Hidden from peers)</label>
                <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted">Email (Private)</label>
                <Input disabled value={user?.email || ''} />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted">College Name</label>
              <Input value={collegeName} onChange={(e) => setCollegeName(e.target.value)} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-emerald-400">{profileMsg}</span>
              <Button type="submit" size="sm">Save Profile</Button>
            </div>
          </form>
        </Card>

        {/* Anonymous Identities */}
        <Card className="p-5 space-y-3">
          <h2 className="font-semibold text-base">Your Anonymous Class Identities</h2>
          <p className="text-xs text-muted">
            Each community assigns you a distinct handle so classmates cannot cross-track you.
          </p>
          <div className="space-y-2">
            {identitiesQuery.data?.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between p-3 rounded-xl bg-surface-alt border border-subtle"
              >
                <div className="flex items-center gap-3">
                  <IdentityAvatar
                    displayName={item.displayName}
                    color={item.avatarColor}
                    size="sm"
                  />
                  <div>
                    <div className="text-sm font-semibold text-violet-400">
                      {item.displayName}
                    </div>
                    <div className="text-xs text-muted">{item.community.name}</div>
                  </div>
                </div>
                <Badge>{item.community.course}</Badge>
              </div>
            ))}
          </div>
        </Card>

        {/* Password Change */}
        <Card className="p-5 space-y-4">
          <h2 className="font-semibold text-base flex items-center gap-2">
            <Key className="w-4 h-4 text-violet-400" /> Change Password
          </h2>
          {pwError && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
              {pwError}
            </div>
          )}
          {pwMsg && (
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs">
              {pwMsg}
            </div>
          )}
          <form onSubmit={handleChangePassword} className="space-y-3">
            <Input
              required
              type="password"
              placeholder="Current password"
              value={pwForm.currentPassword}
              onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
            />
            <Input
              required
              type="password"
              placeholder="New password"
              value={pwForm.newPassword}
              onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
            />
            <Input
              required
              type="password"
              placeholder="Confirm new password"
              value={pwForm.confirmPassword}
              onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
            />
            <Button type="submit" size="sm">Update Password</Button>
          </form>
        </Card>

        {/* Theme & Logout */}
        <Card className="p-5 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <Button variant="outline" onClick={toggleTheme}>
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              Switch to {theme === 'dark' ? 'Light' : 'Dark'} Mode
            </Button>
          </div>
          <Button variant="danger" onClick={handleLogout}>
            <LogOut className="w-4 h-4" /> Sign Out
          </Button>
        </Card>
      </div>
    </AppShell>
  );
}

