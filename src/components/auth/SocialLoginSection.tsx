import { useEffect, useState } from 'react';
import { isAuthProviderEnabled } from '@/lib/auth/authProviders';
import { SocialLoginButtons, type SocialLoginButtonsProps } from './SocialLoginButtons';

/**
 * Login com Google, só quando o provedor está ligado no servidor. Desligado, o botão
 * sempre terminava em erro; ao ligar o provedor no painel, ele aparece sem novo deploy.
 */
export function SocialLoginSection(props: SocialLoginButtonsProps) {
  const [googleEnabled, setGoogleEnabled] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    isAuthProviderEnabled('google', controller.signal).then((enabled) => {
      if (!controller.signal.aborted) setGoogleEnabled(enabled);
    });
    return () => controller.abort();
  }, []);

  if (!googleEnabled) return null;

  return (
    <>
      <div className="relative mb-6 mt-2">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t border-white/10" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-[#030508] px-2 text-white/30 backdrop-blur-xl">ou</span>
        </div>
      </div>
      <SocialLoginButtons {...props} />
    </>
  );
}
