import { AlertTriangle, CheckCircle2, ExternalLink, Info, XCircle } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Badge } from '@/components/ui/badge';
import type { WorkspaceNotification } from '@/hooks/ui';
import type { NotificationGroup } from '@/lib/notifications/group-similar';
import { cn } from '@/lib/utils';

const typeConfig = {
  info: { icon: Info, color: 'text-primary', bg: 'bg-primary/10' },
  warning: { icon: AlertTriangle, color: 'text-warning', bg: 'bg-warning/10' },
  success: { icon: CheckCircle2, color: 'text-primary', bg: 'bg-primary/10' },
  error: { icon: XCircle, color: 'text-destructive', bg: 'bg-destructive/10' },
};

export function NotificationItem({
  group,
  onRead,
  onNavigate,
}: {
  group: NotificationGroup<WorkspaceNotification>;
  onRead: (ids: string[]) => void;
  onNavigate: (url: string) => void;
}) {
  const notification = group.head;
  const unreadIds = group.items.filter((n) => !n.is_read).map((n) => n.id);
  const unread = unreadIds.length > 0;
  const config = typeConfig[notification.type] || typeConfig.info;
  const Icon = config.icon;

  return (
    <div
      className={cn(
        'animate-fade-in',
        'group flex cursor-pointer gap-3 rounded-lg p-3 transition-all duration-200 hover:bg-muted/50 hover:shadow-sm',
        unread && 'border-l-2 border-primary bg-primary/5',
      )}
      onClick={() => {
        if (unread) onRead(unreadIds);
        if (notification.action_url) onNavigate(notification.action_url);
      }}
    >
      <div className={cn('mt-0.5 shrink-0 rounded-lg p-1.5', config.bg)}>
        <Icon className={cn('h-4 w-4', config.color)} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p
            className={cn(
              'text-sm font-medium leading-tight',
              unread && 'text-foreground',
              !unread && 'text-muted-foreground',
            )}
          >
            {notification.title}
          </p>
          {notification.action_url && (
            <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
          )}
        </div>
        <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{notification.message}</p>
        <div className="mt-1.5 flex items-center gap-2">
          <span className="text-[10px] text-muted-foreground">
            {formatDistanceToNow(new Date(notification.created_at), {
              addSuffix: true,
              locale: ptBR,
            })}
          </span>
          <Badge variant="outline" className="h-4 px-1.5 py-0 text-[9px]">
            {notification.category}
          </Badge>
          {group.items.length > 1 && (
            <Badge variant="secondary" className="h-4 px-1.5 py-0 text-[9px]">
              {group.items.length} avisos iguais
            </Badge>
          )}
        </div>
      </div>
    </div>
  );
}
