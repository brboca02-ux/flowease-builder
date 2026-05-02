import { describe, it, expect, vi } from "vitest";
import { handleSingleQuery } from "../supabase-utils";

describe("handleSingleQuery", () => {
  it("deve retornar o primeiro item se um array com 1 item for retornado", async () => {
    const mockPromise = Promise.resolve({
      data: [{ id: 1, name: "teste" }],
      error: null,
      count: 1,
      status: 200,
      statusText: "OK",
    });

    const result = await handleSingleQuery(mockPromise, {
      table: "test",
      operation: "select",
      origin: "test"
    });

    expect(result).toEqual({ id: 1, name: "teste" });
  });

  it("deve retornar o dado diretamente se não for um array", async () => {
    const mockPromise = Promise.resolve({
      data: { id: 1, name: "teste" },
      error: null,
      count: 1,
      status: 200,
      statusText: "OK",
    });

    const result = await handleSingleQuery(mockPromise, {
      table: "test",
      operation: "select",
      origin: "test"
    });

    expect(result).toEqual({ id: 1, name: "teste" });
  });

  it("deve lançar erro se data for null e required=true", async () => {
    const mockPromise = Promise.resolve({
      data: null,
      error: null,
      count: 0,
      status: 200,
      statusText: "OK",
    });

    await expect(
      handleSingleQuery(mockPromise, {
        table: "test",
        operation: "select",
        origin: "test"
      })
    ).rejects.toThrow("Registro obrigatório não encontrado em test.");
  });

  it("deve retornar null se data for null e required=false", async () => {
    const mockPromise = Promise.resolve({
      data: null,
      error: null,
      count: 0,
      status: 200,
      statusText: "OK",
    });

    const result = await handleSingleQuery(mockPromise, {
      table: "test",
      operation: "select",
      origin: "test"
    }, { required: false });

    expect(result).toBeNull();
  });

  it("deve lançar erro real do supabase", async () => {
    const mockPromise = Promise.resolve({
      data: null,
      error: { message: "DB Error", details: "", hint: "", code: "500" },
      count: 0,
      status: 500,
      statusText: "Error",
    });

    await expect(
      handleSingleQuery(mockPromise, {
        table: "test",
        operation: "select",
        origin: "test"
      })
    ).rejects.toMatchObject({ message: "DB Error" });
  });

  it("deve lançar erro se múltiplos registros forem encontrados e required=true", async () => {
    const mockPromise = Promise.resolve({
      data: [{ id: 1 }, { id: 2 }],
      error: null,
      count: 2,
      status: 200,
      statusText: "OK",
    });

    await expect(
      handleSingleQuery(mockPromise, {
        table: "test",
        operation: "select",
        origin: "test"
      }, { required: true })
    ).rejects.toThrow("Integridade de dados violada em test: múltiplos registros encontrados.");
  });

  it("deve apenas avisar e retornar o primeiro se múltiplos registros forem encontrados e required=false", async () => {
    const mockPromise = Promise.resolve({
      data: [{ id: 1 }, { id: 2 }],
      error: null,
      count: 2,
      status: 200,
      statusText: "OK",
    });

    const consoleSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const result = await handleSingleQuery(mockPromise, {
      table: "test",
      operation: "select",
      origin: "test"
    }, { required: false });

    expect(result).toEqual({ id: 1 });
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});