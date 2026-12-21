// Página interna, invisible. La abre content.js cuando la parte de fondo (background.js) se ha
// quedado en una versión vieja: esta página siempre se lee del disco y puede recargar la extensión.
(async () => {
  const ver = chrome.runtime.getManifest().version;
  let r = null;
  try { r = await chrome.runtime.sendMessage({ type: 'codigo' }); } catch (e) {}
  if (r && r.codigo === ver) return;
  if (await PUENTE.puedeRecargar()) chrome.runtime.reload();
})();
