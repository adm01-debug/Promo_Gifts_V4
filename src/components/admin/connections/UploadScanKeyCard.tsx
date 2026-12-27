import { useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useSecretsManager } from '@/hooks/admin';
import { SecretField } from './SecretField';

/** Cadastro da chave do antivírus usado pelo envio de arquivos. */
export function UploadScanKeyCard() {
  const { secrets, list } = useSecretsManager();

  useEffect(() => {
    list();
  }, [list]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Antivírus de arquivos (VirusTotal)</CardTitle>
        <CardDescription>
          Sem esta chave o envio passa só pela conferência local, sem antivírus. Gere em
          virustotal.com, no menu da sua conta, em “API key”.
        </CardDescription>
      </CardHeader>
      <CardContent className="max-w-2xl">
        <SecretField
          label="Chave de API do VirusTotal"
          secretName="VIRUSTOTAL_API_KEY"
          status={secrets.find((s) => s.name === 'VIRUSTOTAL_API_KEY')}
          onSaved={list}
        />
      </CardContent>
    </Card>
  );
}
