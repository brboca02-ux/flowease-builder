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
  promise: PromiseLike<PostgrestResponse<T> | PostgrestSingleResponse<T> | PostgrestMaybeSingleResponse<T>>,
  context: QueryContext,
  options: { required: boolean } = { required: true }
): Promise<T | null> {
  const response = (await promise) as PostgrestSingleResponse<T>;
  const { data, error, count } = response;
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

  // PostgREST return multiple rows if we don't use .single()/.maybeSingle()
  // but even with them, we should be defensive if count is available.
  if (Array.isArray(data) && data.length > 1) {
    console.warn(`${logPrefix} Múltiplos registros encontrados (${data.length}) quando apenas um era esperado.`, { filter });
  }

  if (data === null || (Array.isArray(data) && data.length === 0)) {
    if (options.required) {
      console.error(`${logPrefix} Nenhum registro encontrado.`, { filter });
      throw new Error(`Registro obrigatório não encontrado em ${table}.`);
    } else {
      console.log(`${logPrefix} Registro opcional não encontrado.`);
      return null;
    }
  }

  // If it's an array with one element (standard select behavior without .single())
  if (Array.isArray(data)) {
    return data[0];
  }

  return data;
}