import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/**
 * Drop service-worker runtime caches (incl. the old `api-cache` from earlier builds) so the
 * next person on a shared device can't read this user's data. The precache holds only the
 * app shell, so it's kept for offline start-up.
 */
export function clearRuntimeCaches() {
  if (typeof caches === 'undefined') return Promise.resolve()
  return caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => !k.startsWith('workbox-precache')).map((k) => caches.delete(k))))
    .catch(() => { /* Cache Storage unavailable (private mode): nothing to clear */ })
}

/**
 * Session state. `company` is the organisation (tenant) the user belongs to;
 * `features` are the modules its plan includes. A platform admin has no
 * company of their own and may enter one in "support mode"
 * (supportCompanyId), which the API client sends as X-Company-Id.
 */
/** Users whose data scope is the whole organisation (may pick "All branches"). */
export function isCompanyWide(user) {
  return !!(user?.is_tenant_admin || user?.is_platform_admin || user?.data_scope === 'company')
}

export const useAuthStore = create(
  persist(
    (set) => ({
      user: null,
      token: null,
      company: null,
      features: [],
      subscription: null,
      activeBranchId: null,
      activeBranch: null,
      branches: [],
      supportCompanyId: null,

      // Legal entities (businesses) the user can pick in the header; null = all businesses.
      businesses: [],
      activeBusinessId: null,

      setAuth: (user, token, branches = [], extra = {}) => {
        // Start in the user's own branch when they have one.
        const home = branches.find((b) => b.id === user?.branch_id) ?? branches[0] ?? null
        set({
          user,
          token,
          branches,
          businesses: extra.businesses ?? [],
          company: extra.company ?? null,
          features: extra.features ?? [],
          subscription: extra.subscription ?? null,
          supportCompanyId: null,
          activeBranchId: home?.id ?? null,
          activeBranch: home,
          activeBusinessId: null,
        })
      },

      /** Refresh everything except the token (after /auth/me or entering support mode). */
      setSession: (payload) =>
        set((state) => {
          const branches = payload.branches ?? []
          const businesses = payload.businesses ?? []
          const user = payload.user ?? state.user
          // A company-wide user who chose "All branches" keeps that choice.
          const keepAll = state.user && state.activeBranchId === null && isCompanyWide(user)
          const keep = branches.find((b) => b.id === state.activeBranchId)
            ?? (keepAll ? null : branches.find((b) => b.id === user?.branch_id))
          const fallback = keepAll ? null : branches[0] ?? null
          return {
            user,
            company: payload.company ?? null,
            features: payload.features ?? [],
            subscription: payload.subscription ?? null,
            branches,
            businesses,
            activeBranchId: keep?.id ?? fallback?.id ?? null,
            activeBranch: keep ?? fallback,
            activeBusinessId: businesses.some((b) => b.id === state.activeBusinessId) ? state.activeBusinessId : null,
          }
        }),

      /** branchId null = "All branches" (of the active business, if one is picked). */
      setActiveBranch: (branchId) =>
        set((state) => {
          const branch = state.branches.find((b) => b.id === branchId) ?? null
          return {
            activeBranchId: branch?.id ?? null,
            activeBranch: branch,
            activeBusinessId: branch ? (branch.business_id ?? null) : state.activeBusinessId,
          }
        }),

      /** businessId null = "All businesses". Company-wide users land on all of its branches. */
      setActiveBusiness: (businessId) =>
        set((state) => {
          const inBusiness = state.branches.filter((b) => businessId === null || b.business_id === businessId)
          const current = inBusiness.find((b) => b.id === state.activeBranchId)
          const branch = current ?? (isCompanyWide(state.user) ? null : inBusiness[0] ?? null)
          return { activeBusinessId: businessId, activeBranchId: branch?.id ?? null, activeBranch: branch }
        }),

      setBranches: (branches) =>
        set((state) => ({
          branches,
          activeBranch: branches.find((b) => b.id === state.activeBranchId) ?? branches[0] ?? null,
        })),

      setUser: (user) => set({ user }),

      enterSupportMode: (companyId) => set({ supportCompanyId: companyId, branches: [], activeBranchId: null, activeBranch: null, businesses: [], activeBusinessId: null }),
      exitSupportMode: () => set({ supportCompanyId: null, company: null, branches: [], activeBranchId: null, activeBranch: null, features: [], businesses: [], activeBusinessId: null }),

      logout: () => {
        clearRuntimeCaches()
        // Any sign-out (incl. an expired session): stop FCM pushing to this browser. Dynamic import avoids an import cycle via the API client.
        import('@/lib/webPush').then((m) => m.forgetWebPush()).catch(() => {})
        set({
          user: null, token: null, company: null, features: [], subscription: null,
          activeBranchId: null, activeBranch: null, branches: [], supportCompanyId: null,
          businesses: [], activeBusinessId: null,
        })
      },
    }),
    {
      name: 'hrms-auth',
      // Sessions persisted before `activeBranch` existed on this store
      // rehydrate straight from localStorage without going through
      // setAuth/setActiveBranch, so they'd otherwise be stuck with
      // activeBranch: undefined until a fresh login. Backfill it on merge,
      // which (unlike onRehydrateStorage) runs synchronously and reliably
      // produces the actual hydrated state.
      merge: (persistedState, currentState) => {
        const merged = { ...currentState, ...persistedState }
        if (!merged.activeBranch && merged.branches?.length && merged.activeBranchId !== null) {
          merged.activeBranch = merged.branches.find((b) => b.id === merged.activeBranchId) ?? merged.branches[0] ?? null
        }
        return merged
      },
    }
  )
)
