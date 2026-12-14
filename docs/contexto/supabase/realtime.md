# Realtime

## Publications

| publication | all tables | insert | update | delete | truncate |
|---|---|---|---|---|---|
| supabase_realtime | não | sim | sim | sim | sim |
| supabase_realtime_messages_publication | não | sim | não | não | não |

## Tabelas publicadas (Postgres Changes)

| publication | tabela | replica identity |
|---|---|---|
| supabase_realtime | public.custom_kits | default |
| supabase_realtime | public.device_login_notifications | full |
| supabase_realtime | public.discount_approval_requests | full |
| supabase_realtime | public.kit_comments | default |
| supabase_realtime | public.login_attempts | full |
| supabase_realtime | public.notifications | full |
| supabase_realtime | public.order_items | full |
| supabase_realtime | public.orders | full |
| supabase_realtime | public.product_views | default |
| supabase_realtime | public.quote_items | full |
| supabase_realtime | public.quotes | full |
| supabase_realtime | public.search_analytics | default |
| supabase_realtime | public.user_notification_preferences | default |
| supabase_realtime | public.workspace_notifications | full |
| supabase_realtime_messages_publication | realtime.messages |  |

## Broadcast / Presence (policies em realtime.messages)

_nenhum_
