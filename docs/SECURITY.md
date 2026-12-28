# Security Best Practices

## Authentication
- Use 2FA for admin accounts
- Rotate secrets every 90 days
- Implement rate limiting

## Data Protection
- Encrypt sensitive data at rest
- Use HTTPS only
- Implement GDPR compliance

## API Security
- Validate all inputs
- Use prepared statements
- Implement CORS properly
- Rate limit API calls

## Monitoring
- Enable Sentry error tracking
- Monitor failed login attempts
- Alert on suspicious activity

## Rotação de secrets (registro)

Procedimento e cadência: `docs/runbooks/SECRETS_ROTATION.md`. Anotar aqui cada rotação de secret do GitHub (só o
nome, a data e quem fez; nunca o valor). Trocas em `integration_credentials` já ficam na auditoria do banco.

| Data | Secret | Quem |
|---|---|---|
