# Prueba de actualización: instala una versión anterior como «Cargar descomprimida», cierra Chrome,
# cambia los archivos (lo que hace el lanzador) y comprueba que al abrir se ejecuta TODO lo nuevo.
# Uso:  python3 -I pruebas/actualizar.py     (necesita el historial de git: clona con --depth 50)
import os, subprocess, json, time, shutil, select
class C:
    def __init__(s, ud, extra=()):
        r1,w1=os.pipe(); r2,w2=os.pipe()
        def pre():
            a=os.dup(r1); b=os.dup(w2); os.dup2(a,3); os.dup2(b,4)
        s.p=subprocess.Popen(['/usr/bin/google-chrome','--headless=new','--no-sandbox','--no-first-run','--remote-debugging-pipe','--enable-unsafe-extension-debugging',f'--user-data-dir={ud}',*extra,'about:blank'],preexec_fn=pre,close_fds=False,stderr=subprocess.DEVNULL,stdout=subprocess.DEVNULL)
        os.close(r1);os.close(w2); s.w=w1;s.r=r2;s.n=0;s.b=b'';s.evs=[]
    def read(s,t):
        end=time.time()+t
        while b'\0' not in s.b:
            if not select.select([s.r],[],[],max(0,end-time.time()))[0]: return None
            d=os.read(s.r,1<<20)
            if not d: raise EOFError
            s.b+=d
        m,s.b=s.b.split(b'\0',1); return json.loads(m)
    def cmd(s,m,p=None,sid=None,t=15):
        s.n+=1; d={'id':s.n,'method':m,'params':p or {}}
        if sid:d['sessionId']=sid
        os.write(s.w,json.dumps(d).encode()+b'\0')
        while True:
            r=s.read(t)
            if r is None: return {'timeout':m}
            if r.get('id')==s.n: return r.get('result',r)
            s.evs.append(r)
    def targets(s): return s.cmd('Target.getTargets',{'filter':[{}]})['targetInfos']
    def ev(s,tid,js):
        sid=s.cmd('Target.attachToTarget',{'targetId':tid,'flatten':True}).get('sessionId')
        r=s.cmd('Runtime.evaluate',{'expression':js,'awaitPromise':True,'returnByValue':True},sid)
        s.cmd('Target.detachFromTarget',{'sessionId':sid}); return r.get('result',r).get('value',r)
    def close(s):
        try: s.cmd('Browser.close',t=5)
        except Exception: pass
        s.p.wait(15); os.close(s.w); os.close(s.r)

import sys, tempfile, re, glob
RAIZ = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
sys.path.insert(0, os.path.join(RAIZ, 'pruebas'))
import probar
RED = ['--no-proxy-server', '--ignore-certificate-errors', '--host-resolver-rules=MAP claude.ai:443 127.0.0.1:8443, MAP gemini.google.com:443 127.0.0.1:8443, MAP raw.githubusercontent.com:443 127.0.0.1:8443, MAP api.github.com:443 127.0.0.1:8443, MAP * ~NOTFOUND , EXCLUDE 127.0.0.1']
NUEVA = json.load(open(RAIZ + '/extension/manifest.json', encoding='utf-8'))['version']
fails = []
def check(c, m):
    print(('OK   ' if c else 'FAIL ') + m, flush=True)
    if not c: fails.append(m)

def fijar(ud, uid, ruta):
    # Deja la extensión apuntada en el perfil igual que el botón «Cargar descomprimida»
    f = ud + '/Default/Preferences'; d = json.load(open(f))
    m = json.load(open(ruta + '/manifest.json', encoding='utf-8'))
    g = {'api': m['permissions'], 'explicit_host': m['host_permissions'], 'manifest_permissions': [], 'scriptable_host': sorted({x for c in m['content_scripts'] for x in c['matches']})}
    d.setdefault('extensions', {}).setdefault('settings', {})[uid] = {'active_permissions': g, 'granted_permissions': g, 'creation_flags': 38,
        'first_install_time': '13400000000000000', 'last_update_time': '13400000000000000', 'from_webstore': False, 'location': 4, 'path': ruta, 'preferences': {}}
    json.dump(d, open(f, 'w'))

def fondo(c, uid, js):
    for _ in range(160 if os.environ.get('REAL') else 20):      # con los tiempos de verdad se duerme, y despierta una vez por minuto
        t = [t for t in c.targets() if t['type'] == 'service_worker' and uid in t['url']]
        if t: return c.ev(t[0]['targetId'], js)
        time.sleep(.5)
