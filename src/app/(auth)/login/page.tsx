'use client';

import { resetDemo } from '@/lib/demo-api';
import { useConfirm } from '@/hooks/use-confirm';
import { useToast } from '@/hooks/use-toast';
import AuthPanel from '../AuthPanel';
import Link from 'next/link';
import React, { useRef, useState } from 'react';
import { UserRole } from '@ems/shared';
import { apiClient } from '../../../lib/api-client';
import { useAuthStore } from '../../../store/authStore';
import { useRouter } from 'next/navigation';
import { AxiosError } from 'axios';
import { ApiResponse } from '@ems/shared';
import {
  Shield,
  Users,
  BookOpen,
  GraduationCap,
  ArrowRight,
  Mail,
  Lock,
  Eye,
  EyeOff,
} from 'lucide-react';

const ACCOUNT_SHORTCUTS = [
  {
    role: UserRole.STUDENT,
    email: 'student@example.test',
    title: 'Demo Student',
    desc: 'Register for courses & check grades.',
    icon: GraduationCap,
  },
  {
    role: UserRole.LECTURER,
    email: 'lecturer@example.test',
    title: 'Demo Lecturer',
    desc: 'Manage courses, submit marks.',
    icon: BookOpen,
  },
  {
    role: UserRole.EXAM_DIVISION_STAFF,
    email: 'staff@example.test',
    title: 'Exam Staff',
    desc: 'Publish results, view stats.',
    icon: Users,
  },
  {
    role: UserRole.ADMINISTRATOR,
    email: 'admin@example.test',
    title: 'Administrator',
    desc: 'Manage users, view audit logs.',
    icon: Shield,
  },
];

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const passwordInput = useRef<HTMLInputElement>(null);

  const setUser = useAuthStore((state) => state.setUser);
  const confirm = useConfirm();
  const toast = useToast();
  const router = useRouter();

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Please enter both email and password.');
      return;
    }
    setError(null);
    setIsSubmitting(true);

    try {
      const response = await apiClient.post('/auth/login', { email, password });
      if (response.data?.success && response.data?.user) {
        setUser(response.data.user);
        router.replace('/dashboard');
      } else {
        setError(response.data?.message || 'Login failed');
      }
    } catch (err) {
      const axiosError = err as AxiosError<ApiResponse>;
      setError(axiosError.response?.data?.message || 'Choose a demo account.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectAccount = (email: string) => {
    setEmail(email);
    setPassword('Demo123!');
    setShowPassword(false);
    setError(null);
    passwordInput.current?.focus();
  };

  return (
    <AuthPanel submitting={isSubmitting}>
      <h1>
        Account <em>Sign In</em>
      </h1>
      <p className="login-caption">Local demo · Select an account below to fill both fields.</p>
      {error && (
        <p className="login-error" role="alert">
          {error}
        </p>
      )}
      <form onSubmit={handleLoginSubmit}>
        <label htmlFor="email">Email Address</label>
        <div className="login-field">
          <Mail size={18} />
          <input
            id="email"
            type="email"
            placeholder="name@university.edu"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div className="password-row">
          <label htmlFor="password">Password</label>
          <Link href="/forgot-password">Forgot password?</Link>
        </div>
        <div className="login-field">
          <Lock size={18} />
          <input
            id="password"
            type={showPassword ? 'text' : 'password'}
            placeholder="••••••••"
            autoComplete="current-password"
            value={password}
            ref={passwordInput}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <button
            type="button"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            onClick={() => setShowPassword(!showPassword)}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        <button type="submit" disabled={isSubmitting} className="login-submit">
          {isSubmitting ? 'Signing In...' : 'Sign In to Portal'} <ArrowRight size={18} />
        </button>
      </form>
      <div className="shortcuts">
        <h2>Account Shortcuts</h2>
        <p>Use fictional information only. Changes stay in this browser.</p>
        <div>
          {ACCOUNT_SHORTCUTS.map(({ role, title, email: address, icon: Icon, desc }) => (
            <button
              key={role}
              type="button"
              title={desc}
              onClick={() => selectAccount(address)}
              disabled={isSubmitting}
              aria-pressed={email === address}
            >
              <Icon size={17} />
              {title}
            </button>
          ))}
        </div>
      </div>
      <button
        type="button"
        className="mt-4 text-sm underline"
        onClick={async () => {
          if (
            await confirm({
              title: 'Reset demo?',
              message: 'Erase local changes and restore the sample records?',
            })
          ) {
            toast.success('Restoring demo data.');
            resetDemo();
          }
        }}
      >
        Reset demo data
      </button>
    </AuthPanel>
  );
}
