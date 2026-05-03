/**
 * @deprecated Mantido apenas como shim para imports existentes.
 *
 * Os templates agora são gerados dinamicamente a partir do perfil do usuário
 * em `@/lib/dynamic-templates`. Este arquivo NÃO contém mais nenhum template
 * fixo de cliente específico.
 */
import type { ContentCategory, PostType } from "@/lib/agenda-api";

export interface DSVTemplate {
  id: string;
  category: ContentCategory;
  post_type: PostType;
  name: string;
  hook: string;
  caption: string;
  hashtags: string[];
}

/** Lista vazia — substituída por geração dinâmica em runtime. */
export const DSV_TEMPLATES: DSVTemplate[] = [];
