// Entrada do runner Vitest para o teste co-localizado da edge secure-upload
// (`supabase/functions/**` não está no include do vitest.config.ts). Espelha o
// padrão dos shims das edges irmãs: importa o teste co-localizado.
import "../../supabase/functions/secure-upload/index.path-por-dono.test.ts";
