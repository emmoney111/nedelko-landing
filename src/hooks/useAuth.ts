import { useCallback, useEffect, useState } from 'react';
import { AUTH_CONFIG, AUTH_STORAGE_KEY } from '../config/auth';
import { adminClient, VACANCY_ADMIN_LOGIN } from '../lib/admin-session';

export function useAuth() {
  const [legacy, setLegacy] = useState(() => localStorage.getItem(AUTH_STORAGE_KEY) === 'true');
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
    const login = username.trim().toLowerCase();
    // Existing site tools keep their current login. It never grants vacancy rights.
    if (login === AUTH_CONFIG.login && password === AUTH_CONFIG.password) {
      localStorage.setItem(AUTH_STORAGE_KEY, 'true');
      setLegacy(true);
      return true;
    }
    if (login !== AUTH_CONFIG.login && !login.includes('@')) return false;
    const { data, error } = await adminClient.auth.signInWithPassword({
      email: login === AUTH_CONFIG.login ? VACANCY_ADMIN_LOGIN : login,
      password,
    });
    if (error) return false;
    if (data.user.app_metadata.vacancies_admin !== true) {
      await adminClient.auth.signOut({ scope: 'local' });
      return false;
    }
    localStorage.removeItem(AUTH_STORAGE_KEY);
    setLegacy(false);
    setSecure(true);
    return true;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    setLegacy(false);
    setSecure(false);
    void adminClient.auth.signOut({ scope: 'local' });
  }, []);

  return { isAuthenticated: legacy || secure, vacanciesAdmin: secure, checking, login, logout };
}
