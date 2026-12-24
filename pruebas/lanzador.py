# Pruebas del programa que abre la app en Windows (app/lanzador.ps1, app/reponer.ps1 y app/vigilar.ps1), ejecutándolos de verdad con el
# PowerShell pequeño de ps.py sobre un disco de mentira. Uso:  python3 -I pruebas/lanzador.py     Termina con «FAILS: 0».
import io, json, os, shutil, subprocess, sys, tempfile, zipfile
AQUI = os.path.dirname(os.path.abspath(__file__)); RAIZ = os.path.dirname(AQUI); sys.path.insert(0, AQUI)
import ps
NUEVA = json.load(open(f'{RAIZ}/version.json', encoding='utf-8'))['version']
BASE, BAJ = r'C:\Users\yo\AppData\Local\ClaudeGemini', r'C:\Users\yo\Downloads\claude-gemini-app\extension'
fails = []
def check(c, m):
    print(('OK   ' if c else 'FAIL ') + m, flush=True)
    if not c: fails.append(m)

def de_git(commit):
    d = tempfile.mkdtemp(); a = subprocess.run(['git', '-C', RAIZ, 'archive', commit, 'extension', 'app', 'version.json'], check=True, capture_output=True).stdout
    subprocess.run(['tar', 'x', '-C', d], input=a, check=True); return d
def zipa(dr):
    b = io.BytesIO(); z = zipfile.ZipFile(b, 'w')
    for d in ('extension', 'app'):
        for r, _, fs in os.walk(f'{dr}/{d}'):
            for f in fs: z.write(f'{r}/{f}', 'claude-gemini-app-main/' + os.path.relpath(f'{r}/{f}', dr))
    z.write(f'{dr}/version.json', 'claude-gemini-app-main/version.json'); z.close(); return b.getvalue()

class PC:
    """Un Windows con la app instalada y Chrome cargando la extensión desde Descargas."""
    def __init__(s, inst=RAIZ, publicada=RAIZ, cargada=BAJ, internet=True, mutex=None, prefs=()):
        s.d = tempfile.mkdtemp(); s.abierta, s.aperturas, s.publicada = [], [], publicada
        s.m = ps.Mundo(s.d, s.red, s.chrome, lambda: s.abierta, mutex); s.internet = internet; s.m.dormir = lambda seg: s.cierra()      # al ponerse a vigilar, se cierra la app
        for d in ('extension', 'app'): shutil.copytree(f'{inst}/{d}', s.r(BASE + '\\' + d))
        shutil.copy(f'{inst}/version.json', s.r(BASE + r'\version.json')); os.makedirs(s.r(r'C:\Users\yo\AppData\Local\Temp')); os.makedirs(s.r(BASE + r'\perfil\Default'))
        os.makedirs(s.r(r'C:\Program Files\Google\Chrome\Application')); open(s.r(r'C:\Program Files\Google\Chrome\Application\chrome.exe'), 'w').close()
        aj = {'mhjfbmdgcfjbbpaeojofohoefgiehjai': {'location': 5, 'path': r'C:\Program Files\Google\Chrome\Application\159.0.0.0\resources\pdf'}, 'ghbmnnjooekpmoecnnnilnnbdlolhkhi': {'location': 1, 'path': r'ghbmnnjooekpmoecnnnilnnbdlolhkhi\1.2_0'}}
        for i, p in enumerate(([cargada] if cargada else []) + list(prefs)): aj[f'propia{i}'] = {'location': 4, 'path': p}
        if cargada:
            shutil.copytree(f'{inst}/extension', s.r(cargada)); open(s.r(BASE + r'\extension-cargada.txt'), 'w', encoding='utf-8-sig').write(cargada + '\r\n')
        s.cargadas = [x['path'] for x in aj.values() if x['location'] == 4]
        json.dump({'extensions': {'settings': aj, 'ui': {'developer_mode': True}}}, open(s.r(BASE + r'\perfil\Default\Preferences'), 'w')); open(s.r(BASE + r'\perfil\Default\Secure Preferences'), 'w').write('{}')
    def r(s, p): return s.m.r(p)
    def red(s, url):
        if not s.internet: raise ps.PSError('The remote name could not be resolved')
        if '/main/version.json' in url: return open(f'{s.publicada}/version.json', 'rb').read()
        if 'codeload.github.com' in url: return zipa(s.publicada)
        raise ps.PSError('404 ' + url)
    def chrome(s, args): s.aperturas.append((args, [p for p in s.cargadas if s.entera(p)])); s.abierta = ['"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" ' + ' '.join(args)]
    def entera(s, p):   # ¿La cargaría Chrome?
        try:
            m = json.load(open(s.r(p) + '/manifest.json', encoding='utf-8')); l = [m['background']['service_worker']] + [x for c in m['content_scripts'] for x in c.get('js', []) + c.get('css', [])]
            return m['name'] == 'Claude + Gemini' and all(os.path.exists(s.r(p) + '/' + x) for x in l)
        except (OSError, ValueError, KeyError, ps.PSError): return False
    def ver(s, p):
        try: return json.load(open(s.r(p) + '/manifest.json', encoding='utf-8'))['version']
        except OSError: return None
    def abre(s):
        s.abierta = []; s.aperturas = []; s.m.cogidos.clear(); s.m.avisos.clear(); i = ps.PS(s.m)
        try: i.ejecuta(BASE + r'\app\lanzador.ps1')
        except ps.Salir: pass
        return s
    def cierra(s): s.abierta = []
    def registro(s):
        try: return open(s.r(BASE + r'\registro.txt'), encoding='utf-8-sig').read()
        except OSError: return ''
    def bien(s, nom, veces=1):
        a = s.aperturas; ok = len(a) == veces and all('--app=https://claude.ai/new' in x[0] and any('--user-data-dir="' + BASE in y for y in x[0]) for x in a)
        check(ok and not s.m.avisos, f'{nom}: se abre la app {len(a)} vez, sin avisos {s.m.avisos}'); return a[-1][1] if a else []

