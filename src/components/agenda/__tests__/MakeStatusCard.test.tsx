import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import { MakeStatusCard } from "../MakeStatusCard";

interface MakeFixture {
  connected: boolean;
  last_callback_at: string | null;
  last_status: "success" | "error" | "unknown" | null;
  last_error: string | null;
}

function mockInfraStatus(make: MakeFixture) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ make }),
  } as Response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("MakeStatusCard", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("shows operational state with green badge when last_status is success", async () => {
    mockInfraStatus({
      connected: true,
      last_callback_at: new Date(Date.now() - 5 * 60_000).toISOString(),
      last_status: "success",
      last_error: null,
    });

    render(<MakeStatusCard />);

    await waitFor(() => {
      expect(screen.getByText("Sistema Operacional")).toBeInTheDocument();
    });
    expect(screen.getByText("Operacional")).toBeInTheDocument();
    expect(screen.getByText(/Último callback/i)).toBeInTheDocument();
    // Should NOT render the error banner
    expect(screen.queryByText(/Erro no último callback/i)).not.toBeInTheDocument();
  });

  it("shows error state with destructive icon and error message when last_status is error", async () => {
    mockInfraStatus({
      connected: true,
      last_callback_at: new Date(Date.now() - 60_000).toISOString(),
      last_status: "error",
      last_error: "Timeout reaching Instagram Graph API",
    });

    render(<MakeStatusCard />);

    await waitFor(() => {
      expect(screen.getByText("Erro no último callback")).toBeInTheDocument();
    });
    expect(
      screen.getByText("Timeout reaching Instagram Graph API"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Operacional")).not.toBeInTheDocument();
    expect(screen.queryByText("Sistema Operacional")).not.toBeInTheDocument();
  });

  it("shows waiting state when no callback has been received", async () => {
    mockInfraStatus({
      connected: false,
      last_callback_at: null,
      last_status: null,
      last_error: null,
    });

    render(<MakeStatusCard />);

    await waitFor(() => {
      expect(
        screen.getByText("Aguardando primeiro callback"),
      ).toBeInTheDocument();
    });
    expect(screen.queryByText("Operacional")).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Erro no último callback/i),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Último callback/i)).not.toBeInTheDocument();
  });

  it("polls /api/public/hooks/infra-status every 60 seconds", async () => {
    const fetchMock = mockInfraStatus({
      connected: true,
      last_callback_at: new Date().toISOString(),
      last_status: "success",
      last_error: null,
    });

    render(<MakeStatusCard />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith("/api/public/hooks/infra-status");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
