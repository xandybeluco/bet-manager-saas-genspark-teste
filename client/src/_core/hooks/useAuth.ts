export function useAuth() {
  return {
    user: { name: 'Alexandre', email: 'local@betmanager.app' },
    loading: false,
    error: null,
    isAuthenticated: true,
    refresh: async () => null,
    logout: async () => null,
  };
}