if __name__ == '__main__':
    vieja = de_git('993219b')          # la 2.8.1, con el lanzador de antes
    p = PC(vieja).abre(); q = p.bien('desde la 2.8.1')
    check(q == [BAJ] and p.ver(BAJ) == p.ver(BASE + r'\extension') == NUEVA and os.path.exists(p.r(BASE + r'\app\reponer.ps1')), 'el lanzador de antes instala esta versión en las dos carpetas y trae el arreglo')
    reg = p.registro(); p.abre(); check(p.bien('segunda vez') == [BAJ] and p.registro() == reg, 'y al volver a abrir no toca nada')
    # Lo más probable del fallo del 23-12-2026: falta la carpeta de Descargas
    p = PC(vieja); shutil.rmtree(p.r(r'C:\Users\yo\Downloads')); p.abre(); check(p.bien('sin Descargas, lanzador de antes') == [], 'se abría sin la extensión y sin decir nada')
    p.abre(); check(p.bien('sin Descargas, lanzador nuevo') == [BAJ] and p.ver(BAJ) == NUEVA and 'se ha repuesto' in p.registro(), 'ahora la repone sola y la extensión carga')
    p = PC(); shutil.rmtree(p.r(BAJ)); p.abre(); check(p.bien('borran solo la carpeta de la extensión') == [BAJ], 'repuesta')
    os.remove(p.r(BAJ) + '/content.js'); p.abre(); check(p.bien('le falta un archivo') == [BAJ], 'repuesta')
    p = PC(); os.rename(p.r(BAJ), p.r(BAJ) + '.vieja'); p.abre(); check(p.bien('se quedó a medio cambiar') == [BAJ] and not os.path.exists(p.r(BAJ) + '.vieja'), 'repuesta y sin restos')
    p = PC(); shutil.rmtree(p.r(BAJ)); os.remove(p.r(BASE + r'\extension-cargada.txt')); p.abre(); check(p.bien('sin la nota del lanzador') == [BAJ], 'la encuentra por el perfil de Chrome')
    # La copia de la app
    p = PC(internet=False); shutil.rmtree(p.r(BASE + r'\extension')); p.abre(); check(p.bien('falta la copia de la app, sin internet') == [BAJ] and p.entera(BASE + r'\extension'), 'se rehace desde la de Descargas')
    p = PC(); shutil.rmtree(p.r(BASE + r'\extension')); shutil.rmtree(p.r(BAJ)); p.abre(); check(p.bien('faltan las dos') == [BAJ] and p.entera(BASE + r'\extension'), 'se descarga y se reponen las dos')
    # Nada de esto puede impedir que la app se abra
    p = PC(); open(p.r(BASE + r'\app\reponer.ps1'), 'w', encoding='utf-8-sig').write('if ( { esto no es nada'); p.abre(); check(p.bien('reponer.ps1 estropeado') == [BAJ] and 'No se ha podido revisar' in p.registro(), 'queda apuntado y se abre igual')
    p = PC(); os.remove(p.r(BASE + r'\app\reponer.ps1')); p.abre(); check(p.bien('sin reponer.ps1') == [BAJ], 'se abre igual')
    p = PC(internet=False).abre(); check(p.bien('sin internet') == [BAJ], 'se abre igual')
    p = PC(vieja); shutil.copytree(f'{RAIZ}/app', p.r(BASE + r'\app'), dirs_exist_ok=True); p.m.bloqueadas.add(p.r(BAJ) + '/content.js'); p.abre(); check(p.bien('Descargas en uso por otro programa') == [BAJ] and p.ver(BAJ) == '2.8.1' and p.ver(BASE + r'\extension') == NUEVA, 'sigue con la de antes')
    p.m.bloqueadas.clear(); p.abre(); check(p.bien('ya libre') == [BAJ] and p.ver(BAJ) == NUEVA, 'y se pone al día la próxima vez')
    p = PC(prefs=[r'E:\cosas\extension']).abre(); check(p.bien('una extensión en un disco que ya no está') == [BAJ], 'no estorba')
    # Lo que no es de la app no se toca
    otra = r'C:\Users\yo\proyectos\extension'; p = PC(prefs=[otra, r'C:\Users\yo\juego']); os.makedirs(p.r(otra)); open(p.r(otra) + '/manifest.json', 'w').write('{"name": "Otra cosa"}'); p.abre()
    check(p.bien('hay otra extensión distinta') == [BAJ] and open(p.r(otra) + '/manifest.json').read() == '{"name": "Otra cosa"}' and not os.path.exists(p.r(r'C:\Users\yo\juego')), 'esa ni se toca, ni se crean carpetas de más')
    # Doble clic dos veces seguidas
    p = PC(vieja); shutil.copytree(f'{RAIZ}/app', p.r(BASE + r'\app'), dirs_exist_ok=True)
    def acaba(): p.chrome(['--user-data-dir="' + BASE + r'\perfil"', '--app=https://claude.ai/new']); return True
    p.m.mutex[:] = [False, acaba]; p.abre(); check(len(p.aperturas) == 1 and p.ver(BAJ) == '2.8.1' and 'Ya se estaba abriendo' in p.registro(), 'dos dobles clics: el segundo espera al primero, no toca nada y no abre otra ventana')
    p.m.mutex[:] = [False, False]; p.abre(); check(p.bien('si el primero se queda colgado') == [BAJ] and p.ver(BAJ) == NUEVA, 'el segundo acaba abriendo la app')
    p.m.mutex[:] = ['abandonado']; p.abre(); check(p.bien('si el anterior se cerró a la fuerza') == [BAJ], 'se abre normal')
    # Sale una versión nueva con la app abierta: se pone sin cerrarla
    def vigila(p, pasos):   # pasos: qué pasa en cada rato que el programa duerme; al acabarse, se cierra la app
        p.siestas = []
        def dormir(seg):
            p.siestas.append((seg, dict(p.m.cogidos)))
            if len(p.siestas) > len(pasos): p.cierra()
            elif pasos[len(p.siestas) - 1]: pasos[len(p.siestas) - 1]()
        p.m.dormir = dormir; return p.abre()
    def con_nuevo(**k):     # la 2.8.1 instalada, pero con el lanzador de ahora y sin nada publicado todavía
        p = PC(vieja, publicada=vieja, **k); shutil.copytree(f'{RAIZ}/app', p.r(BASE + r'\app'), dirs_exist_ok=True); return p
    def sale(p): return lambda: setattr(p, 'publicada', RAIZ)
    p = con_nuevo(); vigila(p, [None, None, sale(p), None, None]); check(p.bien('sale una versión con la app abierta') == [BAJ] and p.ver(BAJ) == p.ver(BASE + r'\extension') == NUEVA, 'se pone en las dos carpetas sin cerrarla')
    reg = p.registro(); check(reg.count('con la app abierta') == 1 and [x for x, _ in p.siestas] == [60, 600, 600, 600, 600, 600], f'una sola vez, mirando cada 10 minutos {[x for x, _ in p.siestas]}')
    check(all(not c.get('ClaudeGeminiLanzador') and c.get('ClaudeGeminiVigila') == 1 for _, c in p.siestas), 'mientras espera no tiene cogido el turno: se puede volver a pulsar el icono')
    p.abre(); check(p.bien('al volver a abrir') == [BAJ] and p.registro() == reg, 'ya está puesta y no toca nada')
    p = con_nuevo(); vigila(p, [sale(p), lambda: p.m.bloqueadas.add(p.r(BAJ) + '/inexistente')]); check(p.ver(BAJ) == NUEVA, 'se pone en la primera vuelta')
    p = con_nuevo()
    def usa(): p.publicada = RAIZ; p.m.bloqueadas.add(p.r(BAJ) + '/content.js')
    vigila(p, [usa, lambda: p.m.bloqueadas.clear(), None]); check([x for x, _ in p.siestas] == [60, 3600, 600, 600] and p.ver(BAJ) == NUEVA and p.entera(BAJ), f'con un archivo en uso no se rompe nada, y lo vuelve a intentar en una hora {[x for x, _ in p.siestas]}')
    p = con_nuevo()
    def fija(): p.publicada = RAIZ; p.m.fijas = {p.r(BAJ)}
    p.m.fijas = set(); vigila(p, [fija, None]); check(p.ver(BAJ) == NUEVA and p.entera(BAJ) and 'archivo a archivo en ' + BAJ in p.registro() and [x for x, _ in p.siestas] == [60, 600, 600], 'si no se puede cambiar la carpeta entera, archivo a archivo')
    p = con_nuevo(); vigila(p, [lambda: setattr(p, 'internet', False), None, lambda: (setattr(p, 'internet', True), sale(p)()), None]); check(p.ver(BAJ) == NUEVA and 'consultar GitHub' not in p.registro(), 'si se va internet, espera a que vuelva y no llena el registro')
    p = con_nuevo(); sale(p)(); p.publicada = vieja; p.m.mutex[:] = [True, True, False]; vigila(p, [sale(p)]); check(p.ver(BAJ) == '2.8.1', 'si otro lanzador está trabajando, no se meten los dos')
    p = con_nuevo(); os.remove(p.r(BASE + r'\app\vigilar.ps1')); p.abre(); check(p.bien('sin vigilar.ps1') == [BAJ] and 'No se puede actualizar con la app abierta' in p.registro(), 'se abre igual')
    # La primera vez, recién instalada
    p = PC(cargada=None); p.abre(); check(len(p.aperturas) == 1 and 'chrome://extensions' in p.aperturas[0][0] and len(p.m.avisos) == 1 and 'Primera vez' in p.m.avisos[0], 'recién instalada: enseña los pasos para activar la extensión, como siempre')
    for f in ('lanzador', 'reponer', 'vigilar', 'instalar', 'desinstalar'):
        b = open(f'{RAIZ}/app/{f}.ps1', 'rb').read(); check(b.startswith(b'\xef\xbb\xbf') and b.count(b'\n') == b.count(b'\r\n'), f'{f}.ps1: guardado como lo necesita Windows (acentos y saltos de línea)')
        ps.Lector(b.decode('utf-8-sig')).programa()
    print('\nFAILS:', len(fails)); [print(' -', x) for x in fails]; sys.exit(1 if fails else 0)
