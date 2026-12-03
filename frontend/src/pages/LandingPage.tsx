import { Link } from 'react-router-dom';
import {
  Ghost,
  ShieldCheck,
  Users,
  MessageSquareLock,
  Clock,
  EyeOff,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { Button, Card, Badge } from '../components/ui';
import { useAuthStore } from '../stores/authStore';

export function LandingPage() {
  const { user } = useAuthStore();

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="border-b border-subtle bg-surface/80 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5 font-bold text-lg">
            <div className="w-9 h-9 rounded-xl bg-violet-600 flex items-center justify-center text-white shadow-md shadow-violet-600/30">
              <Ghost className="w-5 h-5" />
            </div>
            <span>Gossipe</span>
          </Link>
          <div className="flex items-center gap-3">
            {user ? (
              <Link to="/dashboard">
                <Button>
                  Open Dashboard <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost">Log in</Button>
                </Link>
                <Link to="/register">
                  <Button>Get Started</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="max-w-6xl mx-auto px-4 py-16 md:py-24 text-center space-y-6">
        <Badge variant="accent" className="mx-auto">
          <Sparkles className="w-3.5 h-3.5" /> Built for College Classrooms
        </Badge>
        <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight max-w-3xl mx-auto leading-tight">
          Your Class. Your People.{' '}
          <span className="bg-gradient-to-r from-violet-400 to-indigo-400 bg-clip-text text-transparent">
            Your Secrets.
          </span>
        </h1>
        <p className="text-muted text-base md:text-lg max-w-2xl mx-auto">
          Join your exact class community with an invite code and chat freely under an
          auto-generated anonymous identity. Real classmates, zero social pressure,
          and responsible moderation.
        </p>
        <div className="flex items-center justify-center gap-4 pt-2 flex-wrap">
          <Link to={user ? '/join' : '/register'}>
            <Button size="lg">
              Join a Class <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
          <Link to="/login">
            <Button size="lg" variant="outline">
              Log in to Account
            </Button>
          </Link>
        </div>
      </section>

      {/* Features */}
      <section className="max-w-6xl mx-auto px-4 pb-16 grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {[
          {
            icon: Ghost,
            title: 'Per-Class Anonymous Identities',
            desc: 'Get a unique handle like Ghost_482 or Midnight_27 in every class. Same classmate community, fresh identity per room.',
          },
          {
            icon: Users,
            title: 'Invite-Only Classrooms',
            desc: 'Join verified college sections using hashed invitation codes with optional expiry and usage limits.',
          },
          {
            icon: MessageSquareLock,
            title: 'Anonymous Direct Messages',
            desc: 'Start private 1-on-1 chats with any classmate while keeping both real identities hidden from each other.',
          },
          {
            icon: Clock,
            title: '48-Hour Auto-Expiring Media',
            desc: 'Share images, videos, audio, and PDFs that automatically purge from private R2 storage after 48 hours.',
          },
          {
            icon: EyeOff,
            title: 'View Once Media',
            desc: 'Send sensitive photos, videos, or voice notes that each recipient can open only once.',
          },
          {
            icon: ShieldCheck,
            title: 'Moderated & Safe',
            desc: 'Report abuse, block users, and empower class moderators and admins to mute, ban, or remove harmful content.',
          },
        ].map((f) => {
          const Icon = f.icon;
          return (
            <Card key={f.title} className="p-6 space-y-3 hover:border-violet-500/40 transition-colors">
              <div className="w-10 h-10 rounded-xl bg-violet-600/15 text-violet-400 flex items-center justify-center">
                <Icon className="w-5 h-5" />
              </div>
              <h3 className="font-semibold text-base">{f.title}</h3>
              <p className="text-sm text-muted leading-relaxed">{f.desc}</p>
            </Card>
          );
        })}
      </section>

      {/* How it works */}
      <section className="border-t border-subtle bg-surface/50 py-16">
        <div className="max-w-5xl mx-auto px-4 space-y-8">
          <div className="text-center space-y-2">
            <h2 className="text-2xl md:text-3xl font-bold">How Gossipe Works</h2>
            <p className="text-sm text-muted">
              Anonymity is student-facing; backend moderation keeps communities safe.
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                step: '01',
                title: 'Create Your Account',
                desc: 'Sign up with your name, email, and college. Your real details are never shown to classmates.',
              },
              {
                step: '02',
                title: 'Enter Class Invite Code',
                desc: 'Use your class code (e.g. GOSS-XXXX-XXXX) and pick from generated anonymous handles.',
              },
              {
                step: '03',
                title: 'Chat & Share Freely',
                desc: 'Discuss lectures, share notes, react in real time, or send View Once media safely.',
              },
            ].map((item) => (
              <div key={item.step} className="space-y-2">
                <div className="text-xs font-bold text-violet-400">STEP {item.step}</div>
                <h3 className="font-semibold text-lg">{item.title}</h3>
                <p className="text-sm text-muted">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="mt-auto border-t border-subtle py-6 text-center text-xs text-muted">
        Gossipe — Anonymous College Chat Platform
      </footer>
    </div>
  );
}

