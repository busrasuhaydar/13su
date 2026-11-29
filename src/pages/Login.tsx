import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, LogIn, Mail, UserPlus } from 'lucide-react';
import { Field } from '../components/ui';
import { Bow, Defs } from '../crystal/Decor';
import { LangToggle } from '../components/LangToggle';
import { errText, supabase } from '../lib/supabase';
import { isNative, WEB_URL } from '../lib/platform';

/** Email links (confirm, reset password) always open the website; inside the native app the page address is capacitor://. */
const siteUrl = () => (isNative ? WEB_URL : window.location.origin + import.meta.env.BASE_URL);

export default function Login() {
  const [mode, setMode] = useState<'in' | 'up' | 'forgot'>('in');
  const [agree, setAgree] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(''); setMsg(''); setBusy(true);
    try {
      if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: siteUrl() + 'reset-password' });
        if (error) throw error;
        setMsg('If an account exists for this email, a link to choose a new password is on its way. Check your inbox (and spam).');
      } else if (mode === 'in') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      } else {
        if (password.length < 8) throw new Error('Use at least 8 characters for your password.');
        if (!agree) throw new Error('Please accept the Terms of Use and Privacy Policy to create an account.');
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { display_name: name.trim() || undefined }, emailRedirectTo: siteUrl() } });
        if (error) throw error;
        if (!data.session) setMsg('Your account was created. Click the verification link sent to your email, then sign in.');
      }
    } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  }

  return (
    <div className="auth">
      <LangToggle />
      <div className="cr-login" data-glass="cover">
      <Defs />
      <Bow className="cr-login-bow" />
      <form className="glass box" data-glass="page" onSubmit={submit}>
        <span className="script">SU'rreal Magical Journal</span>
        <p className="muted" style={{ textAlign: 'center', margin: '0 0 6px' }}>{mode === 'in' ? 'Sign in to your journal' : mode === 'up' ? 'Create a new account' : 'Reset your password'}</p>
        {mode === 'up' && <Field label="Your name"><input id="l-name" className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" placeholder="Su" /></Field>}
        <Field label="Email"><input id="l-email" className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
        {mode !== 'forgot' && <Field label="Password"><input id="l-pass" className="input" type="password" required minLength={mode === 'up' ? 8 : 6} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} /></Field>}
        {mode === 'in' && <button type="button" className="btn btn-ghost btn-sm login-forgot" onClick={() => { setMode('forgot'); setErr(''); setMsg(''); }}><KeyRound size={13} />Forgot password?</button>}
        {mode === 'up' && (
          <label className="login-agree"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /><span>I accept the <Link to="/terms">Terms of Use</Link> and the <Link to="/privacy">Privacy Policy</Link>.</span></label>
        )}
        {err && <div className="error">{err}</div>}
        {msg && <div className="card small">{msg}</div>}
        <button className="btn btn-primary" disabled={busy}>{mode === 'in' ? <LogIn size={15} /> : mode === 'up' ? <UserPlus size={15} /> : <Mail size={15} />}{busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : 'Send reset link'}</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setErr(''); setMsg(''); }}>
          {mode === 'in' ? <UserPlus size={13} /> : <LogIn size={13} />}{mode === 'in' ? 'Don’t have an account? Create one' : 'Already have an account? Sign in'}
        </button>
        <p className="small muted login-legal"><Link to="/privacy">Privacy Policy</Link> · <Link to="/terms">Terms of Use</Link></p>
      </form>
      </div>
    </div>
  );
}
