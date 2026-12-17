# Lecciones del proyecto

Venían de `.agents/rules/lecciones.md` (retirado con el orquestador de agy). Se conservan como historia del incidente de la Fase 2.

<!-- Las escribe el director cuando un rechazo revela un error que se puede repetir.
     Formato: - [borrador|probada] regla concreta en una línea (origen: TASK-NNN)
     Borrador = recién aprendida. Probada = ya evitó un fallo. Bórrala si deja de aportar. -->

- [borrador] Revisor de agy sin respuesta: `orq.py revisar` puede guardar el `json_schema` como veredicto (falso "veredicto" con `{"type": ...}`); si `veredicto.json` no trae APRUEBA/RECHAZA como texto, la revisión no vale y se repite o se reemplaza (origen: TASK-001, 2026-10-30). Causa raíz: agy headless sin permiso de comandos (`denied_actions` con `RunCommand`); los permisos del CLI viven en `~/snap/antigravity-cli/common/.gemini/antigravity-cli/settings.json`, no en `~/.gemini/config/config.json` (ese es el IDE).
- [borrador] En el sandbox del snap de agy no existe `npx` ni `node`: el obrero no puede correr tests ni lint; trabaja a ciegas y `orq.py` vuelve a correr las compuertas fuera (origen: humo 2026-10-30).
