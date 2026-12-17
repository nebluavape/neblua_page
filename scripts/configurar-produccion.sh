#!/usr/bin/env bash
# Configura las variables de entorno del sitio de producción de NEBLUA VAPE en Netlify (contexto production).
# Uso:  bash scripts/configurar-produccion.sh                 → producción (aesthetic-muffin-79a834, ADR-038)
#       bash scripts/configurar-produccion.sh --site <ID>     → otro sitio (p. ej. neblua-staging para probar)
#
# Seguridad (CLAUDE.md, ADR-038):
# - Este archivo no contiene secretos. Los valores se escriben a mano, sin eco (read -rs), y nunca se imprimen.
# - NEBLUA_SESSION_SECRET se genera aquí con crypto (32 bytes hex) y no se muestra. Cambiarlo cierra las sesiones
#   abiertas del panel.
# - La CLI de Netlify solo acepta el valor como argumento: durante cada `env:set` el valor existe en la línea de
#   comandos de ese proceso. Corre el script en tu equipo, no en uno compartido.
# - Al terminar (o al cortar con Ctrl+C) se borran de la memoria del script; al final solo se listan NOMBRES.
# Flags verificados con netlify-cli 27.14.2 (`env:set --help`, `env:unset --help`) y https://cli.netlify.com/commands/env/
set -euo pipefail
set +x # nunca trazar: los valores irían a la salida

