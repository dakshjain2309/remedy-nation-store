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
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmationMessage, setConfirmationMessage] = useState<string | null>(null);

  const handleChange = (field: keyof typeof formData) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setConfirmationMessage(null);

    if (!formData.fullName.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!isEmailIdentifier(formData.email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (formData.phone.trim() && !normalizePhoneToE164(formData.phone)) {
      setError('Enter a valid 10-digit mobile number or leave it blank.');
      return;
    }
    if (formData.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: formData.fullName.trim(),
          email: formData.email.trim().toLowerCase(),
          phone: formData.phone.trim(),
          password: formData.password,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        requiresEmailConfirmation?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Unable to create your account.');
      }

      if (data.requiresEmailConfirmation) {
        setConfirmationMessage(
          data.message ||
            'Account created! Please check your email inbox to verify your email address, then sign in.'
        );
        return;
      }

      window.location.assign(redirect);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create your account.');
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
          Register with your email address and password. Your mobile number is optional for delivery updates.
        </Typography>

        {error && (
          <Alert severity="error" sx={{ mb: 2.5 }}>
            {error}
          </Alert>
        )}

        {confirmationMessage ? (
          <Box>
            <Alert severity="success" sx={{ mb: 3 }}>
              {confirmationMessage}
            </Alert>
            <Button
              component={Link}
              href={`/login?redirect=${encodeURIComponent(redirect)}`}
              variant="contained"
              fullWidth
              size="large"
            >
              Go to Sign In
            </Button>
          </Box>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)}>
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
              label="Mobile Number (Optional)"
              type="tel"
              placeholder="9876543210"
              helperText="Optional — used only for order and delivery updates"
              value={formData.phone}
              onChange={handleChange('phone')}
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
              {loading ? 'Creating Account...' : 'Create Account'}
            </Button>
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
