# Lo primero de cada revisión: dice en pocas líneas si hay algo que hacer, sin leer los avisos enteros.
# Uso:  python3 -I pruebas/mirar.py      Necesita `gh` con acceso al repositorio privado de los informes.
#       python3 -I pruebas/mirar.py --tarea     lo mismo, y apunta que la revisión de hoy ha pasado (la app lo enseña)
#       python3 -I pruebas/mirar.py --apunta "Arreglado el botón de enviar en la 2.8.1."     cómo ha acabado
# La primera línea es «NADA QUE HACER» o «HAY QUE MIRAR». No copies su salida al repositorio público.
#       python3 -I pruebas/mirar.py --prueba    comprueba este mismo archivo con avisos inventados
import json, os, re, subprocess, sys
from datetime import datetime, timezone
AQUI = os.path.dirname(os.path.abspath(__file__))
INFORMES = 'muhammad112000iprefernottosay-collab/claude-gemini-informes'
ESTADO, BUZON, TAREA = '[estado] Claude + Gemini', '[memoria] Lo que Claude sabe de ti', '[tarea] Revisión diaria'

def leer(f): return open(os.path.join(AQUI, '..', f), encoding='utf-8').read()
def ver(v): return tuple(int(x) for x in re.findall(r'\d+', v or '0')[:3])
def dias(t): return (datetime.now(timezone.utc) - datetime.fromisoformat(t.replace('Z', '+00:00'))).total_seconds() / 86400

def revisar(avisos, publicada, datos_ias):
    """avisos: lista de issues de GitHub. Devuelve (por hacer, para saber)."""
    hacer, saber = [], []
    est = next((i for i in avisos if i['title'] == ESTADO), None)
    if not est: saber.append('No hay parte de estado: la app no se ha abierto con la versión 2.7 o posterior.')
    else:
        b = est['body'] or ''; m = re.search(r'Último parte: \*\*(\S+) (\S+?)Z?\*\* · app \*\*([\d.]+)', b)
        if m: saber.append(f'Último parte: {m[1]} {m[2]}Z, app {m[3]} (publicada {publicada}).' + (' Aún no se ha abierto con la publicada: nada de lo nuevo está confirmado.' if ver(m[3]) < ver(publicada) else ''))
        for x in re.findall(r'^(?:Última puesta al día con la app abierta|Leer el plan de Gemini en una ventana minimizada): .*', b, flags=re.M): saber.append(x)
        for t in re.split(r'^### ', b, flags=re.M)[1:]:
            l = t.split('\n'); nom = l[0].strip(); v = re.search(r'· ([\d.]+) ·', l[0])
            if v and ver(v[1]) < ver(publicada): continue        # de una versión ya sustituida
            for x in l[1:6]:
                if '✗' in x: hacer.append(f'[estado] {nom}: ' + ' · '.join(p for p in x.split(' · ') if '✗' in p))
                if re.search(r'(^| · )~ ', x): hacer.append(f'[estado] {nom}, funciona con plan B: ' + ' · '.join(p for p in x.split(' · ') if p.startswith('~')))
                if 'sin contar lo que sabe' in x: hacer.append(f'[estado] {nom}: al pedirle lo que sabe del usuario, contestó sin decirlo. Mira la nota en sincro.js')
                if 'ERRORES:' in x: hacer.append(f'[estado] {nom}: errores internos ' + x.split('ERRORES:')[1].strip()[:300])
                if x.startswith('Puentes:') and not re.search(r'a la vista 0\b', x): hacer.append(f'[estado] {nom}: {x}')
                if 'SIN FICHA:' in x: hacer.append('Panel de IAs, modelos nuevos sin ficha: ' + x.split('SIN FICHA:')[1].strip())
                if 'Al cambiar de modelo,' in x: saber.append(f'{nom}: ' + x[x.index('Al cambiar de modelo,'):].split('. ERRORES')[0][:200])
                if 'buzón' in x and re.search(r'buzón [^.]*\((sin conexión|error|no se entiende)', x): hacer.append(f'[estado] {nom}: la app no puede leer el buzón')
    for i in avisos:
        if i['state'] != 'open' or i['title'] in (ESTADO, BUZON, TAREA) or i.get('pull_request'): continue
        v = re.search(r'(\d+\.\d+\.\d+)', i['title']); vieja = v and ver(v[1]) < ver(publicada)
        hacer.append(f"#{i['number']} {i['title']} ({i['updated_at'][:16]}Z)" + (' — de una versión anterior: comprueba si la publicada ya lo arregla' if vieja else ''))
    bz = next((i for i in avisos if i['title'] == BUZON), None); t = bz and re.search(r'"t"\s*:\s*"([^"]+)"', bz['body'] or '')
    if t: saber.append(f'Buzón de la memoria: aviso #{bz["number"]}, puesto al día {t[1]} (hace {dias(t[1]):.1f} días).')
    if not t or dias(t[1]) > 7: hacer.append('Poner al día el buzón de la memoria' + (f' (#{bz["number"]})' if bz else ' (no existe)'))
    d = dias(datos_ias + 'T00:00:00Z')
    if d > 30: hacer.append(f'Panel de IAs: los datos son de hace {d:.0f} días')
    return hacer, saber

