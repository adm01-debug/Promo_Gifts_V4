import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useAvatarUrl } from '@/hooks/useAvatarUrl';

interface UserAvatarProps {
  avatarPath?: string | null;
  avatarUrl?: string | null;
  name?: string | null;
  className?: string;
}

/** Avatar de usuário que aceita o caminho privado (`profiles.avatar_path`) ou a URL legada. */
export function UserAvatar({ avatarPath, avatarUrl, name, className }: UserAvatarProps) {
  const src = useAvatarUrl(avatarPath, avatarUrl);
  return (
    <Avatar className={className}>
      <AvatarImage src={src || undefined} alt={name || ''} />
      <AvatarFallback className="bg-muted text-xs">
        {(name || '?').charAt(0).toUpperCase()}
      </AvatarFallback>
    </Avatar>
  );
}