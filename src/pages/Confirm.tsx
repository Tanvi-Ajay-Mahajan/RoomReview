import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Spinner } from '@/components/ui';

export function Confirm() {
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { session } = useAuth();

  useEffect(() => {
    async function confirmEmail() {
      try {
        const tokenHash = searchParams.get('token_hash');
        const type = searchParams.get('type');

        if (tokenHash && type) {
          // Verify the OTP to confirm the email
          const { error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: type as 'email',
          });
          if (error) throw error;
          setMessage(
            'Email confirmed successfully! You can now sign in.'
          );
        } else if (session) {
          // Already signed in via redirect
          navigate('/dashboard', { replace: true });
          return;
        } else {
          setMessage(
            'Your email has been confirmed. You can now sign in.'
          );
        }
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : 'Failed to confirm email. Please try signing in.';
        setError(errorMsg);
      } finally {
        setLoading(false);
      }
    }

    confirmEmail();
  }, [searchParams, session, navigate]);

  if (loading) return <Spinner label="Confirming your email..." />;

  return (
    <div className="flex min-h-screen items-center justify-center bg-cream px-4 py-12">
      <div className="w-full max-w-md">
        <div className="rounded-2xl border border-neutral-100 bg-white p-8 shadow-soft text-center">
          {error ? (
            <div className="rounded-xl border border-error-200 bg-error-50 px-4 py-3 text-sm text-error-700 mb-4">
              {error}
            </div>
          ) : null}
          {message ? (
            <div className="rounded-xl bg-success-50 px-4 py-3 text-sm text-success-700 mb-4">
              {message}
            </div>
          ) : null}
          {!loading && (
            <>
              {message && (
                <button
                  onClick={() => navigate('/login', { replace: true })}
                  className="rounded-xl bg-primary-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-primary-800 mt-4 inline-block"
                >
                  Go to sign in
                </button>
              )}
              {!message && !error && (
                <p className="text-sm text-neutral-500">
                  Unable to confirm email. Please{' '}
                  <button
                    onClick={() => navigate('/login', { replace: true })}
                    className="text-primary-700 font-medium hover:underline"
                  >
                    try signing in
                  </button>
                  .
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}