def callada(avisos, publicada):
    """La app manda un parte cada vez que se abre. Sin parte de la versión publicada no se sabe si funciona: puede que
    no la haya abierto, o que la extensión no arranque (entonces tampoco puede avisar). Devuelve (días sin parte, frase)."""
    est = next((i for i in avisos if i['title'] == ESTADO), None)
    m = re.search(r'Último parte: \*\*(\S+) (\d+:\d+)Z?\*\* · app \*\*([\d.]+)', (est or {}).get('body') or '')
    if not m: return 0, 'Sin fallos avisados, pero la app todavía no ha mandado ningún parte.'
    d = dias(f'{m[1]}T{m[2]}:00Z')
    if d <= 2 and ver(m[3]) >= ver(publicada): return d, ''
    return d, f'Sin fallos avisados, pero la app no da señales desde el {m[1]}' + (f' y aún no ha arrancado con la {publicada}.' if ver(m[3]) < ver(publicada) else '.')

def gh(*a, body=None):
    return subprocess.run(['gh', 'api', *a, *(['--input', '-'] if body else [])], input=json.dumps(body) if body else None, capture_output=True, text=True)

def apuntar(que, avisos):
    # Lo lee la app (leerTarea en background.js) y sale en ☰ → Ajustes → Revisión diaria
    i = next((x for x in avisos if x['title'] == TAREA), None)
    d = json.dumps({'t': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'que': que[:200]}, ensure_ascii=False)
    b = {'title': TAREA, 'body': 'Aquí apunta la tarea diaria cuándo ha pasado y qué ha visto. La app lo enseña en ☰ → Ajustes.\n\n```json\n' + d + '\n```'}
    r = gh('-X', 'PATCH', f"repos/{INFORMES}/issues/{i['number']}", body={**b, 'state': 'closed'}) if i else gh('-X', 'POST', f'repos/{INFORMES}/issues', body=b)
    if not r.returncode and not i: gh('-X', 'PATCH', f"repos/{INFORMES}/issues/{json.loads(r.stdout)['number']}", body={'state': 'closed'})
    print('Apuntado para la app: ' + que if not r.returncode else 'NO se ha podido apuntar: ' + (r.stderr or r.stdout).strip()[:200])

