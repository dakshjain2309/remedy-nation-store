'use client';

import { useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Box,
  Card,
  CardContent,
  Typography,
  TextField,
  Button,
  Alert,
  Divider,
  CircularProgress,
  ToggleButton,
  ToggleButtonGroup,
} from '@mui/material';
import { sanitizeRedirectPath } from '@/lib/auth/phone';

function LoginForm() {
  const searchParams = useSearchParams();
  const redirect = sanitizeRedirectPath(searchParams.get('redirect'), { allowAdmin: true });

  const [mode, setMode] = useState<'password' | 'otp'>('password');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const navigateAfterLogin = (isAdmin: boolean) => {
    const target =
      !isAdmin && (redirect.startsWith('/admin') || redirect.startsWith('/dashboard'))
        ? '/account'
        : redirect;
    window.location.assign(target);
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        isAdmin?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Unable to sign in.');
      }
      navigateAfterLogin(Boolean(data.isAdmin));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async () => {
    const emailInput = identifier.trim().toLowerCase();
    if (!emailInput || !emailInput.includes('@')) {
      setError('Enter your registered email address to receive an OTP.');
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const res = await fetch('/api/auth/phone-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send',
          mode: 'login',
          identifier: emailInput,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Could not send email OTP.');
      }
      setOtpSent(true);
      setNotice(data.message || 'A 6-digit OTP has been sent to your email address.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send email OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/phone-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'verify',
          mode: 'login',
          identifier: identifier.trim(),
          token: otp.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        isAdmin?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Invalid or expired OTP.');
      }
      navigateAfterLogin(Boolean(data.isAdmin));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify OTP.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card>
      <CardContent sx={{ p: 4 }}>
        <Box sx={{ textAlign: 'center', mb: 3 }}>
          <Typography
            variant="h5"
            component={Link}
            href="/"
            sx={{ textDecoration: 'none', color: 'primary.main', fontWeight: 700 }}
          >
            Remedy Nation
          </Typography>
        </Box>

        <Typography variant="h5" gutterBottom>
          Sign In
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 2.5 }}>
          Sign in with your email and password, or get a one-time login code by email.
        </Typography>

        <ToggleButtonGroup
          exclusive
          fullWidth
          size="small"
          value={mode}
          onChange={(_e, next) => {
            if (!next) return;
            setMode(next);
            setError(null);
            setNotice(null);
            setOtpSent(false);
            setOtp('');
          }}
          sx={{ mb: 3 }}
        >
          <ToggleButton value="password">Password</ToggleButton>
          <ToggleButton value="otp">Email OTP</ToggleButton>
        </ToggleButtonGroup>

        {error && (
          <Alert severity="error" sx={{ mb: 2.5 }}>
            {error}
          </Alert>
        )}
        {notice && (
          <Alert severity="success" sx={{ mb: 2.5 }}>
            {notice}
          </Alert>
        )}

        {mode === 'password' ? (
          <form onSubmit={handlePasswordSubmit}>
            <TextField
              fullWidth
              label="Email or Mobile Number"
              placeholder="name@example.com or 9876543210"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              required
              sx={{ mb: 2 }}
            />

            <TextField
              fullWidth
              label="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              sx={{ mb: 3 }}
            />

            <Button
              type="submit"
              variant="contained"
              fullWidth
              size="large"
              disabled={loading}
              startIcon={loading && <CircularProgress size={20} />}
            >
              {loading ? 'Signing In...' : 'Sign In'}
            </Button>
          </form>
        ) : (
          <form onSubmit={otpSent ? handleVerifyOtp : (e) => { e.preventDefault(); void handleSendOtp(); }}>
            <TextField
              fullWidth
              label="Email Address"
              type="email"
              placeholder="name@example.com"
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value);
                if (otpSent) {
                  setOtpSent(false);
                  setOtp('');
                }
              }}
              required
              sx={{ mb: 2 }}
            />

            {otpSent && (
              <TextField
                fullWidth
                label="OTP Code"
                placeholder="Enter 6-digit code"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 8))}
                required
                inputProps={{ inputMode: 'numeric' }}
                sx={{ mb: 2 }}
              />
            )}

            <Button
              type="submit"
              variant="contained"
              fullWidth
              size="large"
              disabled={loading}
              startIcon={loading && <CircularProgress size={20} />}
            >
              {loading
                ? otpSent
                  ? 'Verifying OTP...'
                  : 'Sending OTP...'
                : otpSent
                  ? 'Verify & Sign In'
                  : 'Send OTP'}
            </Button>

            {otpSent && (
              <Button
                type="button"
                variant="text"
                fullWidth
                disabled={loading}
                onClick={() => void handleSendOtp()}
                sx={{ mt: 1 }}
              >
                Resend OTP
              </Button>
            )}
          </form>
        )}

        <Box sx={{ textAlign: 'center', mt: 2 }}>
          <Link href="/forgot-password">
            <Typography variant="body2" color="primary">
              Forgot Password?
            </Typography>
          </Link>
        </Box>

        <Divider sx={{ my: 3 }}>
          <Typography variant="body2" color="text.secondary">
            or
          </Typography>
        </Divider>

        <Box sx={{ textAlign: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            Don&apos;t have an account?{' '}
            <Link href={`/register?redirect=${encodeURIComponent(sanitizeRedirectPath(redirect))}`}>
              <Typography component="span" color="primary" sx={{ cursor: 'pointer' }}>
                Register
              </Typography>
            </Link>
          </Typography>
        </Box>
      </CardContent>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<CircularProgress />}>
      <LoginForm />
    </Suspense>
  );
}
