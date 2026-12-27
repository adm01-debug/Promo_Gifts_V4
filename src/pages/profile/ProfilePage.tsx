import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Palette, RefreshCw, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { PageSEO } from '@/components/seo/PageSEO';
import { PasswordStrengthIndicator } from '@/components/auth/PasswordStrengthIndicator';
import { WithdrawConsentCard } from '@/components/legal/WithdrawConsentCard';
import { RoleBadge } from '@/components/RoleBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { DoNotDisturbCard } from '@/components/notifications/DoNotDisturbCard';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import { resetPasswordSchema, type ResetPasswordFormData } from '@/lib/validations/authSchema';
import { ProfileSecurityCard } from '@/pages/profile/ProfileSecurityCard';
import { authService } from '@/services/authService';

const NAME_MAX = 200;
const PHONE_MAX = 30;

function ProfileDataCard() {
  const { user, profile, role, rolesLoaded, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setFullName(profile?.full_name ?? '');
    setPhone(profile?.phone ?? '');
  }, [profile?.full_name, profile?.phone]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!user) return;
    if (!fullName.trim()) {
      toast.error('Informe o seu nome.');
      return;
    }
    setIsSaving(true);
    const { data, error } = await supabase
      .from('profiles')
      .update({ full_name: fullName.trim(), phone: phone.trim() || null })
      .eq('user_id', user.id)
      .select('user_id');
    // Sem linha devolvida o banco recusou a gravação sem acusar erro.
    if (error || !data?.length) {
      logger.error('[ProfilePage] falha ao salvar o perfil', error);
      toast.error('Não foi possível salvar o seu perfil. Tente novamente.');
    } else {
      await refreshProfile();
      toast.success('Perfil atualizado.');
    }
    setIsSaving(false);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Meus dados</CardTitle>
        <CardDescription>Nome e telefone usados para identificar você no sistema.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="profile-name">Nome</Label>
            <Input
              id="profile-name"
              value={fullName}
              maxLength={NAME_MAX}
              onChange={(e) => setFullName(e.target.value)}
              autoComplete="name"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="profile-phone">Telefone</Label>
            <Input
              id="profile-phone"
              type="tel"
              value={phone}
              maxLength={PHONE_MAX}
              onChange={(e) => setPhone(e.target.value)}
              autoComplete="tel"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="profile-email">E-mail de acesso</Label>
            <Input id="profile-email" value={user?.email ?? ''} readOnly disabled />
          </div>
          <div className="flex items-center justify-between gap-2">
            {rolesLoaded ? <RoleBadge role={role} /> : <span />}
            <Button type="submit" disabled={isSaving || !user} className="gap-2">
              {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
              Salvar
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function PasswordCard() {
  const form = useForm<ResetPasswordFormData>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    const res = await authService.updatePasswordSafe(values.password);
    if (res.kind === 'err') {
      toast.error(res.userMessage);
      return;
    }
    form.reset();
    toast.success('Senha alterada.');
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Trocar senha</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="profile-password">Nova senha</Label>
            <Input
              id="profile-password"
              type="password"
              autoComplete="new-password"
              {...form.register('password')}
            />
            {errors.password && (
              <p role="alert" className="text-xs text-destructive">
                {errors.password.message}
              </p>
            )}
            <PasswordStrengthIndicator password={form.watch('password')} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="profile-password-confirm">Repita a nova senha</Label>
            <Input
              id="profile-password-confirm"
              type="password"
              autoComplete="new-password"
              {...form.register('confirmPassword')}
            />
            {errors.confirmPassword && (
              <p role="alert" className="text-xs text-destructive">
                {errors.confirmPassword.message}
              </p>
            )}
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={isSubmitting} className="gap-2">
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Alterar senha
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export default function ProfilePage() {
  const { profile, isLoading, refreshProfile } = useAuth();

  return (
    <>
      <PageSEO title="Meu perfil" description="Seus dados de acesso." path="/perfil" />
      <div className="mx-auto w-full max-w-3xl animate-fade-in space-y-4 px-3 py-4 pb-24 md:pb-6">
        <h1
          data-testid="page-title-perfil"
          className="flex items-center gap-2 font-display text-2xl font-bold"
        >
          <UserRound className="h-6 w-6 text-primary" /> Meu perfil
        </h1>

        {isLoading ? (
          <p role="status" className="py-12 text-center text-sm text-muted-foreground">
            Carregando o seu perfil…
          </p>
        ) : !profile ? (
          <Card className="border-destructive/50">
            <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
              <p role="alert" className="text-sm text-muted-foreground">
                Não foi possível carregar o seu perfil.
              </p>
              <Button variant="outline" onClick={() => refreshProfile()} className="gap-2">
                <RefreshCw className="h-4 w-4" />
                Tentar novamente
              </Button>
            </CardContent>
          </Card>
        ) : (
          <ProfileDataCard />
        )}

        <DoNotDisturbCard />

        <PasswordCard />

        <ProfileSecurityCard />

        <WithdrawConsentCard />

        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-2 py-4">
            <p className="text-sm text-muted-foreground">Cores e aparência do sistema.</p>
            <Button asChild variant="outline" size="sm" className="gap-2">
              <Link to="/admin/temas">
                <Palette className="h-4 w-4" />
                Aparência
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
