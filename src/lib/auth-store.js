"use client";
import { create } from "zustand";
import { authApi, setToken, getToken, apiClient, registerUnauthorizedHandler } from "@/lib/api";

let onLogoutCallback = null;
export function registerLogoutCallback(callback) {
    onLogoutCallback = callback;
}

export const useAuth = create((set) => ({
    user: null,
    token: getToken(),
    loading: true,
    initialized: false,
    loginTransitionActive: false,
    googleLogin: async (credential, options = {}) => {
        const { token, user } = await authApi.googleLogin(credential);
        setToken(token);
        if (onLogoutCallback)
            onLogoutCallback();
        set({
            user,
            token,
            initialized: true,
            loginTransitionActive: Boolean(options.withTransition),
        });
        return user;
    },
    finishLoginTransition: () => {
        set({ loginTransitionActive: false });
    },
    updateUser: (patch) => {
        set((state) => (state.user ? { user: { ...state.user, ...patch } } : state));
    },
    logout: () => {
        setToken(null);
        if (onLogoutCallback)
            onLogoutCallback();
        set({ user: null, token: null, loginTransitionActive: false });
    },
    restore: async () => {
        const token = getToken();
        if (!token) {
            set({ user: null, token: null, loading: false, initialized: true, loginTransitionActive: false });
            return;
        }
        try {
            const { user } = await authApi.me();
            set({ user, token, loading: false, initialized: true, loginTransitionActive: false });
        }
        catch {
            setToken(null);
            set({ user: null, token: null, loading: false, initialized: true, loginTransitionActive: false });
        }
    },
}));

registerUnauthorizedHandler(() => {
    const state = useAuth.getState();
    if (state.initialized && (state.user || state.token)) {
        state.logout();
    }
});
// Convenience role-check selectors.
export const useIsDentist = () => useAuth((state) => { var _a; return ((_a = state.user) === null || _a === void 0 ? void 0 : _a.role) === "dentist"; });
export const useIsAssistant = () => useAuth((state) => { var _a; return ((_a = state.user) === null || _a === void 0 ? void 0 : _a.role) === "assistant"; });
export const useIsPatient = () => useAuth((state) => { var _a; return ((_a = state.user) === null || _a === void 0 ? void 0 : _a.role) === "patient"; });
export const useIsStaff = () => useAuth((state) => { var _a, _b; return ((_a = state.user) === null || _a === void 0 ? void 0 : _a.role) === "dentist" || ((_b = state.user) === null || _b === void 0 ? void 0 : _b.role) === "assistant"; });
export const useIsAuthenticated = () => useAuth((state) => !!state.user);
/** Role helper usable outside React components. */
export function roleOf(user) {
    var _a;
    return (_a = user === null || user === void 0 ? void 0 : user.role) !== null && _a !== void 0 ? _a : null;
}
export { apiClient };
