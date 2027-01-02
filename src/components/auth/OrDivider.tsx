/**
 * Divisor "ou" entre o login social e o formulário de e-mail/senha.
 * Extraído de Auth.tsx para o arquivo ficar dentro do limite de linhas.
 */
export function OrDivider() {
  return (
    <div className="relative mb-6 mt-2">
      <div className="absolute inset-0 flex items-center">
        <span className="w-full border-t border-white/10" />
      </div>
      <div className="relative flex justify-center text-xs uppercase">
        <span className="bg-[#030508] px-2 text-white/30 backdrop-blur-xl">ou</span>
      </div>
    </div>
  );
}
