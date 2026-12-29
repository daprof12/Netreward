import { pressOnKey } from '@/lib/pressOnKey';
import { useEffect, useState } from 'react';
import { LogIn, Eye, EyeOff, ExternalLink, Loader2, ArrowLeft } from 'lucide-react';
import { useAuthStore } from '../stores/useAuthStore';
import { supabase } from '../lib/supabase';
import { WEB_APP } from '../lib/webApp';
import NrtLogo from '../components/NrtLogo';

type Mode = 'login' | 'signup' | 'forgot-password';

export default function LoginPage() {
  const { signIn } = useAuthStore();
  const [mode, setMode] = useState<Mode>('login');
  
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Only the ways to sign in that the server has switched on.
  const [social, setSocial] = useState<string[]>([]);
  useEffect(() => {
    fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY } })
      .then((r) => r.json()).then(({ external }) => setSocial(['google', 'apple'].filter((p) => external?.[p]))).catch(() => {});
  }, []);

  const socialSignIn = (provider: string) => {
    setError('');
    setLoading(true);
    chrome.runtime.sendMessage({ type: 'SOCIAL_SIGN_IN', provider }, (answer) => {
      if (answer?.success) { window.location.reload(); return; }
      setLoading(false);
      setError(answer?.error || 'That did not work. Try again.');
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setLoading(true);
    setError('');
    setSuccess('');

    if (mode === 'login') {
      if (!password) { setLoading(false); return; }
      const { error: err } = await signIn(email, password);
      if (err) setError(err);
    } else if (mode === 'signup') {
      if (!password) { setLoading(false); return; }
      try {
        const { error: err } = await supabase.auth.signUp({ email, password });
        if (err) throw err;
        setSuccess('Signup successful! If we sent you an email, open its link first. Then log in.');
        setMode('login');
      } catch (err: any) {
        setError(err.message || 'Signup failed');
      }
    } else if (mode === 'forgot-password') {
      try {
        const { error: err } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${WEB_APP}/reset-password` });
        if (err) throw err;
        setSuccess('Password reset instructions sent to your email.');
        setTimeout(() => setMode('login'), 3000);
      } catch (err: any) {
        setError(err.message || 'Failed to send reset instructions');
      }
    }
    
    setLoading(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100%', padding: '32px 24px' }} className="fade-in">
      
      {mode !== 'login' && (
        <button 
          onClick={() => { setMode('login'); setError(''); setSuccess(''); }} 
          style={{ position: 'absolute', top: 20, left: 20, background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
        >
          <ArrowLeft size={16} /> Back
        </button>
      )}

      {/* Logo */}
      <div style={{ marginBottom: 24, textAlign: 'center' }}>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}><NrtLogo size={56} animate="draw" /></div>
        <h1 style={{ fontSize: 20, fontWeight: 900, letterSpacing: '-0.02em' }}>NetReward</h1>
        <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
          {mode === 'login' ? 'Sign in to start earning NRT' : mode === 'signup' ? 'Create an account to earn NRT' : 'Reset your password'}
        </p>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div>
          <label className="label">Email</label>
          <input aria-label="Email"
            type="email"
            className="input"
            placeholder="you@example.com"
            value={email}
            onChange={e => setEmail(e.target.value)}
            autoFocus
          />
        </div>
        
        {mode !== 'forgot-password' && (
          <div>
            <label className="label">Password</label>
            <div style={{ position: 'relative' }}>
              <input aria-label="Password"
                type={showPass ? 'text' : 'password'}
                className="input"
                placeholder="••••••••"
                value={password}
                onChange={e => setPassword(e.target.value)}
                style={{ paddingRight: 40 }}
              />
              <button aria-label="Show or hide"
                type="button"
                onClick={() => setShowPass(!showPass)}
                style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: 4 }}
              >
                {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>
        )}

        {mode === 'login' && (
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <span role="button" tabIndex={0} onKeyDown={pressOnKey} 
              onClick={() => setMode('forgot-password')}
              style={{ fontSize: 12, color: 'var(--text-secondary)', cursor: 'pointer', fontWeight: 500 }}
            >
              Forgot Password?
            </span>
          </div>
        )}

        {error && (
          <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: 16, padding: '8px 12px', fontSize: 12, color: 'var(--red)', fontWeight: 600 }}>
            {error}
          </div>
        )}

        {success && (
          <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: 16, padding: '8px 12px', fontSize: 12, color: 'var(--emerald)', fontWeight: 600 }}>
            {success}
          </div>
        )}

        <button type="submit" className="btn-primary" disabled={loading} style={{ marginTop: 4 }}>
          {loading ? <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} /> : <LogIn size={16} />}
          {loading ? 'Processing...' : mode === 'login' ? 'Sign In' : mode === 'signup' ? 'Sign Up' : 'Send Reset Link'}
        </button>
      </form>

      {mode !== 'forgot-password' && social.length > 0 && (
        <div style={{ width: '100%', marginTop: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {social.map((p) => (
            <button key={p} type="button" className="btn-secondary" disabled={loading} onClick={() => socialSignIn(p)} style={{ width: '100%', padding: 10 }}>
              Continue with {p === 'google' ? 'Google' : 'Apple'}
            </button>
          ))}
        </div>
      )}

      {/* Toggle mode */}
      <div style={{ marginTop: 20, textAlign: 'center' }}>
        <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 8 }}>
          {mode === 'login' ? "Don't have an account? " : "Already have an account? "}
          <span role="button" tabIndex={0} onKeyDown={pressOnKey} 
            onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(''); setSuccess(''); }} 
            style={{ color: 'var(--accent-text)', cursor: 'pointer', fontWeight: 600 }}
          >
            {mode === 'login' ? 'Sign Up' : 'Log In'}
          </span>
        </p>
      </div>
    </div>
  );
}