CODIGO = "typeof CODIGO === 'undefined' ? 'vieja' : CODIGO"

def abrir(ud): return C(ud, RED)
def pagina(c, url='https://claude.ai/chat/abc'):
    return c.cmd('Target.createTarget', {'url': url})['targetId']

def caso(nombre, vieja, nueva, ver, borrador=False, puentes=False, restos=False):
    print('--', nombre)
    w = tempfile.mkdtemp(); ud, x = w + '/ud', w + '/ext'
    try:
        shutil.copytree(vieja, x)
        c = abrir(ud); t = pagina(c, 'chrome://extensions'); time.sleep(1.5)
        c.ev(t, "chrome.developerPrivate.updateProfileConfiguration({inDeveloperMode:true})")
        uid = c.cmd('Extensions.loadUnpacked', {'path': x})['id']; time.sleep(1.5); c.close(); fijar(ud, uid, x)
        c = abrir(ud); pagina(c); time.sleep(4)
        fondo(c, uid, "chrome.storage.local.set({gh:{repo:'a/b',token:'llave-de-prueba',status:'ok'}})")
        if puentes:   # el borrador que dejaban las versiones viejas, junto a un archivo del usuario
            c.ev(pagina(c), "localStorage.setItem('LSS-new:attachment', JSON.stringify({value:[1,2,3].map(i=>({id:'v'+i,file_name:'puente-contexto.txt'})).concat({id:'mio',file_name:'mis-apuntes.txt'})}))"); time.sleep(1)
        if restos:    # lo que dejó guardado la recomendación de modelo, que se quitó en la 2.8
            fondo(c, uid, "chrome.storage.local.set({cfg:{recomendar:false,ctx:false,barMin:false}, menuModelos:{modelos:['Sonnet 5.6','Fable','Opus 5.6','Fable 5.2'],niveles:{},t:Date.now()}, saludOk:{claude:{recomendacion:{ver:'2.7.0',t:1},send:{ver:'2.7.0',t:1}}}})")
        antes = fondo(c, uid, CODIGO); time.sleep(1); c.close()
        shutil.rmtree(x); shutil.copytree(nueva, x)          # la app se actualiza con Chrome cerrado
        c = abrir(ud); t = pagina(c); time.sleep(2)
        c.ev(t, "window.__carga = 1")
        if borrador: c.ev(t, "document.querySelector('[contenteditable=true]').innerText = 'texto a medias'")
        time.sleep(9)
        d = fondo(c, uid, CODIGO)
        check(d == ver and antes != ver, f'{nombre}: el fondo pasa de {antes} a {d}')
        check((fondo(c, uid, "chrome.storage.local.get('gh').then(d => d.gh.token)")) == 'llave-de-prueba', f'{nombre}: la llave sigue guardada')
        if restos:
            v = fondo(c, uid, "chrome.storage.local.get(['cfg','saludOk','menuModelos'])")
            check('recomendar' not in v['cfg'] and v['cfg']['ctx'] is False and 'recomendacion' not in v['saludOk']['claude'] and 'send' in v['saludOk']['claude'], f'{nombre}: se limpian los restos de la recomendación y se respetan tus ajustes {v["cfg"]}')
            check(c.ev(t, "typeof document.querySelector('#puente-ia')") == 'object', f'{nombre}: con la lista de modelos vieja la barra sale igual')
        if puentes:
            v = json.loads(c.ev(t, "localStorage.getItem('LSS-new:attachment')")); check([x['file_name'] for x in v['value']] == ['mis-apuntes.txt'], f'{nombre}: el borrador ya no tiene «puente» y tu archivo sigue')
        if borrador:
            check('texto a medias' in str(c.ev(t, "document.querySelector('[contenteditable=true]').innerText")), f'{nombre}: no se pierde lo escrito')
            c.ev(t, "document.querySelector('[contenteditable=true]').innerText = ''"); time.sleep(9)
        # la página se refresca sola y la barra vuelve a estar conectada
        check(c.ev(t, 'window.__carga') != 1, f'{nombre}: la página se ha refrescado')
        check(c.ev(t, "!!document.querySelector('#puente-ia')") is True, f'{nombre}: la barra está en la página')
        n = fondo(c, uid, "chrome.storage.local.get('recargas').then(d => (d.recargas ? d.recargas.t.length : 0))")
        check(n and n <= 2, f'{nombre}: sin bucle de recargas ({n})')
        time.sleep(3); check(fondo(c, uid, "chrome.storage.local.get('recargas').then(d => d.recargas.t.length)") == n, f'{nombre}: estable')
        c.close(); c = abrir(ud); pagina(c); time.sleep(5)
        check(fondo(c, uid, CODIGO) == ver, f'{nombre}: al reabrir sigue la nueva'); c.close()
    finally: shutil.rmtree(w, ignore_errors=True)

