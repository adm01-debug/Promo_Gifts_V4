export type RouteRole = 'admin' | 'authenticated' | 'dev' | 'public';
export type RouteGuard = 'AdminRoute' | 'DevRoute' | 'ProtectedRoute' | 'public';

export interface RbacRouteEntry {
  path: string;
  label: string;
  guard: RouteGuard;
  role: RouteRole;
  mfaAal2: boolean;
  rlsHelper?: string;
  notes?: string;
  category:
    | 'admin'
    | 'ai'
    | 'audit'
    | 'catalog'
    | 'connections'
    | 'ops'
    | 'public'
    | 'secrets'
    | 'telemetry'
    | 'user';
}
