'use client';

import { Suspense, useState } from 'react';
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
} from '@mui/material';
import { isEmailIdentifier, normalizePhoneToE164, sanitizeRedirectPath } from '@/lib/auth/phone';

function RegisterForm() {
  const searchParams = useSearchParams();
  const redirect = sanitizeRedirectPath(searchParams.get('redirect'), { allowAdmin: false });

  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [otpStep, setOtpStep] = useState(false);
  const [otp, setOtp] = useState('');
  const [sentPhone, setSentPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleChange = (field: keyof typeof formData) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const validateFields = (): string | null => {
    if (!formData.fullName.trim()) return 'Please enter your full name.';
    if (!isEmailIdentifier(formData.email)) return 'Please enter a valid email address.';
    const e164 = normalizePhoneToE164(formData.phone);
    if (!e164) return 'Please enter a valid 10-digit mobile number (e.g. 9876543210).';
    if (formData.password.length < 6) return 'Password must be at least 6 characters.';
    if (formData.password !== formData.confirmPassword) return 'Passwords do not match.';
    return null;
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const validationError = validateFields();
    if (validationError) {
      setError(validationError);
      return;
    }

    const e164 = normalizePhoneToE164(formData.phone)!;
    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const res = await fetch('/api/auth/phone-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send',
          mode: 'register',
          identifier: e164,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        phone?: string;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Unable to send OTP to your mobile number.');
      }
      setSentPhone(data.phone || e164);
      setOtpStep(true);
      setNotice(data.message || `OTP sent to ${e164}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyAndRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/phone-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'verify',
          mode: 'register',
          identifier: sentPhone || formData.phone,
          token: otp.trim(),
          fullName: formData.fullName.trim(),
          email: formData.email.trim().toLowerCase(),
          password: formData.password,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Could not verify OTP and finish registration.');
      }
      window.location.assign(redirect);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete registration.');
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
          Create an Account
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          Verify your mobile number with OTP. After registering, sign in using your email or mobile number with password or OTP.
        </Typography>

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

        {!otpStep ? (
          <form onSubmit={(e) => void handleSendOtp(e)}>
            <TextField
              fullWidth
              label="Full Name"
              value={formData.fullName}
              onChange={handleChange('fullName')}
              required
              sx={{ mb: 2 }}
            />

            <TextField
              fullWidth
              label="Email"
              type="email"
              value={formData.email}
              onChange={handleChange('email')}
              required
              sx={{ mb: 2 }}
            />

            <TextField
              fullWidth
              label="Mobile Number"
              type="tel"
              placeholder="9876543210"
              helperText="10-digit Indian mobile number (+91 added automatically) or full international number"
              value={formData.phone}
              onChange={handleChange('phone')}
              required
              sx={{ mb: 2 }}
            />

            <TextField
              fullWidth
              label="Password"
              type="password"
              value={formData.password}
              onChange={handleChange('password')}
              required
              helperText="Minimum 6 characters"
              sx={{ mb: 2 }}
            />

            <TextField
              fullWidth
              label="Confirm Password"
              type="password"
              value={formData.confirmPassword}
              onChange={handleChange('confirmPassword')}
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
              {loading ? 'Sending OTP...' : 'Send OTP & Verify Mobile'}
            </Button>
          </form>
        ) : (
          <form onSubmit={(e) => void handleVerifyAndRegister(e)}>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Enter the verification code sent to <strong>{sentPhone}</strong>
            </Typography>
            <TextField
              fullWidth
              label="Mobile OTP Code"
              placeholder="Enter 6-digit code"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 8))}
              required
              inputProps={{ inputMode: 'numeric' }}
              sx={{ mb: 2.5 }}
            />
            <Button
              type="submit"
              variant="contained"
              fullWidth
              size="large"
              disabled={loading}
              startIcon={loading && <CircularProgress size={20} />}
            >
              {loading ? 'Verifying & Creating Account...' : 'Verify OTP & Create Account'}
            </Button>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 1.5 }}>
              <Button
                type="button"
                variant="text"
                size="small"
                disabled={loading}
                onClick={() => {
                  setOtpStep(false);
                  setOtp('');
                  setNotice(null);
                }}
              >
                Edit details
              </Button>
              <Button
                type="button"
                variant="text"
                size="small"
                disabled={loading}
                onClick={() => void handleSendOtp()}
              >
                Resend OTP
              </Button>
            </Box>
          </form>
        )}

        <Divider sx={{ my: 3 }}>
          <Typography variant="body2" color="text.secondary">
            or
          </Typography>
        </Divider>

        <Box sx={{ textAlign: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            Already have an account?{' '}
            <Link href={`/login?redirect=${encodeURIComponent(redirect)}`}>
              <Typography component="span" color="primary" sx={{ cursor: 'pointer' }}>
                Sign In
              </Typography>
            </Link>
          </Typography>
        </Box>
      </CardContent>
    </Card>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<CircularProgress />}>
      <RegisterForm />
    </Suspense>
  );
}
