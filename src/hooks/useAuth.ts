import { useCallback, useEffect, useState } from 'react';
import { adminClient, VACANCY_ADMIN_LOGIN } from '../lib/admin-session';

export function useAuth() {
  const [secure, setSecure] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const { data: { subscription } } = adminClient.auth.onAuthStateChange((_event, session) => {
      setSecure(session?.user.app_metadata.vacancies_admin === true);
      setChecking(false);
    });
    return () => subscription.unsubscribe();
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const name = username.trim().toLowerCase();
    if (name !== 'admin' && !name.includes('@')) return false;
    const { data, error } = await adminClient.auth.signInWithPassword({
      email: name === 'admin' ? VACANCY_ADMIN_LOGIN : name,
      password,
    });
    if (error) return false;
    if (data.user.app_metadata.vacancies_admin !== true) {
      await adminClient.auth.signOut({ scope: 'local' });
      return false;
    }
    setSecure(true);
    return true;
  }, []);

  const logout = useCallback(async () => {
    const { error } = await adminClient.auth.signOut({ scope: 'local' });
    if (error) throw error;
    setSecure(false);
  }, []);

  return { isAuthenticated: secure, checking, login, logout };
}
