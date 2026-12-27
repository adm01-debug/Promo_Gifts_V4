import { useState, useEffect, useCallback, useRef } from 'react';
import { toast } from 'sonner';
import { untypedFrom } from '@/lib/supabase-untyped';

import { logger } from '@/lib/logger';
export interface IpWhitelistEntry {
  id: string;
  ip_address: string;
  label: string | null;
  is_active: boolean;
  created_at: string;
}

export interface CityWhitelistEntry {
  id: string;
  city_name: string;
  state: string | null;
  country_code: string;
  is_active: boolean;
  created_at: string;
}

export interface AccessBlockedLog {
  id: string;
  email: string | null;
  ip_address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  block_reason: string;
  user_agent: string | null;
  created_at: string;
}

export interface AccessSecuritySettings {
  id: string;
  ip_whitelist_enabled: boolean;
  city_whitelist_enabled: boolean;
  block_unknown_locations: boolean;
  max_failed_attempts: number;
  lockout_duration_minutes: number;
}

/**
 * Travas de acesso por IP e cidade. Grava nas MESMAS tabelas que o login lê
 * (`fn_check_login_allowed` e a edge `validate-access`): `ip_whitelist` e
 * `city_whitelist`. De maio a dezembro de 2026 esta tela gravou em
 * `ip_access_control`/`geo_allowed_countries`, que o login não consulta: o
 * cadastro parecia valer e não restringia nada.
 */
export function useAccessSecurity() {
  const [settings, setSettings] = useState<AccessSecuritySettings | null>(null);
  const [ips, setIps] = useState<IpWhitelistEntry[]>([]);
  const [cities, setCities] = useState<CityWhitelistEntry[]>([]);
  const [blockedLogs, setBlockedLogs] = useState<AccessBlockedLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchAll = useCallback(async () => {
    if (!mountedRef.current) return;
    setIsLoading(true);
    try {
      const [settingsRes, ipsRes, citiesRes, logsRes] = await Promise.all([
        untypedFrom('access_security_settings')
          .select(
            'id, ip_whitelist_enabled, city_whitelist_enabled, block_unknown_locations, max_failed_attempts, lockout_duration_minutes',
          )
          .limit(1)
          .maybeSingle(),
        untypedFrom('ip_whitelist')
          .select('id, ip_address, label, is_active, created_at')
          .order('created_at', { ascending: false }),
        untypedFrom('city_whitelist')
          .select('id, city_name, state, country_code, is_active, created_at')
          .order('city_name', { ascending: true }),
        untypedFrom('access_blocked_log')
          .select(
            'id, email, ip_address, city, state, country, block_reason, user_agent, created_at',
          )
          .order('created_at', { ascending: false })
          .limit(50),
      ]);

      if (!mountedRef.current) return;

      const settingsData = (settingsRes as unknown as { data: AccessSecuritySettings | null }).data;
      if (settingsData) setSettings(settingsData);

      if (ipsRes.data) setIps(ipsRes.data as IpWhitelistEntry[]);
      if (citiesRes.data) setCities(citiesRes.data as CityWhitelistEntry[]);
      if (logsRes.data) setBlockedLogs(logsRes.data as AccessBlockedLog[]);
    } catch (error) {
      if (!mountedRef.current) return;
      logger.error('Erro ao carregar configurações de acesso:', error);
    } finally {
      if (mountedRef.current) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const updateSettings = async (updates: Partial<AccessSecuritySettings>) => {
    if (!settings) return;
    const { error } = await untypedFrom('access_security_settings')
      .update(updates)
      .eq('id', settings.id);
    if (error) {
      toast.error('Erro ao atualizar configurações');
      return;
    }
    setSettings({ ...settings, ...updates });
    toast.success('Configurações atualizadas');
  };

  const addIp = async (ipAddress: string, label?: string) => {
    const { data, error } = await untypedFrom('ip_whitelist')
      .insert({ ip_address: ipAddress, label: label || null })
      .select('id, ip_address, label, is_active, created_at')
      .single();
    if (error || !data) {
      if ((error as { code?: string })?.code === '23505') toast.error('IP já cadastrado');
      else toast.error('Erro ao adicionar IP');
      return false;
    }
    setIps((prev) => [data as IpWhitelistEntry, ...prev]);
    toast.success('IP adicionado à whitelist');
    return true;
  };

  const removeIp = async (id: string) => {
    const { error } = await untypedFrom('ip_whitelist').delete().eq('id', id);
    if (error) {
      toast.error('Erro ao remover IP');
      return;
    }
    setIps((prev) => prev.filter((ip) => ip.id !== id));
    toast.success('IP removido');
  };

  const toggleIp = async (id: string, isActive: boolean) => {
    const { error } = await untypedFrom('ip_whitelist').update({ is_active: isActive }).eq('id', id);
    if (error) {
      toast.error('Erro ao atualizar IP');
      return;
    }
    setIps((prev) => prev.map((ip) => (ip.id === id ? { ...ip, is_active: isActive } : ip)));
  };

  const addCity = async (cityName: string, state?: string, countryCode = 'BR') => {
    const { data, error } = await untypedFrom('city_whitelist')
      .insert({ city_name: cityName, state: state || null, country_code: countryCode })
      .select('id, city_name, state, country_code, is_active, created_at')
      .single();
    if (error || !data) {
      if ((error as { code?: string })?.code === '23505') toast.error('Cidade já cadastrada');
      else toast.error('Erro ao adicionar cidade');
      return false;
    }
    setCities((prev) => [data as CityWhitelistEntry, ...prev]);
    toast.success('Cidade adicionada à whitelist');
    return true;
  };

  const removeCity = async (id: string) => {
    const { error } = await untypedFrom('city_whitelist').delete().eq('id', id);
    if (error) {
      toast.error('Erro ao remover cidade');
      return;
    }
    setCities((prev) => prev.filter((c) => c.id !== id));
    toast.success('Cidade removida');
  };

  const toggleCity = async (id: string, isActive: boolean) => {
    const { error } = await untypedFrom('city_whitelist')
      .update({ is_active: isActive })
      .eq('id', id);
    if (error) {
      toast.error('Erro ao atualizar cidade');
      return;
    }
    setCities((prev) => prev.map((c) => (c.id === id ? { ...c, is_active: isActive } : c)));
  };

  return {
    settings,
    ips,
    countries,
    cities: countries,
    blockedLogs,
    isLoading,
    updateSettings,
    addIp,
    removeIp,
    toggleIp,
    addCity: (cityName: string, state?: string, countryCode = 'BR') =>
      addCountry(countryCode, cityName + (state ? `, ${state}` : '')),
    removeCity: removeCountry,
    toggleCity: toggleCountry,
    refetch: fetchAll,
  };
}
