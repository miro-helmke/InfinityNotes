import { useEffect, useMemo, useState, type PropsWithChildren } from 'react';

import { bootstrapLocalSession } from '@/lib/local-db';
import { AuthContext, type AuthContextValue } from '@/providers/auth-context';

export const AuthProvider = ({ children }: PropsWithChildren) => {
  const [isLoading, setIsLoading] = useState(true);
  const [session, setSession] = useState<AuthContextValue['session']>(null);
  const [user, setUser] = useState<AuthContextValue['user']>(null);

  useEffect(() => {
    let isMounted = true;

    const bootstrap = async () => {
      try {
        const result = await bootstrapLocalSession();
        if (!isMounted) {
          return;
        }

        setSession(result.session);
        setUser(result.user);
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    void bootstrap();

    return () => {
      isMounted = false;
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      isLoading,
      isReady: true,
      session,
      signIn: async () => {
        throw new Error('infinityNotes runs locally. Sign-in is not required.');
      },
      signOut: async () => {},
      signUp: async () => {
        throw new Error('infinityNotes runs locally. Sign-up is not required.');
      },
      user,
    }),
    [isLoading, session, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