def prueba():
    hoy = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'); mal = 0
    def est(v='2.8.0', l='✓ ai · ✓ send', p='Puentes: a la vista 0, vistos 0', m='Memoria: Claude 3, buzón 2026-12-23 02:30Z. Notas puestas 0, confirmadas 0', i='Panel de IAs: datos del 2026-12-23, todos los modelos de la cuenta tienen ficha'):
        return {'number': 8, 'state': 'open', 'title': ESTADO, 'updated_at': hoy, 'body': f'<!-- x -->\nÚltimo parte: **2026-12-23 05:46Z** · app **{v}**\n\n### claude · chat · {v} · 2026-12-23 05:46Z\n{l}\n{p}\n{m}\n{i}\n\n<details>'}
    buz = lambda t=hoy: {'number': 7, 'state': 'closed', 'title': BUZON, 'updated_at': hoy, 'body': '```json\n{"v": 1, "t": "' + t + '"}\n```'}
    av = lambda **k: {'number': 9, 'state': 'open', 'title': '[fallo] Claude 2.8.0: algo', 'updated_at': hoy, 'body': '', **k}
    from datetime import timedelta
    parte = lambda h, v: [{**est(), 'body': 'Último parte: **' + (datetime.now(timezone.utc) - timedelta(hours=h)).strftime('%Y-%m-%d %H:%MZ') + f'** · app **{v}**'}]
    for nom, a, espera in [('da señales', parte(3, '2.8.0'), ''), ('callada tras actualizarse', parte(3, '2.7.0'), 'aún no ha arrancado con la 2.8.0'),
        ('callada varios días', parte(60, '2.8.0'), 'no da señales desde'), ('nunca ha hablado', [], 'ningún parte')]:
        q = callada(a, '2.8.0')[1]; bien = (q == '') if not espera else espera in q; mal += not bien; print('OK  ' if bien else 'FAIL', nom, '' if bien else q)
    for nom, avisos, d, espera in [
        ('todo bien', [est(), buz()], hoy[:10], None), ('aviso cerrado', [est(), buz(), av(state='closed')], hoy[:10], None),
        ('aviso abierto', [est(), buz(), av()], hoy[:10], '#9 [fallo]'), ('una pieza falla', [est(l='✓ ai · ✗ send (ninguna)'), buz()], hoy[:10], '✗ send'),
        ('plan B', [est(l='✓ ai · ~ user (otra)'), buz()], hoy[:10], 'plan B: ~ user'), ('puente a la vista', [est(p='Puentes: a la vista 2, vistos 2'), buz()], hoy[:10], 'a la vista 2'),
        ('error interno', [est(m='Memoria: x. Notas puestas 0, confirmadas 0. ERRORES: tapar: y'), buz()], hoy[:10], 'errores internos tapar'),
        ('no cuenta lo que sabe', [est(m='Memoria: x. Notas puestas 1, confirmadas 1. Al pedirle la lista, ha contestado sin contar lo que sabe'), buz()], hoy[:10], 'contestó sin decirlo'),
        ('modelo nuevo', [est(i='Panel de IAs: datos del 2026-12-23, SIN FICHA: Opus 6'), buz()], hoy[:10], 'Opus 6'), ('fallo de una versión ya sustituida', [est(v='2.7.0', l='✗ send'), buz()], hoy[:10], None),
        ('Fable apagado no es un fallo', [est(m='Memoria: x. Al cambiar de modelo, Fable 5.2: Claude lo enseña apagado en su menú'), buz()], hoy[:10], None),
        ('buzón viejo', [est(), buz('2026-01-01T00:00:00Z')], hoy[:10], 'buzón'), ('datos viejos', [est(), buz()], '2026-01-01', 'datos son de hace')]:
        h, _ = revisar(avisos, '2.8.0', d); bien = (not h) if espera is None else (len(h) == 1 and espera in h[0]); mal += not bien
        print('OK  ' if bien else 'FAIL', nom, '' if bien else h)
    print('\nFAILS:', mal); return mal

if __name__ == '__main__':
    if '--prueba' in sys.argv: sys.exit(1 if prueba() else 0)
    r = gh(f'repos/{INFORMES}/issues?state=all&per_page=100&sort=updated')
    if r.returncode: print('HAY QUE MIRAR\nPor hacer:\n- No se han podido leer los informes: ' + (r.stderr or r.stdout).strip()[:300]); sys.exit(2)
    if '--apunta' in sys.argv: apuntar(sys.argv[sys.argv.index('--apunta') + 1], json.loads(r.stdout)); sys.exit(0)
    publicada = json.loads(leer('version.json'))['version']; d, muda = callada(json.loads(r.stdout), publicada)
    hacer, saber = revisar(json.loads(r.stdout), publicada, re.search(r"FECHA = '([\d-]+)'", leer('extension/ias.js'))[1])
    dp = dias(re.search(r"FECHA = '([\d-]+)'", leer('extension/plugins.js'))[1] + 'T00:00:00Z')
    if dp > 60: hacer.append(f'Panel de plugins: los datos son de hace {dp:.0f} días (ver «El panel de plugins» en MANTENIMIENTO.md)')
    # Solo se le dice al usuario una vez (el tercer día), no cada día
    if muda and 2 < d <= 3: hacer.append('La app está callada. ' + muda + ' No hay nada que arreglar en el código: dile solo que, si al abrirla no ve los botones, lo cuente en su chat')
    print('HAY QUE MIRAR' if hacer else 'NADA QUE HACER')
    if hacer: print('Por hacer:\n- ' + '\n- '.join(hacer))
    if saber: print('Para saber:\n- ' + '\n- '.join(saber))
    if '--tarea' in sys.argv: apuntar((muda or 'Todo bien, nada que arreglar.') if not hacer else 'Ha encontrado algo y lo está mirando.', json.loads(r.stdout))
