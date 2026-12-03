"use client";
import React, { useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { Toaster } from "@/components/ui/sonner";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";
import { useAuth, registerLogoutCallback } from "@/lib/auth-store";
const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
    "933171086472-ajmje2ohi7tieracdqa3l6muk9mpkblf.apps.googleusercontent.com";
function makeQueryClient() {
    return new QueryClient({
        defaultOptions: {
            queries: {
                staleTime: 30000,
                retry: 1,
                refetchOnWindowFocus: false,
            },
        },
    });
}
let browserQueryClient;
function getQueryClient() {
    if (typeof window === "undefined") {
        return makeQueryClient();
    }
    if (!browserQueryClient)
        browserQueryClient = makeQueryClient();
    return browserQueryClient;
}
export function Providers({ children }) {
    const queryClient = getQueryClient();
    const restore = useAuth((state) => state.restore);
    // Restore the session once on mount and wire query cache clearing on logout.
    useEffect(() => {
        registerLogoutCallback(() => queryClient.clear());
        void restore();
    }, [queryClient, restore]);
    return (<GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
      <QueryClientProvider client={queryClient}>
        <ErrorBoundary>{children}</ErrorBoundary>
        <Toaster richColors position="top-right"/>
      </QueryClientProvider>
    </GoogleOAuthProvider>);
}