def instala(ruta):
    w = tempfile.mkdtemp(); ud, x = w + '/ud', w + '/ext'; shutil.copytree(ruta, x)
    c = abrir(ud); t = pagina(c, 'chrome://extensions'); time.sleep(1.5); c.ev(t, "chrome.developerPrivate.updateProfileConfiguration({inDeveloperMode:true})")
    uid = c.cmd('Extensions.loadUnpacked', {'path': x})['id']; time.sleep(1.5); c.close(); fijar(ud, uid, x)
    c = abrir(ud); pagina(c); time.sleep(4); fondo(c, uid, "chrome.storage.local.set({gh:{repo:'a/b',token:'llave-de-prueba',status:'ok'},mem:[{id:'a',text:'Vive en Madrid',t:1,by:'gemini'}]})"); time.sleep(1)
    return w, ud, x, uid, c
BARRA = "!!document.querySelector('#puente-ia')"

def sin_carpeta():
    # Falta la carpeta desde la que Chrome carga la extensión (lo más probable del fallo del 23-12-2026): Chrome la quita sin decir nada.
    # app/reponer.ps1 la vuelve a poner al abrir la app; aquí se comprueba que con eso vuelve, y con todos sus datos.
    print('-- falta la carpeta'); w, ud, x, uid, c = instala(RAIZ + '/extension'); c.close(); shutil.rmtree(x)
    for i in range(3): c = abrir(ud); t = pagina(c); time.sleep(3); b = c.ev(t, BARRA); c.close()
    check(b is False, 'sin la carpeta no sale la barra')
    shutil.copytree(RAIZ + '/extension', x); c = abrir(ud); t = pagina(c); time.sleep(6)
    check(c.ev(t, BARRA) is True and fondo(c, uid, CODIGO) == NUEVA, 'al reponerla vuelve sola')
    check(fondo(c, uid, "chrome.storage.local.get(['gh','mem']).then(d => d.gh.token + d.mem.length)") == 'llave-de-prueba1', 'con la llave y la memoria de siempre'); c.close(); shutil.rmtree(w, ignore_errors=True)

def abierto(vieja):
    # Los archivos cambian con Chrome abierto: sigue funcionando la de antes, y al volver a abrir entra la nueva
    print('-- cambian los archivos con la app abierta'); w, ud, x, uid, c = instala(vieja); shutil.rmtree(x); shutil.copytree(RAIZ + '/extension', x)
    t = pagina(c); time.sleep(5); check(c.ev(t, BARRA) is True, 'la app abierta sigue con su barra'); c.close()
    c = abrir(ud); t = pagina(c); time.sleep(13); check(c.ev(t, BARRA) is True and fondo(c, uid, CODIGO) == NUEVA, 'al volver a abrir, la nueva'); c.close(); shutil.rmtree(w, ignore_errors=True)