PRODUCCION='fbc637d6-6eae-4123-9a6c-32e3ee377f9e' # aesthetic-muffin-79a834 (cambia tras la mudanza, docs/MUDANZA.md)
STAGING='f7cb49dd-cfe5-4b69-9a64-498cd92d6992'    # neblua-staging: el único que admite llaves de prueba
SITIO="$PRODUCCION"
if [[ "${1:-}" == '--site' && -n "${2:-}" ]]; then SITIO="$2"; elif [[ $# -gt 0 ]]; then
  echo 'Uso: bash scripts/configurar-produccion.sh [--site <ID>]' >&2
  exit 2
fi
CONTEXTO='production'
cd "$(dirname "$0")/.."
NETLIFY=(npx --no-install netlify)

# Variables con secretos: se vacían y se borran al salir, pase lo que pase.
PRINCIPAL='' RESPALDO='' ENCARGADO='' SESION='' TS_LLAVE='' TS_SECRETO='' WHATSAPP='' CONFIRMA=''
limpiar() { PRINCIPAL='' RESPALDO='' ENCARGADO='' SESION='' TS_LLAVE='' TS_SECRETO='' WHATSAPP='' CONFIRMA=''; unset PRINCIPAL RESPALDO ENCARGADO SESION TS_LLAVE TS_SECRETO WHATSAPP CONFIRMA; }
trap limpiar EXIT
trap 'echo; echo "Cancelado. No se guardó nada más."; exit 130' INT TERM

fallar() { echo "Error: $*" >&2; exit 1; }

# 1. Sesión de Netlify y sitio existente (sin imprimir datos de la cuenta).
"${NETLIFY[@]}" api getCurrentUser >/dev/null 2>&1 || fallar 'no hay sesión de Netlify. Corre: npx netlify login'
NOMBRE="$("${NETLIFY[@]}" api getSite --data "{\"site_id\":\"$SITIO\"}" 2>/dev/null |
  node -e 'let t="";process.stdin.on("data",d=>t+=d).on("end",()=>{try{process.stdout.write(JSON.parse(t).name||"")}catch{}})')" || true
[[ -n "$NOMBRE" ]] || fallar "el sitio $SITIO no existe o tu cuenta no tiene acceso."
echo "Sitio: $NOMBRE ($SITIO) · contexto: $CONTEXTO"
if [[ "$SITIO" == "$STAGING" ]]; then echo 'Aviso: es STAGING (prueba).'; elif [[ "$SITIO" != "$PRODUCCION" ]]; then echo 'Aviso: no es aesthetic-muffin (¿el sitio nuevo de la mudanza?).'; fi
read -r -p "Escribe el nombre del sitio para confirmar: " CONFIRMA
[[ "$CONFIRMA" == "$NOMBRE" ]] || fallar 'el nombre no coincide; no se tocó nada.'

# 2. Contraseñas (dos veces cada una, sin eco), ≥ 14 caracteres y distintas entre sí.
leer_clave() { # $1 = rol; deja el valor en CLAVE_LEIDA
  local a b
  while true; do
    read -rs -p "Contraseña de $1 (mínimo 14): " a; echo
    if (( ${#a} < 14 )); then echo '  Tiene menos de 14 caracteres. Otra vez.'; continue; fi
    read -rs -p "Repite la contraseña de $1: " b; echo
    if [[ "$a" != "$b" ]]; then echo '  No coinciden. Otra vez.'; continue; fi
    CLAVE_LEIDA="$a"; a=''; b=''; return 0
  done
}
CLAVE_LEIDA=''
leer_clave principal; PRINCIPAL="$CLAVE_LEIDA"
while true; do
  leer_clave respaldo; RESPALDO="$CLAVE_LEIDA"
  [[ "$RESPALDO" != "$PRINCIPAL" ]] && break
  echo '  Debe ser distinta de la de principal.'
done
while true; do
  leer_clave encargado; ENCARGADO="$CLAVE_LEIDA"
  [[ "$ENCARGADO" != "$PRINCIPAL" && "$ENCARGADO" != "$RESPALDO" ]] && break
  echo '  Debe ser distinta de las de principal y respaldo.'
done
CLAVE_LEIDA=''; unset CLAVE_LEIDA

# Turnstile: fuera de staging se rechazan las llaves de prueba de Cloudflare (empiezan por 1x, 2x o 3x).
es_de_prueba() { [[ "$1" =~ ^[123]x0000 ]]; }
while true; do
  read -rs -p 'Turnstile: site key: ' TS_LLAVE; echo
  [[ -n "$TS_LLAVE" ]] || { echo '  Vacía. Otra vez.'; continue; }
  if [[ "$SITIO" != "$STAGING" ]] && es_de_prueba "$TS_LLAVE"; then echo '  Es una llave de PRUEBA; aquí va la real.'; continue; fi
  break
done
while true; do
  read -rs -p 'Turnstile: secret key: ' TS_SECRETO; echo
  [[ -n "$TS_SECRETO" ]] || { echo '  Vacía. Otra vez.'; continue; }
  if [[ "$SITIO" != "$STAGING" ]] && es_de_prueba "$TS_SECRETO"; then echo '  Es un secreto de PRUEBA; aquí va el real.'; continue; fi
  break
done

# WhatsApp por defecto (opcional; Ajustes del panel manda sobre él).
while true; do
  read -r -p 'WhatsApp por defecto, solo dígitos (Enter para omitir): ' WHATSAPP
  [[ -z "$WHATSAPP" || "$WHATSAPP" =~ ^(57)?3[0-9]{9}$ ]] && break
  echo '  Formato: 3000000000 o 573000000000.'
done

# 3. Secreto de sesión, generado aquí y nunca mostrado.
SESION="$(node -e 'process.stdout.write(require("crypto").randomBytes(32).toString("hex"))')"
(( ${#SESION} == 64 )) || fallar 'no se pudo generar NEBLUA_SESSION_SECRET.'

# 4. Guardar. La salida de la CLI se descarta: podría repetir el valor.
poner() { # $1 nombre, $2 valor, $3 'secreta' o ''
  local extra=()
  [[ "${3:-}" == 'secreta' ]] && extra=(--secret)
  if "${NETLIFY[@]}" env:set "$1" "$2" --context "$CONTEXTO" --site "$SITIO" --force "${extra[@]}" >/dev/null 2>&1; then
    echo "  ✓ $1"
  else
    fallar "no se pudo guardar $1 (revisa permisos del sitio y vuelve a correr el script)."
  fi
}
echo 'Guardando en Netlify…'
poner NEBLUA_ADMIN_PASSWORD "$PRINCIPAL" secreta
poner NEBLUA_BACKUP_PASSWORD "$RESPALDO" secreta
poner NEBLUA_STAFF_PASSWORD "$ENCARGADO" secreta
poner NEBLUA_SESSION_SECRET "$SESION" secreta
poner NEBLUA_TURNSTILE_SECRET "$TS_SECRETO" secreta
poner NEBLUA_TURNSTILE_SITE_KEY "$TS_LLAVE" ''
if [[ -n "$WHATSAPP" ]]; then poner NEBLUA_WHATSAPP_DEFAULT "$WHATSAPP" ''; fi
limpiar

# Nombres de las variables del contexto (sin valores).
nombres() {
  "${NETLIFY[@]}" env:list --context "$CONTEXTO" --site "$SITIO" --json 2>/dev/null |
    node -e 'let t="";process.stdin.on("data",d=>t+=d).on("end",()=>{try{console.log(Object.keys(JSON.parse(t)).sort().join("\n"))}catch{process.exit(1)}})'
}

# 5. NEBLUA_NOINDEX y NEBLUA_PEDIDOS_POR_HORA no deben existir en producción: se borran solo si confirmas.
PRESENTES="$(nombres)" || fallar 'no se pudo leer la lista de variables.'
for v in NEBLUA_NOINDEX NEBLUA_PEDIDOS_POR_HORA; do
  if grep -qx "$v" <<<"$PRESENTES"; then
    read -r -p "$v existe en $CONTEXTO y no debería (ADR-030/038). ¿Borrarla de ese contexto? (si/no): " CONFIRMA
    if [[ "$CONFIRMA" == 'si' ]]; then
      "${NETLIFY[@]}" env:unset "$v" --context "$CONTEXTO" --site "$SITIO" --force >/dev/null 2>&1 &&
        echo "  ✓ $v borrada de $CONTEXTO" || echo "  ✗ No se pudo borrar $v; hazlo en la interfaz de Netlify."
    else
      echo "  $v se deja como está."
    fi
  fi
done

# 6. Solo nombres.
echo
echo "Variables en $NOMBRE ($CONTEXTO):"
nombres | sed 's/^/  /' || echo '  (no se pudo leer la lista)'
echo
echo 'Listo. Las variables se aplican en el próximo deploy.'
