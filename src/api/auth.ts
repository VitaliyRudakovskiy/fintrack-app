import { request } from './client';

export type LoginCredentials = { login: string; password: string };

export type Profile = {
  id: number;
  name: string;
  login: string;
  color: string;
  balance_cents: number;
  salary_dates: number[];
  created_at: string;
  updated_at: string;
};

export type LoginResponse = { token: string; profile: Profile };

export function login(credentials: LoginCredentials): Promise<LoginResponse> {
  return request<LoginResponse>('POST', '/auth/login', { body: credentials });
}

export function logout(): Promise<void> {
  return request('POST', '/auth/logout');
}

export function getMe(signal?: AbortSignal): Promise<Profile> {
  return request<Profile>('GET', '/auth/me', { signal });
}
