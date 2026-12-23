# Mantenimiento automático de Claude + Gemini

Guía para la tarea programada (Claude) que revisa los avisos de la app y publica los arreglos.
El dueño de la app habla español y no es programador: todo lo que se le diga, en español sencillo.

## Cómo funciona la app

- `extension/`: extensión de Chrome que corre dentro de claude.ai y gemini.google.com.
  - `piezas.js`: **dónde se buscan las piezas de cada página** (caja de texto, botón de enviar,
    mensajes...). Cada pieza tiene una lista de formas de buscarla, de la más exacta a la más
    general. Casi todos los arreglos se hacen aquí.
  - `modelos.js`: `clasificar()` (qué tipo de mensaje es, solo para recomendar modelo) y el manejo del menú
    de modelos. El modelo solo cambia cuando el usuario pulsa una casilla o la recomendación.
  - `content.js`: la barra, el paso de una IA a otra, la memoria compartida y la **revisión propia**.
  - `background.js`: alarmas, comprobación de versiones y **envío de informes** a GitHub.
- `app/`: lanzador de Windows (PowerShell). Al abrir la app mira `version.json` de la rama `main`
  y, si es mayor que la instalada, descarga el repositorio e instala la extensión nueva.
- `version.json`, `extension/manifest.json` y la constante `CODIGO` de `extension/background.js` llevan
  **el mismo número de versión**. `CODIGO` es imprescindible: así la extensión nota que Chrome sigue
  ejecutando un `background.js` viejo y se recarga sola.
- `pruebas/`: réplicas de Claude y Gemini, un servidor local y la batería de pruebas.

## De dónde llegan los avisos

La extensión se revisa sola en cada página: comprueba que encuentra cada pieza y que las acciones
dan el resultado esperado (que lo escrito llega a la caja, que el mensaje se envía en Gemini, que
el adjunto aparece en Claude). Si algo falla o solo funciona con un plan B, crea un *issue* en el
repositorio **privado** `muhammad112000iprefernottosay-collab/claude-gemini-informes`.

Títulos: `[fallo]`, `[aviso]` (funciona con plan B), `[posible regresión]` (funcionaba con la
versión anterior hasta hace menos de 48 h y falla con la nueva), `[manual]` (lo envió el usuario).
Cada informe trae una tabla de piezas, un bloque JSON con los datos y la **estructura de la página**
(etiquetas, clases, roles, `data-testid`; sin el texto de los chats).

**Privacidad**: los informes no deben salir del repositorio privado. Nunca copies su contenido al
repositorio público (ni a commits, ni a issues, ni a archivos). Al repositorio público solo van
selectores y cambios de código.

## Pasos de cada revisión

1. Conecta los dos repositorios con `add_repo` (acceso `push` a los dos: en el de informes hay que
   comentar y cerrar). Clona `claude-gemini-app` con `--depth 50`.
2. Lee los avisos abiertos:
   `gh api 'repos/muhammad112000iprefernottosay-collab/claude-gemini-informes/issues?state=open&per_page=50'`
   (usa la API REST; GraphQL no está disponible). Si no hay ninguno, termina sin tocar nada y sin
   avisar al usuario.
3. Agrupa por sitio y pieza. Ignora los que sean de versiones anteriores a la publicada si la
   publicada ya no tiene ese fallo (ciérralos con un comentario corto).
4. **Posible regresión** (la versión más reciente rompió algo que funcionaba): vuelve atrás.
   Busca el commit de la versión anterior (`git log --format='%h %s' -- version.json`: cada
   publicación es un commit cuyo mensaje empieza por `Version X.Y.Z`) y saca de él la extensión
   (`git checkout <commit> -- extension`),
   pon un número de versión **nuevo y mayor** (el lanzador solo instala números mayores), pasa las
   pruebas y publica. Después intenta el arreglo bueno en la siguiente revisión.
5. **Fallo o aviso**: mira en la estructura del informe cómo es ahora la pieza y añade la forma
   nueva **al principio** de su lista en `piezas.js`, sin borrar las antiguas (quedan como plan B).
   Para los `[aviso]` la forma nueva suele ser la que el plan B ya encontró (columna «Forma usada»):
   conviértela en una forma exacta.
