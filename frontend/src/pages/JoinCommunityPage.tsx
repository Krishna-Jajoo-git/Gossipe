import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, Users, Sparkles, ArrowRight } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { AppShell } from '../components/AppShell';
import { Badge, Button, Card, IdentityAvatar, Input, cn } from '../components/ui';

interface PreviewData {
  community: {
    id: string;
    name: string;
    collegeName: string;
    department: string;
    course: string;
    section: string | null;
    description: string | null;
    memberCount: number;
  };
  aliasOptions: Array<{ displayName: string; avatarColor: string }>;
}

export function JoinCommunityPage() {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [selectedAlias, setSelectedAlias] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePreview = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPreview(null);
    setLoading(true);
    try {
      const res = await apiClient.post('/communities/preview-invite', { code });
      const data = res.data.data as PreviewData;
      setPreview(data);
      if (data.aliasOptions.length > 0) {
        setSelectedAlias(data.aliasOptions[0].displayName);
      }
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async () => {
    setError(null);
    setJoining(true);
    try {
      const res = await apiClient.post('/communities/join', {
        code,
        preferredAlias: selectedAlias || undefined,
      });
      navigate(`/communities/${res.data.data.communityId}`);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setJoining(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-xl w-full mx-auto p-4 sm:p-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Join a Class Community</h1>
          <p className="text-sm text-muted">
            Enter your classroom invitation code to preview the room and choose your anonymous identity.
          </p>
        </div>

        <Card className="p-6 space-y-4">
          <form onSubmit={handlePreview} className="flex gap-2">
            <div className="relative flex-1">
              <KeyRound className="w-4 h-4 text-muted absolute left-3.5 top-3" />
              <Input
                required
                placeholder="GOSS-XXXX-XXXX"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                className="pl-10 font-mono uppercase"
              />
            </div>
            <Button type="submit" disabled={loading}>
              {loading ? 'Checking...' : 'Verify Code'}
            </Button>
          </form>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
              {error}
            </div>
          )}

          {preview && (
            <div className="space-y-5 pt-3 border-t border-subtle">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-bold">{preview.community.name}</h2>
                  <Badge variant="accent">
                    <Users className="w-3 h-3" /> {preview.community.memberCount} members
                  </Badge>
                </div>
                <p className="text-xs text-muted">
                  {preview.community.collegeName} • {preview.community.department} •{' '}
                  {preview.community.course}
                  {preview.community.section ? ` (Sec ${preview.community.section})` : ''}
                </p>
                {preview.community.description && (
                  <p className="text-sm text-muted pt-1">{preview.community.description}</p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-violet-400" />
                  Choose your anonymous identity for this class:
                </label>
                <div className="grid sm:grid-cols-3 gap-2.5">
                  {preview.aliasOptions.map((opt) => (
                    <button
                      key={opt.displayName}
                      type="button"
                      onClick={() => setSelectedAlias(opt.displayName)}
                      className={cn(
                        'p-3 rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer',
                        selectedAlias === opt.displayName
                          ? 'border-violet-500 bg-violet-600/15'
                          : 'border-subtle bg-surface-alt hover:border-violet-500/40'
                      )}
                    >
                      <IdentityAvatar
                        displayName={opt.displayName}
                        color={opt.avatarColor}
                        size="sm"
                      />
                      <span className="text-xs font-semibold truncate">
                        {opt.displayName}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <Button className="w-full" onClick={handleJoin} disabled={joining}>
                {joining ? 'Joining...' : 'Join Community & Enter Chat'}
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          )}
        </Card>
      </div>
    </AppShell>
  );
}

