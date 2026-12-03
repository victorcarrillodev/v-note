# Política de firma de código

Los instaladores de Windows de este proyecto se firmarán con un certificado gratuito para código abierto.

Free code signing provided by [SignPath.io](https://signpath.io), certificate by [SignPath Foundation](https://signpath.org).

## Qué se firma
- Solo los instaladores de Windows (`.exe` de NSIS y `.msi`) compilados desde este repositorio público.
- Solo versiones publicadas con una etiqueta `v*`, compiladas por el workflow `package` en ejecutores alojados por GitHub.
- No se firma código de terceros ni binarios compilados fuera del repositorio.

## Roles
- Autor, revisor y aprobador de las firmas: el propietario del repositorio.
- Quien firma usa autenticación de dos factores en GitHub y en SignPath.

## Privacidad
La aplicación guarda los datos de la persona solo en su equipo y en los destinos de respaldo que ella configure. Ver el [formato del respaldo](backup-format.md).
