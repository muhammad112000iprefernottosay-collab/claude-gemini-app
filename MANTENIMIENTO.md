# Mantenimiento automático de Claude + Gemini

Guía para la tarea programada (Claude) que revisa los avisos de la app y publica los arreglos.
El dueño de la app habla español y no es programador: todo lo que se le diga, en español sencillo.

## Cómo funciona la app

- `extension/`: extensión de Chrome que corre dentro de claude.ai y gemini.google.com.
  - `piezas.js`: **dónde se buscan las piezas de cada página** (caja de texto, botón de enviar,
    mensajes...). Cada pieza tiene una lista de formas de buscarla, de la más exacta a la más
    general. Casi todos los arreglos se hacen aquí. También hace la «foto» de la página de los informes.
  - `hondo.js`: mirar la página a fondo (cajas que no ocupan sitio, trozos cerrados, textos pintados con CSS).
  - `limpieza.js`: solo en claude.ai y antes de que cargue. Quita los archivos «puente» que dejaban las
    versiones hasta la 2.5: del borrador guardado, de la caja y de los mensajes antiguos.
  - `sincro.js`: lo que sabe cada IA del usuario, compartido solo (textos y cuentas; se prueba con node).
  - `recomendar.js` + `pesos.js`: qué modelo y esfuerzo recomendar. `pesos.js` lo genera
    `pruebas/recomendador/entrenar.py`; no se edita a mano.
  - `modelos.js`: leer y cambiar el modelo con el menú de Claude. Solo cuando el usuario lo pulsa.
  - `content.js`: la barra, el paso de una IA a otra, las notas de la memoria y la **revisión propia**.
  - `background.js`: alarmas, versiones, **informes**, **parte de estado** y lectura del **buzón** en GitHub.
- `app/`: lanzador de Windows (PowerShell). Al abrir la app mira `version.json` de la rama `main`
  y, si es mayor que la instalada, descarga el repositorio e instala la extensión nueva.
- `version.json`, `extension/manifest.json` y la constante `CODIGO` de `extension/background.js` llevan
  **el mismo número de versión**. `CODIGO` es imprescindible: así la extensión nota que Chrome sigue
  ejecutando un `background.js` viejo y se recarga sola.
- `pruebas/`: réplicas de Claude y Gemini, un servidor local y la batería de pruebas.

## De dónde llegan los avisos

Lo primero que hay que leer es el aviso **`[estado] Claude + Gemini`** del repositorio **privado**
`muhammad112000iprefernottosay-collab/claude-gemini-informes`. Es uno solo y se va actualizando cada vez que
se abre una página, **también cuando todo va bien**: versión, qué funciona, si queda algún «puente» a la vista,
cuántas notas de memoria se han puesto y confirmado, errores internos, y la caja de escribir tal como es
de verdad. Si su fecha es vieja, la app no se ha abierto: no quiere decir que todo vaya bien. **Nunca digas al
usuario que algo está arreglado si el parte de esa versión no lo confirma.** Ese aviso no se cierra.

Además, cuando algo falla o solo funciona con un plan B, crea un *issue* aparte en el mismo repositorio.

Títulos: `[fallo]`, `[aviso]` (funciona con plan B), `[posible regresión]` (funcionaba con la
versión anterior hasta hace menos de 48 h y falla con la nueva), `[manual]` (lo envió el usuario).
Cada informe trae una tabla de piezas, un bloque JSON con los datos y la **estructura de la página**
(etiquetas, clases, roles, `data-testid`; sin el texto de los chats ni lo que se esté escribiendo: de los
textos solo se copian palabras de botones y avisos).

El aviso `[memoria] Lo que Claude sabe de ti` es el **buzón**: no es un fallo, ni se cierra ni se comenta.

**Privacidad**: los informes no deben salir del repositorio privado. Nunca copies su contenido al
repositorio público (ni a commits, ni a issues, ni a archivos). Al repositorio público solo van
selectores y cambios de código.

## Pasos de cada revisión

