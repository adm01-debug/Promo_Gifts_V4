import { User } from 'lucide-react';

import { useAvatarUrl } from '@/hooks/useAvatarUrl';

interface HeaderAvatarProps {
  displayName: string;
  avatarPath?: string | null;
  avatarUrl?: string | null;
}

/** Foto do usuário no menu do topo: caminho privado assinado ou URL legada. */
export function HeaderAvatar({ displayName, avatarPath, avatarUrl }: HeaderAvatarProps) {
  const src = useAvatarUrl(avatarPath, avatarUrl);
  return (
    <div className="group/avatar relative">
      <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full border border-border/40 bg-muted transition-all duration-300 group-hover/avatar:border-primary/50 group-hover/avatar:shadow-[0_0_10px_rgba(var(--primary),0.3)]">
        {src ? (
          <img
            src={src}
            alt={displayName}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <User className="h-4 w-4 text-muted-foreground" />
        )}
      </div>
      <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-success shadow-sm ring-2 ring-background" />
    </div>
  );
}