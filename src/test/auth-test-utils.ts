import { vi } from "vitest";

// Fábricas de Sessão
export const createAnonSession = (userId = "anon-123") => ({
  user: { id: userId, is_anonymous: true, email: "visitor@example.com" },
  access_token: "mock-anon-token",
  refresh_token: "mock-anon-refresh",
});

export const createRealSession = (userId = "user-456") => ({
  user: { id: userId, is_anonymous: false, email: "user@example.com" },
  access_token: "mock-real-token",
  refresh_token: "mock-real-refresh",
});

export const createAdminSession = (userId = "admin-789") => ({
  user: { 
    id: userId, 
    is_anonymous: false, 
    email: "admin@autoflow.ai",
    app_metadata: { role: "admin" },
    user_metadata: { is_admin: true }
  },
  access_token: "mock-admin-token",
});

// Setup de Mocks sem hoisting issues
const mockUnsubscribe = vi.fn();
const mockOnAuthStateChange = vi.fn(() => ({
  data: { subscription: { unsubscribe: mockUnsubscribe } },
}));

export const supabaseMock = {
  auth: {
    getSession: vi.fn(),
    signInAnonymously: vi.fn(),
    signInWithPassword: vi.fn(),
    signInWithOAuth: vi.fn(),
    signOut: vi.fn(),
    onAuthStateChange: mockOnAuthStateChange,
    updateUser: vi.fn(),
    resetPasswordForEmail: vi.fn(),
  },
  from: vi.fn(() => ({
    select: vi.fn().mockReturnThis(),
    insert: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
    delete: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    single: vi.fn().mockReturnThis(),
  })),
};

export const simulateCallbackUrl = (params: Record<string, string>, hash = "") => {
  const searchParams = new URLSearchParams(params).toString();
  delete (window as any).location;
  window.location = {
    origin: "http://localhost",
    pathname: "/auth/callback",
    search: searchParams ? `?${searchParams}` : "",
    hash: hash ? `#${hash}` : "",
  } as any;
};
