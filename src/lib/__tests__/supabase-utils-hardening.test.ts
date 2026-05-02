import { describe, it, expect, vi } from "vitest";
import { handleSingleQuery } from "../supabase-utils";

describe("handleSingleQuery Comprehensive Hardening Tests", () => {
  it("0 linhas - registro OBRIGATÓRIO (deve lançar erro)", async () => {
    const mockPromise = Promise.resolve({
      data: null,
      error: null,
      count: 0
    });

    await expect(
      handleSingleQuery(mockPromise, {
        table: "test_table",
        operation: "select",
        origin: "QA_Test"
      }, { required: true })
    ).rejects.toThrow("Registro obrigatório não encontrado em test_table.");
  });

  it("0 linhas - registro OPCIONAL (deve retornar null)", async () => {
    const mockPromise = Promise.resolve({
      data: null,
      error: null,
      count: 0
    });

    const result = await handleSingleQuery(mockPromise, {
      table: "test_table",
      operation: "select",
      origin: "QA_Test"
    }, { required: false });

    expect(result).toBeNull();
  });

  it("1 linha - objeto direto (deve retornar o objeto)", async () => {
    const mockData = { id: "123", name: "Success" };
    const mockPromise = Promise.resolve({
      data: mockData,
      error: null,
      count: 1
    });

    const result = await handleSingleQuery(mockPromise, {
      table: "test_table",
      operation: "select",
      origin: "QA_Test"
    });

    expect(result).toEqual(mockData);
  });

  it("1 linha - array de 1 item (deve retornar o item)", async () => {
    const mockData = [{ id: "123", name: "Success Array" }];
    const mockPromise = Promise.resolve({
      data: mockData,
      error: null,
      count: 1
    });

    const result = await handleSingleQuery(mockPromise, {
      table: "test_table",
      operation: "select",
      origin: "QA_Test"
    });

    expect(result).toEqual(mockData[0]);
  });

  it("Múltiplas linhas - registro OBRIGATÓRIO (deve lançar erro de integridade)", async () => {
    const mockData = [{ id: "1" }, { id: "2" }];
    const mockPromise = Promise.resolve({
      data: mockData,
      error: null,
      count: 2
    });

    await expect(
      handleSingleQuery(mockPromise, {
        table: "test_table",
        operation: "select",
        origin: "QA_Test"
      }, { required: true })
    ).rejects.toThrow("Integridade de dados violada em test_table: múltiplos registros encontrados.");
  });

  it("Múltiplas linhas - registro OPCIONAL (deve avisar e retornar o primeiro)", async () => {
    const mockData = [{ id: "1" }, { id: "2" }];
    const mockPromise = Promise.resolve({
      data: mockData,
      error: null,
      count: 2
    });

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const result = await handleSingleQuery(mockPromise, {
      table: "test_table",
      operation: "select",
      origin: "QA_Test"
    }, { required: false });

    expect(result).toEqual(mockData[0]);
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it("Erro real do banco (deve propagar o erro)", async () => {
    const mockError = { message: "PGRST_ERROR", details: "RLS violation", code: "403" };
    const mockPromise = Promise.resolve({
      data: null,
      error: mockError,
      count: 0
    });

    await expect(
      handleSingleQuery(mockPromise, {
        table: "test_table",
        operation: "select",
        origin: "QA_Test"
      })
    ).rejects.toMatchObject({ message: "PGRST_ERROR" });
  });

  it("INSERT com retorno nulo (deve falhar)", async () => {
    const mockPromise = Promise.resolve({
      data: null,
      error: null,
      count: 0
    });

    await expect(
      handleSingleQuery(mockPromise, {
        table: "test_table",
        operation: "insert",
        origin: "QA_Test"
      })
    ).rejects.toThrow("Registro obrigatório não encontrado em test_table.");
  });
});