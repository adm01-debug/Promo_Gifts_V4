/** Avisos iguais que chegam em até 5 minutos viram uma linha só. */
export const GROUP_WINDOW_MS = 5 * 60_000;

interface Groupable {
  id: string;
  type: string;
  category: string;
  title: string;
  action_url?: string | null;
  created_at: string;
}

export interface NotificationGroup<T extends Groupable> {
  /** O aviso mais recente, que representa o grupo. */
  head: T;
  items: T[];
}

/**
 * Espera a lista do mais novo para o mais antigo. "Igual" é mesmo tipo, categoria,
 * título e destino; a janela conta a partir do mais recente do grupo.
 */
export function groupSimilar<T extends Groupable>(list: T[]): NotificationGroup<T>[] {
  const groups: NotificationGroup<T>[] = [];
  const open = new Map<string, NotificationGroup<T>>();
  for (const item of list) {
    const key = JSON.stringify([item.type, item.category, item.title, item.action_url ?? '']);
    const group = open.get(key);
    if (
      group &&
      Date.parse(group.head.created_at) - Date.parse(item.created_at) <= GROUP_WINDOW_MS
    ) {
      group.items.push(item);
    } else {
      const created = { head: item, items: [item] };
      groups.push(created);
      open.set(key, created);
    }
  }
  return groups;
}
