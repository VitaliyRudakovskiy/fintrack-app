import { request } from './client';

export type ProfileSummary = { id: number; name: string; color: string };

export function getProfiles(signal?: AbortSignal): Promise<ProfileSummary[]> {
  return request<ProfileSummary[]>('GET', '/profiles', { signal });
}