def al_vuelo():
    # Sale una versión con la app abierta (app/vigilar.ps1 cambia los archivos): se recarga sola, sin cerrar nada, cuando no molesta.
    # Aquí van más cortos los tiempos de espera (4 minutos sin tocar nada y mirar una vez por minuto). Con REAL=1, los de verdad
    print('-- versión nueva con la app abierta'); real = os.environ.get('REAL'); esp = 300 if real else 25
    def copia(ver):
        d = tempfile.mkdtemp() + '/ext'; shutil.copytree(RAIZ + '/extension', d)
        for f, l in {'manifest.json': [(NUEVA, ver)], 'background.js': [(NUEVA, ver)] + ([] if real else [("'disco', { delayInMinutes: 1, periodInMinutes: 1 }", "'disco', { delayInMinutes: .05, periodInMinutes: .05 }")]), 'content.js': [] if real else [('? 4 : 1) * 60000', '? 4 : 1) * 1000')]}.items():
            s = open(f'{d}/{f}', encoding='utf-8').read()
            for a, b in l: assert a in s, a; s = s.replace(a, b)
            open(f'{d}/{f}', 'w', encoding='utf-8').write(s)
        return d
    def hasta(f, s):
        t = time.time()
        while time.time() - t < s:
            if f(): return round(time.time() - t)
            time.sleep(1)
    A, B, D = copia(NUEVA), copia('9.0.0'), copia('9.1.0'); w, ud, x, uid, c = instala(A)
    fondo(c, uid, "chrome.storage.local.set({planes:{claude:{p:'pro',de:'pagina',t:Date.now()},gemini:{p:'pro',de:'pagina',t:Date.now()}}})")
    t = [y for y in c.targets() if y['type'] == 'page' and 'claude.ai/chat' in y['url']][0]['targetId']; caja = "document.querySelector('[contenteditable=true]').innerText"
    def pon(d): shutil.rmtree(x); shutil.copytree(d, x)
    try:
        c.ev(t, "window.__carga = 1"); c.ev(t, caja + " = 'texto a medias'"); pon(B); time.sleep(esp)
        check(fondo(c, uid, CODIGO) == NUEVA and c.ev(t, caja) == 'texto a medias' and c.ev(t, 'window.__carga') == 1, 'con algo escrito, espera y no toca nada')
        c.ev(t, caja + " = ''"); s = hasta(lambda: c.ev(t, 'window.__carga') != 1 and c.ev(t, BARRA) is True, esp)
        check(s is not None and fondo(c, uid, CODIGO) == '9.0.0', f'al vaciarla se pone al día sola y refresca la página ({s} s)')
        check('claude.ai/chat/abc' in str(c.ev(t, 'location.href')), 'sigues en el mismo chat')
        g = fondo(c, uid, "chrome.storage.local.get(['gh','mem','caliente','recargas'])"); check(g['gh']['token'] == 'llave-de-prueba' and len(g['mem']) == 1 and g['caliente']['de'] == NUEVA and g['caliente']['a'] == '9.0.0', 'con la llave y la memoria de siempre')
        c.ev(t, "window.__carga = 2"); time.sleep(12); check(c.ev(t, 'window.__carga') == 2 and fondo(c, uid, "chrome.storage.local.get('recargas').then(d => d.recargas.t.length)") <= 2, 'una sola vez: no se queda recargando')
        # a medio copiar: el manifest ya es el nuevo pero falta lo demás
        shutil.copy(D + '/manifest.json', x); time.sleep(12 if not real else 90); check(fondo(c, uid, CODIGO) == '9.0.0' and c.ev(t, 'window.__carga') == 2, 'con los archivos a medio copiar, no se recarga')
        pon(D); s = hasta(lambda: c.ev(t, 'window.__carga') != 2 and c.ev(t, BARRA) is True, esp); check(s is not None and fondo(c, uid, CODIGO) == '9.1.0', f'cuando están todos, sí ({s} s)')
        c.close(); c = abrir(ud); t = pagina(c); time.sleep(5); check(fondo(c, uid, CODIGO) == '9.1.0' and c.ev(t, BARRA) is True, 'al volver a abrir sigue la nueva')
    finally: c.close(); shutil.rmtree(w, ignore_errors=True)

def de_git(commit):
    d = tempfile.mkdtemp()
    a = subprocess.run(['git', '-C', RAIZ, 'archive', commit, 'extension'], check=True, capture_output=True).stdout
    subprocess.run(['tar', 'x', '-C', d], input=a, check=True); return d + '/extension'

if __name__ == '__main__':
    srv = probar.arrancar_servidor()
    try:
        if sys.argv[1:] == ['al_vuelo']: al_vuelo(); print('\nFAILS:', len(fails)); sys.exit(1 if fails else 0)
        sin_carpeta(); abierto(de_git('993219b')); al_vuelo()
        caso('desde 2.8.1', de_git('993219b'), RAIZ + '/extension', NUEVA)
        caso('desde 2.7.0', de_git('ca0f8fa'), RAIZ + '/extension', NUEVA, restos=True)
        caso('desde 2.6.0', de_git('70c2cd0'), RAIZ + '/extension', NUEVA, puentes=True)
        caso('desde 2.1.2', de_git('b9dfee3'), RAIZ + '/extension', NUEVA)
        caso('desde 2.1.0', de_git('e435171'), RAIZ + '/extension', NUEVA)
        fut = tempfile.mkdtemp() + '/ext'; shutil.copytree(RAIZ + '/extension', fut)
        for f in ('manifest.json', 'background.js'):
            s = open(f'{fut}/{f}', encoding='utf-8').read(); open(f'{fut}/{f}', 'w', encoding='utf-8').write(s.replace(NUEVA, '9.0.0'))
        caso('a una futura', RAIZ + '/extension', fut, '9.0.0')
        caso('con texto a medias', RAIZ + '/extension', fut, '9.0.0', borrador=True)
    finally: srv.terminate()
    print('\nFAILS:', len(fails)); sys.exit(1 if fails else 0)