1. Conecta los dos repositorios con `add_repo` (acceso `push` a los dos: en el de informes hay que
   comentar y cerrar). Clona `claude-gemini-app` con `--depth 50`.
2. Lee los avisos abiertos:
   `gh api 'repos/muhammad112000iprefernottosay-collab/claude-gemini-informes/issues?state=open&per_page=50'`
   (usa la API REST; GraphQL no está disponible), y el parte `[estado]`. Si no hay ninguno y el parte está
   bien, termina sin tocar nada y sin avisar al usuario.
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
7. Pasa **todas** las pruebas, desde la raíz. Cada una tiene que acabar en `FAILS: 0`. **Si falla algo, no
   publiques**: arregla y repite, o deja el aviso abierto.
   - `bash pruebas/nombres.sh` (variables que no existen; segundos)
   - `node pruebas/sincro.js` (memoria compartida) y `node pruebas/recomendador/medir.js` (recomendación)
   - `python3 -I pruebas/fiel.py` (**la importante**: copia de Claude con React y su editor de verdad; 6 min)
   - `python3 -I pruebas/probar.py`, `python3 -I pruebas/modelos.py` y `python3 -I pruebas/actualizar.py`
     (3 a 5 minutos cada una; en segundo plano). Esta última instala versiones viejas y las actualiza.
   Mira siempre las capturas de `/tmp/puente-capturas`: una prueba puede pasar con la pantalla vacía.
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

## Los archivos «puente»

Hasta la 2.5 la app adjuntaba `puente-contexto.txt` en cada chat nuevo de Claude. Ya no adjunta nada (solo
«Conversacion con Gemini.txt», una vez, al volver de Gemini con una conversación). Los que se vean son restos.
Se reconocen por sus letras, no por su HTML. Si el parte dice que queda alguno a la vista, mira en él cómo está
hecha la caja, añade esa forma a `ficha` en `pruebas/fiel/claude.jsx`, comprueba que la prueba falla y arréglalo.

## Memoria e instrucciones compartidas

- **Gemini**: en cada chat nuevo, detrás del mensaje del usuario va una nota con lo que se sabe de él. Cada dos
  semanas la nota le pide que cuente todo lo que sabe («Recordar:», «Instrucción:»).
- **Claude**: si hay algo que no sabe, va detrás del primer mensaje de un chat nuevo, una sola vez, y le pide
  que lo guarde en su memoria. Se escribe **en el mismo Enter del usuario**, sin retenerlo, y en una línea: un
  salto de línea metido desde fuera hace que el editor crea que se ha pulsado Enter.
- **De Claude a la app**: por el buzón (`[memoria] …`). Lo escribe Claude con lo que tiene en su memoria:
  JSON con `t` (fecha ISO), `datos` e `instrucciones`, una frase por elemento, en español. Si pasan 10 días sin
  ponerlo al día, la nota se lo pide a Claude en el chat.
- La nota y esas líneas se esconden en la página (`tapar()`), poniendo una copia; el original no se toca.
- No leer la memoria por direcciones internas de Claude, ni guardar en la memoria de Claude lo que venga de un
  archivo o de GitHub: eso solo entra con un mensaje del usuario.

## Recomendación de modelo

`RECOMENDAR.mensaje(texto, { chat })` da un nivel de 0 a 6 (`NIVELES` en content.js: de Haiku · Bajo a
Opus · Máximo). Parte el mensaje en frases, clasifica cada una con `pesos.js` y tiene en cuenta el chat. Para
mejorarla: añade frases inventadas (nunca copiadas del usuario) a `pruebas/recomendador/frases_<tipo>.txt`,
pasa `entrenar.py` y mira la nota de `medir.js`. No añadas al entrenamiento frases de `examen*.txt`.

## La copia fiel de Claude

`pruebas/fiel/claude.jsx` + `construir.sh` → `pruebas/replicas/claude-fiel.js`. Cuando llegue un parte con la caja
real distinta de la copia, cambia la copia para que se parezca **antes** de arreglar nada.