6. Actualiza las réplicas (`pruebas/replicas/*.html`) para que se parezcan a la página nueva en esa
   pieza, y si hace falta añade una variante en `pruebas/servidor.py`.
7. Pasa las pruebas: `python3 -I pruebas/probar.py` desde la raíz del repositorio. Tiene que acabar
   en `FAILS: 0`. **Si falla algo, no publiques**: arregla y repite, o deja el aviso abierto.
   Pasa también `python3 -I pruebas/actualizar.py` (tarda unos 3 minutos; lánzalo en segundo plano):
   instala versiones anteriores y comprueba que se actualizan enteras. También debe dar `FAILS: 0`.
   Y `python3 -I pruebas/modelos.py` (menú de modelos; unos 2 minutos), también con `FAILS: 0`.
   Mira también alguna captura de `/tmp/puente-capturas` para ver que la barra se ve bien.
8. Sube la versión (último número +1) en `extension/manifest.json`, en `CODIGO`
   (`extension/background.js`) y en `version.json`, **antes** de pasar las pruebas, con unas
   `notas` cortas en español sencillo. Commit con mensaje `Version X.Y.Z: <qué cambia>` y
   `git push origin HEAD:main` (las etiquetas no se pueden subir desde las sesiones de Claude; por
   eso cada versión se reconoce por el mensaje de su commit).
9. Comenta en cada aviso qué se ha cambiado y en qué versión, y ciérralo.
10. Mensaje final para el usuario (le llega como notificación): una o dos frases en español,
    sin tecnicismos. Por ejemplo: «Claude cambió el botón de enviar; ya está arreglado en la
    versión 2.1.1 y se instalará solo la próxima vez que abras la app».

## Cuándo no publicar y pedir ayuda

- Si con la estructura del informe no está claro qué ha cambiado, o el arreglo no pasa las pruebas:
  no publiques. Deja un comentario en el aviso con la etiqueta de texto `necesita-captura` y, en el
  mensaje final, pide al usuario **una captura concreta** (qué pantalla y qué menú abierto).
  Si ese aviso ya tenía `necesita-captura`, no vuelvas a pedirla: recuérdalo solo una vez por semana.
- Como mucho **una versión nueva por revisión**.
- Solo se tocan `extension/`, `pruebas/`, `version.json` y este archivo. **Nunca** `app/` (lanzador
  e instalador de Windows) ni `Instalar.cmd`: un fallo ahí deja al usuario sin poder abrir la app;
  esos cambios se hablan con él.
- Nunca añadas nada que envíe mensajes por su cuenta en Claude: sus condiciones no permiten el uso
  automatizado. En Claude la extensión solo escribe y adjunta; el envío lo hace el usuario.
  Sin excepciones: no se retiene el Enter ni se pulsa «enviar» en Claude.
- Nunca pongas llaves, contraseñas ni datos del usuario en el repositorio.

## Avisos de «cambiar modelo y esfuerzo»

En estos informes la estructura de la página se copia con el menú del modelo abierto. Compara los
textos y roles con lo que buscan `itemsModelo`, `itemsNivel` y `verNiveles` en `modelos.js`, y pon la
réplica (`MENU` en `pruebas/replicas/claude.html`) como el menú real. Si salen modelos nuevos de una
familia ya conocida no hay que tocar nada: se elige la versión más alta. Una frase mal clasificada se
arregla añadiéndola a `pruebas/frases.json` (inventada, nunca copiada de un chat del usuario).

## Desde la 2.6.0

- En Claude no se adjunta nada al abrir un chat. Los «puente-…» que se vean son restos de borradores
  antiguos: `limpiarYa()` los esconde y los quita. Si aun así se ven, llega un informe con «fichas».
  El nombre puede venir partido en varios trozos de texto: buscar siempre en el elemento, no en el nodo.
- Memoria: `empezarJuntar()` → pasos `c1` (Claude), `g` (Gemini), `c2` (Claude). En Claude solo se
  ESCRIBE el mensaje; lo envía el usuario. No leer la memoria por direcciones internas de Claude.
- Recomendación: `clasificar(texto, contexto(mensajes))`. Tipos y modelos en `META` (content.js). Una
  frase mal clasificada se añade a `pruebas/frases.json` («tipo@mensaje anterior» si depende del chat).
