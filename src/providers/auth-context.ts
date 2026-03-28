import { createContext, useContext } from 'react';

import type { LocalAuthUser, LocalSession } from '@/lib/local-db';

export interface AuthContextValue {
  isLoading: boolean;
  isReady: boolean;
  session: LocalSession | null;
  user: LocalAuthUser | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  signUp: (values: {
    email: string;
    password: string;
    displayName: string;
    username: string;
  }) => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export const useAuthContext = () => {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuthContext must be used within AuthProvider');
  }

  return context;
};
