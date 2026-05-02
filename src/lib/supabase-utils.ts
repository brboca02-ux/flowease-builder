import { PostgrestResponse, PostgrestSingleResponse, PostgrestMaybeSingleResponse } from "@supabase/supabase-js";

export interface QueryContext {
  table: string;
  operation: "select" | "insert" | "update" | "upsert" | "delete";
  filter?: string;
  origin?: string;
}

/**
 * Helper utilitário para tratar respostas do Supabase/PostgREST
 * Padroniza logs e tratamento de erros para consultas de registro único.
 */
export async function handleSingleQuery<T>(
  promise: any,
  context: QueryContext,
  options: { required: boolean } = { required: true }
): Promise<T | null> {
  const response = await promise;
  const { data, error } = response;
  const { table, operation, filter, origin } = context;
  const logPrefix = `[Supabase:${origin || "unknown"}] [${operation}:${table}]`;

  if (error) {
    console.error(`${logPrefix} Erro na query:`, {
      message: error.message,
      details: error.details,
      hint: error.hint,
      filter
    });
    throw error;
  }

  const isArray = Array.isArray(data);
  const rowCount = isArray ? data.length : data === null ? 0 : 1;

  if (rowCount > 1) {
    const msg = `${logPrefix} Múltiplos registros encontrados (${rowCount}) quando apenas um era esperado.`;
    if (options.required) {
      console.error(msg, { filter });
      throw new Error(`Integridade de dados violada em ${table}: múltiplos registros encontrados.`);
    } else {
      console.warn(msg, { filter });
    }
  }

  if (rowCount === 0) {
    if (options.required) {
      console.error(`${logPrefix} Nenhum registro encontrado.`, { filter });
      throw new Error(`Registro obrigatório não encontrado em ${table}.`);
    } else {
      console.log(`${logPrefix} Registro opcional não encontrado.`);
      return null;
    }
  }

  return isArray ? data[0] : data;
}