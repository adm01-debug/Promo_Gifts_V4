import { logger } from '@/lib/logger';
import { useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { untypedFrom } from '@/lib/supabase-untyped';
import { invokeEdge } from '@/lib/edge/safeInvokeCall';
import { getDeviceInfo } from '@/lib/device/deviceInfo';

export function useDeviceDetection(targetUserId?: string) {
  const { user } = useAuth();
  const effectiveUserId = targetUserId || user?.id;

  // `explicitUser` cobre o caso em que o caller já tem a sessão mas o
  // contexto ainda não propagou (ex.: SSOCallbackPage logo após
  // refreshSession — o callback capturado continuaria vendo user=null).
  const checkDevice = useCallback(
    async (explicitUser?: {
      id: string;
      email?: string;
    }): Promise<{
      isNewDevice: boolean;
      isNewIP: boolean;
      error?: string;
    }> => {
      const effectiveUser = explicitUser ?? user;
      if (!effectiveUser) {
        return { isNewDevice: false, isNewIP: false, error: 'No user logged in' };
      }

      try {
        const deviceInfo = getDeviceInfo();

        const { data, error } = await invokeEdge<{ isNewDevice: boolean; isNewIP: boolean }>(
          'detect-new-device',
          {
            body: {
              userId: effectiveUser.id,
              userEmail: effectiveUser.email,
              deviceInfo,
            },
          },
        );

        if (error) {
          logger.error('Error checking device:', error);
          return { isNewDevice: false, isNewIP: false, error: error.message };
        }

        return {
          isNewDevice: data?.isNewDevice || false,
          isNewIP: data?.isNewIP || false,
        };
      } catch (error: unknown) {
        logger.error('Device detection error:', error);
        return {
          isNewDevice: false,
          isNewIP: false,
          error: error instanceof Error ? error.message : 'Unknown error',
        };
      }
    },
    [user],
  );

  const getKnownDevices = useCallback(async () => {
    if (!effectiveUserId) return [];

    const { data, error } = await untypedFrom('user_known_devices')
      .select('*')
      .eq('user_id', effectiveUserId)
      .order('last_seen_at', { ascending: false })
      .limit(200);

    if (error) {
      logger.error('Error fetching known devices:', error);
      return [];
    }

    return data || [];
  }, [effectiveUserId]);

  const removeDevice = useCallback(
    async (deviceId: string): Promise<boolean> => {
      if (!effectiveUserId) return false;

      const { error } = await untypedFrom('user_known_devices')
        .delete()
        .eq('id', deviceId)
        .eq('user_id', effectiveUserId);

      if (error) {
        logger.error('Error removing device:', error);
        return false;
      }

      return true;
    },
    [effectiveUserId],
  );

  const trustDevice = useCallback(
    async (deviceId: string): Promise<boolean> => {
      if (!effectiveUserId) return false;

      const { data, error } = await untypedFrom('user_known_devices')
        .update({ is_trusted: true })
        .eq('id', deviceId)
        .eq('user_id', effectiveUserId)
        .select('id')
        .maybeSingle();

      if (error) {
        logger.error('Error trusting device:', error);
        return false;
      }

      return Boolean(data);
    },
    [effectiveUserId],
  );

  return {
    checkDevice,
    getKnownDevices,
    removeDevice,
    trustDevice,
    getDeviceInfo,
  };
}
