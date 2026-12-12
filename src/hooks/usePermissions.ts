import { useAuth } from './useAuth'

export function usePermissions() {
  const { profile } = useAuth()
  const role = profile?.role
  return {
    canWrite: role === 'admin' || role === 'gestionnaire',
    isAdmin: role === 'admin',
  }
}
