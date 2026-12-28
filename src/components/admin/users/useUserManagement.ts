import { logger } from '@/lib/logger';
import { useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { invokeEdge } from '@/lib/edge/safeInvokeCall';
import { type AppRole, type UserWithRole } from './types';
import { isDuplicateAccountError } from '@/lib/auth/is-duplicate-account-error';
import { validarImagem } from '@/lib/security/file-validation';
import {
  AVATARS_BUCKET,
  DEFAULT_SIGNED_URL_TTL_SECONDS,
  resolveStorageAssetUrl,
} from '@/lib/storage-assets';

const HAS_UPPERCASE_RE = /[A-Z]/;
const HAS_LOWERCASE_RE = /[a-z]/;
const HAS_DIGIT_RE = /[0-9]/;
const HAS_SPECIAL_RE = /[!@#$%^&*(),.?":{}|<>]/;

/**
 * Forma explícita do row de `profiles` com o embed `user_roles(role)`.
 * O relacionamento profiles↔user_roles (via user_id) não é reconhecido pelos
 * tipos gerados do Supabase, então `.returns<T>()` evita a inferência profunda
 * (TS2589) e tipa o embed corretamente (dispensa o cast que gerava TS2352).
 */
type ProfileWithRoles = {
  id: string;
  user_id: string | null;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
  avatar_path?: string | null;
  is_active: boolean | null;
  created_at: string;
  user_roles: { role: string }[] | null;
};

export function useUserManagement() {
  const [users, setUsers] = useState<UserWithRole[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    try {
      // `select` tipado como `string` (não literal) evita que o parser de tipos
      // do PostgREST recurra no embed `user_roles(role)` — relacionamento não
      // reconhecido pelos tipos gerados — que causava TS2589 (instanciação
      // profunda). `.returns<T>()` fornece a forma final do resultado.
      const selectCols =
        'id, user_id, full_name, email, avatar_url, avatar_path, is_active, created_at, user_roles(role)';
      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select(selectCols)
        .order('created_at', { ascending: false })
        .returns<ProfileWithRoles[]>();

      if (profilesError) throw profilesError;

      const usersWithRoles: UserWithRole[] = (profiles ?? [])
        .filter(
          (profile): profile is ProfileWithRoles & { user_id: string } => profile.user_id !== null,
        )
        .map((profile) => {
          const roles = profile.user_roles;
          const primaryRole = roles?.[0]?.role;
          return {
            id: profile.id,
            user_id: profile.user_id,
            full_name: profile.full_name,
            email: profile.email,
            avatar_url: profile.avatar_url,
            avatar_path: profile.avatar_path ?? null,
            role: (primaryRole as AppRole) || 'vendedor',
            created_at: profile.created_at,
            is_active: profile.is_active,
          };
        });

      setUsers(usersWithRoles);
    } catch (error) {
      logger.error('Error fetching users:', error);
      toast.error('Erro ao carregar usuários');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleRoleChange = async (userId: string, newRole: AppRole) => {
    setUpdatingUserId(userId);
    try {
      const { error } = await supabase
        .from('user_roles')
        .update({ role: newRole })
        .eq('user_id', userId);
      if (error) throw error;

      setUsers((prev) => prev.map((u) => (u.user_id === userId ? { ...u, role: newRole } : u)));
      const label =
        newRole === 'dev'
          ? 'Dev'
          : newRole === 'supervisor' || newRole === 'admin' || newRole === 'manager'
            ? 'Supervisor'
            : 'Agente';
      toast.success(`Usuário alterado para ${label}`);
    } catch (error) {
      logger.error('Error updating role:', error);
      toast.error('Erro ao atualizar permissão');
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleCreateUser = async (form: {
    full_name: string;
    email: string;
    password: string;
    role: AppRole;
  }) => {
    if (!form.email || !form.password) {
      toast.error('Email e senha são obrigatórios');
      return false;
    }
    if (form.password.length < 8) {
      toast.error('A senha deve ter no mínimo 8 caracteres');
      return false;
    }
    if (
      !HAS_UPPERCASE_RE.test(form.password) ||
      !HAS_LOWERCASE_RE.test(form.password) ||
      !HAS_DIGIT_RE.test(form.password) ||
      !HAS_SPECIAL_RE.test(form.password)
    ) {
      toast.error('A senha deve conter maiúscula, minúscula, número e caractere especial');
      return false;
    }
    try {
      const { data, error } = await invokeEdge<{ error?: string }>('manage-users', {
        body: {
          action: 'create',
          email: form.email.trim(),
          password: form.password,
          full_name: form.full_name.trim(),
          role: form.role,
        },
        op: 'manage-users.create',
        preserveErrorData: true,
      });
      if (error) throw new Error(data?.error ?? error.message);
      if (data?.error) throw new Error(data.error);
      toast.success('Usuário criado com sucesso');
      await fetchUsers();
      return true;
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      if (isDuplicateAccountError(msg)) {
        toast.error('Este e-mail já está cadastrado', {
          description: 'Já existe um usuário com este e-mail no sistema.',
        });
      } else {
        toast.error('Erro ao criar usuário', { description: msg });
      }
      return false;
    }
  };

  const handleDeleteUser = async (userId: string) => {
    try {
      const { data, error } = await invokeEdge<{ error?: string }>('manage-users', {
        body: { action: 'delete', user_id: userId },
        op: 'manage-users.delete',
        preserveErrorData: true,
      });
      if (error) throw new Error(data?.error ?? error.message);
      if (data?.error) throw new Error(data.error);
      toast.success('Usuário excluído com sucesso');
      setUsers((prev) => prev.filter((u) => u.user_id !== userId));
      return true;
    } catch (error: unknown) {
      logger.error('Error deleting user:', error);
      toast.error('Erro ao excluir usuário', {
        description: 'Não foi possível excluir o usuário.',
      });
      return false;
    }
  };

  const handleSaveEdit = async (
    userId: string,
    form: { full_name: string; email: string; is_active: boolean },
  ) => {
    try {
      const { data, error } = await invokeEdge<{ error?: string; sessions_revoked?: boolean }>(
        'manage-users',
        {
          body: {
            action: 'update_profile',
            user_id: userId,
            full_name: form.full_name.trim() || null,
            email: form.email.trim() || null,
            is_active: form.is_active,
          },
          op: 'manage-users.update_profile',
          preserveErrorData: true,
        },
      );
      if (error) throw new Error(data?.error ?? error.message);
      if (data?.error) throw new Error(data.error);

      setUsers((prev) =>
        prev.map((u) =>
          u.user_id === userId
            ? {
                ...u,
                full_name: form.full_name.trim() || null,
                email: form.email.trim() || null,
                is_active: form.is_active,
              }
            : u,
        ),
      );
      // A edge devolve `sessions_revoked` ao desativar. Se veio `false`, o
      // perfil ficou inativo mas o refresh token segue valendo: sem este aviso
      // o admin lê "atualizado com sucesso" e o desligado continua operando.
      if (!form.is_active && data?.sessions_revoked === false) {
        toast.warning('Usuário desativado, mas as sessões abertas seguem válidas', {
          description: 'Encerre as sessões em Administração → Sessões para cortar o acesso agora.',
        });
      } else {
        toast.success('Usuário atualizado com sucesso');
      }
      return true;
    } catch (error: unknown) {
      logger.error('Error updating user:', error);
      toast.error('Erro ao atualizar usuário', {
        description: 'Não foi possível atualizar o usuário.',
      });
      return false;
    }
  };

  const handleAvatarUpload = async (userId: string, file: File) => {
    const { valid, error: erroArquivo } = await validarImagem(file, 5);
    if (!valid) {
      toast.error(erroArquivo || 'Arquivo inválido');
      return null;
    }
    try {
      const ext = file.name.split('.').pop();
      const filePath = `${userId}/avatar.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from(AVATARS_BUCKET)
        .upload(filePath, file, { upsert: true });
      if (uploadError) throw uploadError;
      // Bucket privado: guarda o caminho e assina a URL (1h) para exibir agora.
      const publicUrl = await resolveStorageAssetUrl(
        { path: filePath },
        AVATARS_BUCKET,
        DEFAULT_SIGNED_URL_TTL_SECONDS,
      );
      // BUG-AVATAR-UPDATE-SILENT-FAIL FIX: bare await swallowed RLS errors.
      const { data: profileData, error: profileErr } = await invokeEdge<{ error?: string }>(
        'manage-users',
        {
          body: {
            action: 'update_profile',
            user_id: userId,
            // URL assinada expira em 1h: persistir só o caminho (fonte da verdade).
            avatar_url: null,
            avatar_path: filePath,
          },
          op: 'manage-users.update_avatar',
          preserveErrorData: true,
        },
      );
      if (profileErr) throw new Error(profileData?.error ?? profileErr.message);
      if (profileData?.error) throw new Error(profileData.error);
      setUsers((prev) =>
        prev.map((u) =>
          u.user_id === userId ? { ...u, avatar_url: null, avatar_path: filePath } : u,
        ),
      );
      toast.success('Foto atualizada com sucesso');
      return publicUrl;
    } catch (error: unknown) {
      logger.error('Error uploading avatar:', error);
      toast.error('Erro ao enviar foto', {
        description: 'Não foi possível enviar a foto de perfil.',
      });
      return null;
    }
  };

  const handleRemoveAvatar = async (userId: string) => {
    try {
      // BUG-AVATAR-REMOVE-SILENT-FAIL FIX: bare await swallowed RLS errors.
      const { data: removeData, error: invokeErr } = await invokeEdge<{ error?: string }>(
        'manage-users',
        {
          body: { action: 'update_profile', user_id: userId, avatar_url: null, avatar_path: null },
          op: 'manage-users.remove_avatar',
          preserveErrorData: true,
        },
      );
      const removeErr = invokeErr
        ? new Error(removeData?.error ?? invokeErr.message)
        : removeData?.error
          ? new Error(removeData.error)
          : null;
      if (removeErr) {
        logger.warn('[useUserManagement] avatar remove failed:', removeErr);
        toast.error('Erro ao remover foto');
        return false;
      }
      setUsers((prev) =>
        prev.map((u) => (u.user_id === userId ? { ...u, avatar_url: null, avatar_path: null } : u)),
      );
      toast.success('Foto removida');
      return true;
    } catch {
      toast.error('Erro ao remover foto');
      return false;
    }
  };

  return {
    users,
    isLoading,
    updatingUserId,
    fetchUsers,
    handleRoleChange,
    handleCreateUser,
    handleDeleteUser,
    handleSaveEdit,
    handleAvatarUpload,
    handleRemoveAvatar,
  };
}
