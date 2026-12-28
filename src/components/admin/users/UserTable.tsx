import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { UserAvatar } from '@/components/users/UserAvatar';
import { Loader2, Pencil, Trash2, ArrowUpCircle } from 'lucide-react';
import { RoleBadge } from '@/components/RoleBadge';
import { useDpColaboradores } from '@/hooks/admin/useDpColaboradores';
import { type UserWithRole } from './types';

interface UserTableProps {
  users: UserWithRole[];
  currentUserId: string | undefined;
  updatingUserId: string | null;
  onEditUser: (user: UserWithRole) => void;
  /** Ausente = sem o botão (trocar papel exige is_admin no banco). */
  onChangeRole?: (user: UserWithRole) => void;
  onDeleteUser: (user: UserWithRole) => void;
  /** Atalho de promoção rápida (só aparece para agentes ativos). */
  onPromoteUser?: (user: UserWithRole) => void;
}

export function UserTable({
  users,
  currentUserId,
  updatingUserId,
  onEditUser,
  onChangeRole,
  onDeleteUser,
  onPromoteUser,
}: UserTableProps) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Usuário</TableHead>
          <TableHead>Email</TableHead>
          <TableHead>Role</TableHead>
          <TableHead>Cargo (DP)</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Criado em</TableHead>
          <TableHead className="text-right">Ações</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {users.map((userItem) => {
          return (
            <TableRow key={userItem.id}>
              <TableCell className="font-medium">
                <div className="flex items-center gap-3">
                  <UserAvatar
                    avatarPath={userItem.avatar_path}
                    avatarUrl={userItem.avatar_url}
                    name={userItem.full_name}
                    className="h-8 w-8"
                  />
                  <div className="flex items-center gap-2">
                    {userItem.full_name || 'Sem nome'}
                    {userItem.user_id === currentUserId && (
                      <Badge variant="outline" className="text-xs">
                        Você
                      </Badge>
                    )}
                  </div>
                </div>
              </TableCell>
              <TableCell className="text-muted-foreground">{userItem.email || '-'}</TableCell>
              <TableCell>
                <CargoDoColaborador email={userItem.email} />
              </TableCell>
              <TableCell>
                <RoleBadge role={userItem.role} />
              </TableCell>
              <TableCell>
                <Badge variant={userItem.is_active !== false ? 'outline' : 'secondary'}>
                  {userItem.is_active !== false ? 'Ativo' : 'Inativo'}
                </Badge>
              </TableCell>
              <TableCell className="text-muted-foreground">
                {new Date(userItem.created_at).toLocaleDateString('pt-BR')}
              </TableCell>
              <TableCell className="text-right">
                <div className="flex items-center justify-end gap-2">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Editar"
                    className="h-8 w-8"
                    onClick={() => onEditUser(userItem)}
                    title="Editar usuário"
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  {userItem.user_id !== currentUserId && (
                    <>
                      {onPromoteUser && userItem.role === 'vendedor' && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="gap-1 text-primary hover:text-primary"
                          onClick={() => onPromoteUser(userItem)}
                          title="Promover a Supervisor"
                        >
                          <ArrowUpCircle className="h-4 w-4" />
                          Promover
                        </Button>
                      )}
                      {onChangeRole && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => onChangeRole(userItem)}
                          disabled={updatingUserId === userItem.user_id}
                        >
                          {updatingUserId === userItem.user_id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            'Alterar Role'
                          )}
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Excluir"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => onDeleteUser(userItem)}
                        title="Excluir usuário"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </>
                  )}
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

// Cargo vem do Departamento Pessoal e é casado por e-mail: papel de sistema
// ("admin") não diz o que a pessoa faz na empresa ("Gerente Comercial").
//
// Três estados distintos, de propósito: a ponte do RH pode estar fora do ar, e
// nesse caso "—" mentiria — leria como "esta pessoa não tem cargo" numa coluna
// onde a ausência de cadastro no RH também é válida (admin de sistema pode não
// ser pessoa do RH). O traço fica só para o caso em que a fonte respondeu.
export function CargoDoColaborador({ email }: { email: string | null | undefined }) {
  const { data: colaboradores, isError, isLoading } = useDpColaboradores();

  if (isLoading) {
    return (
      <span className="text-xs text-muted-foreground" aria-hidden>
        ···
      </span>
    );
  }

  if (isError) {
    return (
      <span
        className="text-xs italic text-muted-foreground"
        title="Não foi possível consultar o cadastro do Departamento Pessoal."
        data-testid="cargo-rh-indisponivel"
      >
        RH indisponível
      </span>
    );
  }

  const alvo = (email ?? '').toLowerCase();
  const colaborador = alvo
    ? (colaboradores ?? []).find((c) => (c.email ?? '').toLowerCase() === alvo)
    : undefined;

  if (!colaborador) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }
  return (
    <div className="leading-tight">
      <p className="text-sm">{colaborador.cargo}</p>
      <p className="text-xs text-muted-foreground">{colaborador.departamento}</p>
    </div>
  );
}
