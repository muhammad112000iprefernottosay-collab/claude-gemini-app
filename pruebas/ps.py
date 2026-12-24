# Un PowerShell pequeño, solo para poder EJECUTAR en las pruebas los programas de app/ (lanzador.ps1 y reponer.ps1)
# en un ordenador sin Windows. Entiende la parte del lenguaje que usan esos archivos y nada más: si se encuentra algo
# que no conoce, falla en vez de inventárselo. Las carpetas de Windows (C:\...) van a una carpeta de pruebas.
# No sustituye a probarlo en Windows: sirve para cazar erratas, nombres que no existen y pasos en mal orden.
import fnmatch, json, os, re, shutil, zipfile
from datetime import datetime

class PSError(Exception): pass            # lo que atrapa un catch
class Salir(Exception): pass              # exit
class _Ret(Exception):
    def __init__(s, v): s.v = v
class _Cont(Exception): pass
class Sintaxis(Exception): pass           # el archivo no se entiende

class Obj:                                # objeto con propiedades; los nombres no distinguen mayúsculas
    def __init__(s, **k): s.d = {a.lower(): v for a, v in k.items()}
    def get(s, n): return s.d.get(n.lower())
class Bloque:
    def __init__(s, st): s.st = st
class Tipo:
    def __init__(s, n): s.n = n
class Ref:
    def __init__(s, sc, n): s.sc, s.n = sc, n
class ListaNet:
    def __init__(s): s.l = []
class Mutex:
    def __init__(s, w, n): s.w, s.n = w, n
VACIO = object()                          # sin salida

# ---------------------------------------------------------------- leer el programa
PAL = re.compile(r'(function|if|foreach|for|while|try|return|throw|exit|continue)\b(?!-)', re.I)
CMP = ['-ieq', '-ceq', '-eq', '-ine', '-ne', '-ge', '-gt', '-le', '-lt', '-notcontains', '-contains', '-notmatch', '-match', '-notlike', '-like', '-in']
class Lector:
    def __init__(s, t): s.t, s.i = t.replace('\r\n', '\n').lstrip('\ufeff'), 0
    def mal(s, q): raise Sintaxis(f'línea {s.t.count(chr(10), 0, s.i) + 1}: {q}: {s.t[s.i:s.i + 50]!r}')
    def ve(s, x): return s.t.startswith(x, s.i)
    def ws(s, nl=False):
        while s.i < len(s.t):
            c = s.t[s.i]
            if c in ' \t' or (nl and c in '\n;'): s.i += 1
            elif s.ve('`\n'): s.i += 2
            elif c == '#':
                j = s.t.find('\n', s.i); s.i = len(s.t) if j < 0 else j
            else: break
    def toma(s, x, nl=False):
        s.ws(nl)
        if s.ve(x): s.i += len(x); return True
        return False
    def pide(s, x, nl=False):
        if not s.toma(x, nl): s.mal(f'falta {x!r}')
    def rx(s, r):
        m = re.compile(r, re.I).match(s.t, s.i)
        if m: s.i = m.end()
        return m
    def programa(s):
        l = s.frases()
        if s.i < len(s.t): s.mal('sobra')
        return l
    def frases(s, fin=None):
        l = []
        while True:
            s.ws(True)
            if s.i >= len(s.t): 
                if fin: s.mal(f'falta {fin!r}')
                return l
            if fin and s.ve(fin): return l
            if s.t[s.i] in '})': s.mal('cierre de más')
            l.append(s.frase())
            s.ws()
            if s.i < len(s.t) and s.t[s.i] not in '\n;})': s.mal('no se esperaba')
    def bloque(s):
        s.pide('{', True); l = s.frases('}'); s.pide('}'); return l
    def cond(s):
        s.pide('('); e = s.tuberia(True); s.pide(')', True); return e
    def frase(s):
        m = PAL.match(s.t, s.i)
        if not m: return s.asigna()
        k = m[1].lower(); s.i = m.end()
        if k == 'function':
            s.ws(); n = s.rx(r'[\w-]+')[0]; ps = []; s.ws()
            if s.toma('('):
                while not s.toma(')', True):
                    s.ws(True); t = s.rx(r'\[([\w.\[\]]+?)\](?=\s*\$)'); s.ws(True); v = s.rx(r'\$(\w+)') or s.mal('parámetro')
                    d = s.expr() if s.toma('=') else None
                    ps.append((v[1].lower(), t and t[1].lower(), d)); s.toma(',', True)
            return ('func', n, ps, s.bloque())
        if k == 'if':
            r = [(s.cond(), s.bloque())]; otro = None
            while True:
                j = s.i; s.ws(True)
                if s.rx(r'elseif\b'): r.append((s.cond(), s.bloque()))
                elif s.rx(r'else\b'): otro = s.bloque(); break
                else: s.i = j; break
            return ('if', r, otro)
        if k == 'foreach':
            s.pide('('); s.ws(); v = s.rx(r'\$(\w+)')[1]; s.ws(); s.rx(r'in\b') or s.mal('falta in'); e = s.tuberia(True); s.pide(')', True); return ('foreach', v.lower(), e, s.bloque())
        if k == 'for':
            s.pide('('); a = s.asigna(); s.pide(';'); s.ws(); c = s.tuberia(); s.pide(';'); s.ws(); d = s.asigna(); s.pide(')'); return ('for', a, c, d, s.bloque())
        if k == 'while': return ('while', s.cond(), s.bloque())
        if k == 'try':
            b = s.bloque(); c = f = None; j = s.i; s.ws(True)
            if s.rx(r'catch\b'): c = s.bloque(); j = s.i; s.ws(True)
            if s.rx(r'finally\b'): f = s.bloque()
            else: s.i = j
            if c is None and f is None: s.mal('try sin catch')
            return ('try', b, c, f)
        if k == 'continue': return ('continue',)
        s.ws(); v = None if s.i >= len(s.t) or s.t[s.i] in '\n;}' else s.tuberia()
        return (k, v)
    def asigna(s):
        j = s.i
        if s.t[s.i] in '$[':
            try:
                e = s.postfijo(True); s.ws(); m = s.rx(r'(\+=|-=|=(?!=))')
                if m and e[0] in ('var', 'mem', 'idx', 'est'): s.ws(True); return ('pon', e, m[1], s.frase())
                m = s.rx(r'(\+\+|--)')
                if m: return ('inc', e, m[1])
            except Sintaxis: pass
            s.i = j
        return s.tuberia()
    def tuberia(s, nl=False):
        s.ws(nl); l = [s.elemento()]
        while True:
            s.ws(nl)
            if s.ve('|') and not s.ve('||'): s.i += 1; s.ws(True); l.append(s.elemento())
            else: break
        return l[0] if len(l) == 1 else ('tubo', l)
    def elemento(s):
        s.ws(); m = re.compile(r'([&.])\s*(?=[(\'"$])').match(s.t, s.i)
        if m and (m[1] == '&' or s.t[s.i + 1] in ' ('): s.i = m.end(); return ('invoca', m[1], s.primario(), s.args())
        m = re.compile(r'[A-Za-z][\w.\\-]*').match(s.t, s.i)
        if m: s.i = m.end(); return ('cmd', m[0], s.args())
        return s.expr()
    def args(s):
        l = []
        while True:
            s.ws()
            if s.i >= len(s.t) or s.t[s.i] in '|;)}\n': return l
            m = re.compile(r'-([A-Za-z]\w*)(?=[\s)};|]|$)').match(s.t, s.i)
            if m: s.i = m.end(); l.append(('-', m[1])); continue
            a = [s.arg()]
            while s.toma(','): s.ws(True); a.append(s.arg())
            l.append(('v', a[0] if len(a) == 1 else ('coma', a)))
    def arg(s):
        s.ws(); c = s.t[s.i]
        if c in '$(@\'"{': return s.postfijo()
        m = s.rx(r"[^\s|;(){},'\"$]+") or s.mal('argumento')
        return ('lit', int(m[0])) if re.fullmatch(r'\d+', m[0]) else ('lit', m[0])
    # expresiones, de menos a más prioridad
    def bin(s, sub, ops):
        a = sub()
        while True:
            s.ws(); j = s.i
            op = next((o for o in ops if s.t[s.i:s.i + len(o)].lower() == o and not re.match(r'\w', s.t[s.i + len(o):s.i + len(o) + 1] if o[-1].isalpha() else '')), None)
            if not op or (op in '+-' and s.t[s.i:s.i + 2] in ('++', '--')) or (op == '-' and s.t[s.i + 1:s.i + 2].isalpha()): s.i = j; return a
            s.i += len(op); s.ws(True); a = ('op', op, a, sub())
    def expr(s): return s.bin(s.e_bit, ['-and', '-or', '-xor'])
    def e_bit(s): return s.bin(s.e_cmp, ['-band', '-bor', '-bxor'])
    def e_cmp(s): return s.bin(s.e_sum, CMP)
    def e_sum(s): return s.bin(s.e_mul, ['+', '-'])
    def e_mul(s): return s.bin(s.e_fmt, ['*', '/', '%'])
    def e_fmt(s): return s.bin(s.e_coma, ['-f'])
    def e_coma(s):
        a = [s.unario()]
        while s.toma(','): s.ws(True); a.append(s.unario())
        return a[0] if len(a) == 1 else ('coma', a)
    def unario(s):
        s.ws()
        if s.rx(r'-not\b') or (s.ve('!') and s.toma('!')): return ('no', s.unario())
        if s.ve(',') and s.toma(','): return ('coma', [s.unario()])
        m = re.compile(r'-(?=[\d$(])').match(s.t, s.i)
        if m: s.i += 1; return ('neg', s.unario())
        m = re.compile(r'\[([\w.\[\]]+)\](?!::)').match(s.t, s.i)
        if m: s.i = m.end(); return ('cast', m[1].lower(), s.unario())
        return s.postfijo()
    def postfijo(s, lhs=False):
        e = s.primario()
        while s.i < len(s.t):
            if s.ve('::'):
                s.i += 2; n = s.rx(r'\w+')[0]; e = ('estm', e, n, s.params()) if s.ve('(') else ('est', e, n)
            elif s.t[s.i] == '.' and re.match(r"[A-Za-z_'(]", s.t[s.i + 1:s.i + 2]):
                s.i += 1; n = s.primario() if s.t[s.i] == "'" else ('lit', s.rx(r'\w+')[0])
                e = ('met', e, n[1], s.params()) if s.ve('(') else ('mem', e, n[1])
            elif s.t[s.i] == '[': s.i += 1; x = s.expr(); s.pide(']', True); e = ('idx', e, x)
            else: break
        return e
    def params(s):
        s.pide('('); l = []
        while not s.toma(')', True):
            s.ws(True); m = s.rx(r'\[ref\]\$(\w+)'); l.append(('ref', m[1].lower()) if m else s.unario_expr()); s.toma(',', True)
        return l
    def unario_expr(s):   # un parámetro de método: la coma separa parámetros, no hace listas
        g = s.e_coma; s.e_coma = s.unario
        try: return s.expr()
        finally: s.e_coma = g
    def primario(s):
        s.ws(); c = s.t[s.i] if s.i < len(s.t) else s.mal('se acaba')
        g, s.e_coma = s.e_coma, type(s).e_coma.__get__(s)      # dentro de paréntesis la coma vuelve a hacer listas
        try:
            if c == '$':
                if s.ve('$('): s.i += 2; l = s.frases(')'); s.pide(')'); return ('sub', l)
                m = s.rx(r'\$\{([^}]+)\}') or s.rx(r'\$((?:env:)?\w+)') or s.mal('variable'); return ('var', m[1].lower())
            if c == "'": m = s.rx(r"'((?:[^']|'')*)'") or s.mal('comilla sin cerrar'); return ('lit', m[1].replace("''", "'"))
            if c == '"': return s.texto()
            if c == '(':
                s.i += 1; s.ws(True); e = s.asigna(); s.pide(')', True); return ('par', e)
            if s.ve('@('): s.i += 2; l = s.frases(')'); s.pide(')'); return ('lista', l)
            if s.ve('@{'):
                s.i += 2; d = []
                while not s.toma('}', True): s.ws(True); n = s.rx(r'\w+')[0]; s.pide('='); d.append((n, s.expr()))
                return ('tabla', d)
            if c == '{': return ('sb', s.bloque())
            m = s.rx(r'\[([\w.\[\]]+)\](?=::)')
            if m: return ('tipo', m[1])
            m = s.rx(r'\d+(?![\w.])')
            if m: return ('lit', int(m[0]))
            s.mal('no se entiende')
        finally: s.e_coma = g
    ESC = {'n': '\n', 't': '\t', 'r': '\r', '0': '\0'}
    def texto(s):
        s.i += 1; o = []; b = ''
        while True:
            if s.i >= len(s.t): s.mal('comillas sin cerrar')
            c = s.t[s.i]
            if c == '"':
                if s.ve('""'): b += '"'; s.i += 2; continue
                s.i += 1; break
            if c == '`': b += s.ESC.get(s.t[s.i + 1], s.t[s.i + 1]); s.i += 2; continue
            if c == '$':
                if s.ve('$('): o.append(('lit', b)); b = ''; s.i += 2; l = s.frases(')'); s.pide(')'); o.append(('sub', l)); continue
                m = s.rx(r'\$\{([^}]+)\}') or s.rx(r'\$((?:env:)?\w+)')
                if m:
                    if s.ve(':') and ':' not in m[1]: s.mal('en un texto, $variable: necesita un espacio delante de los dos puntos')
                    o.append(('lit', b)); b = ''; o.append(('var', m[1].lower())); continue
            b += c; s.i += 1
        return ('tex', o + [('lit', b)])

# ---------------------------------------------------------------- ejecutarlo
def verdad(v):
    if isinstance(v, list): return False if not v else verdad(v[0]) if len(v) == 1 else True
    return bool(v) if not isinstance(v, (Obj, ListaNet, Bloque)) else True
def texto(v):
    if v is None: return ''
    if v is True: return 'True'
    if v is False: return 'False'
    if isinstance(v, list): return ' '.join(texto(x) for x in v)
    if isinstance(v, Obj): return texto(v.get('__str')) if v.get('__str') is not None else '@{}'
    if isinstance(v, datetime): return v.strftime('%d/%m/%Y %H:%M:%S')
    return str(v)
def junta(l): return None if not l else l[0] if len(l) == 1 else l
def saca(v): return [] if v is VACIO else list(v) if isinstance(v, list) else [v]
def numero(v):
    if isinstance(v, bool): return int(v)
    if isinstance(v, int): return v
    if v is None: return 0
    if re.fullmatch(r'\s*-?\d+\s*', str(v)): return int(v)
    raise PSError(f'No se puede convertir «{v}» en número')
def aobj(j):
    if isinstance(j, dict): return Obj(**{k: aobj(v) for k, v in j.items()})
    if isinstance(j, list): return [aobj(x) for x in j]
    return j

class Mundo:
    """El ordenador de mentira. raiz: carpeta que hace de disco. red(url) -> bytes o PSError. chrome(argumentos): se abre Chrome."""
    def __init__(m, raiz, red, chrome, abierta=lambda: [], mutex=None, avisos=None, env=None):
        m.raiz, m.red, m.chrome, m.abierta, m.mutex, m.avisos = raiz, red, chrome, abierta, mutex or [], avisos if avisos is not None else []
        m.env = {'localappdata': 'C:\\Users\\yo\\AppData\\Local', 'temp': 'C:\\Users\\yo\\AppData\\Local\\Temp', 'programfiles': 'C:\\Program Files', 'programfiles(x86)': 'C:\\Program Files (x86)', 'windir': 'C:\\Windows', **(env or {})}
        m.respuestas, m.bloqueadas, m.arrancado = [], set(), []
        m.cogidos, m.dormir = {}, None      # cuántas veces está cogido cada turno · qué pasa mientras el programa duerme
    def r(m, p):
        p = str(p)
        if not re.match(r'^[A-Za-z]:\\', p): raise PSError(f'Ruta sin disco: {p}')
        if p[0].upper() != 'C': raise PSError(f"Cannot find drive. A drive with the name '{p[0]}' does not exist.")
        return os.path.join(m.raiz, *[x for x in p[3:].split('\\') if x])
    def w(m, r): return 'C:\\' + os.path.relpath(r, m.raiz).replace('/', '\\')
    def f(m, r): return Obj(FullName=m.w(r), Name=os.path.basename(r), PSIsContainer=os.path.isdir(r), __str=m.w(r))

class PS:
    def __init__(s, mundo): s.m, s.vars, s.fun, s.error = mundo, [{}], {}, None
    def busca(s, n):
        if n.startswith('env:'): return s.m.env.get(n[4:])
        if n in ('true', 'false', 'null'): return {'true': True, 'false': False, 'null': None}[n]
        for d in reversed(s.vars):
            if n in d: return d[n]
        return None
    def ejecuta(s, ruta, args=()):
        try: src = open(s.m.r(ruta), encoding='utf-8-sig', newline='').read()
        except FileNotFoundError: raise PSError(f"The term '{ruta}' is not recognized")
        try: p = Lector(src).programa()
        except Sintaxis as e: raise PSError(f'ParserError {ruta}: {e}')
        antes = s.vars[-1].get('psscriptroot'); s.vars[-1]['psscriptroot'] = ruta.rsplit('\\', 1)[0]; out = []
        try: s.cuerpo(p, out)
        except _Ret as r: out += saca(r.v) if r.v is not VACIO else []
        finally: s.vars[-1]['psscriptroot'] = antes
        return out
    def cuerpo(s, l, out):
        for f in l: s.frase(f, out)
    def cuerpo_valor(s, l): o = []; s.cuerpo(l, o); return o
    def frase(s, f, out):
        k = f[0]
        if k == 'func': s.fun[f[1].lower()] = f
        elif k == 'if':
            for c, b in f[1]:
                if verdad(s.val(c)): s.cuerpo(b, out); return
            if f[2]: s.cuerpo(f[2], out)
        elif k == 'foreach':
            v = s.val(f[2])
            for x in ([] if v is None else v.l if isinstance(v, ListaNet) else saca(v)):
                s.vars[-1][f[1]] = x
                try: s.cuerpo(f[3], out)
                except _Cont: pass
        elif k == 'for':
            s.frase(f[1], out); n = 0
            while verdad(s.val(f[2])):
                try: s.cuerpo(f[4], out)
                except _Cont: pass
                s.frase(f[3], out); n += 1
                if n > 10000: raise RuntimeError('bucle sin fin')
        elif k == 'while':
            n = 0
            while verdad(s.val(f[1])):
                try: s.cuerpo(f[2], out)
                except _Cont: pass
                n += 1
                if n > 10000: raise RuntimeError('bucle sin fin')
        elif k == 'try':
            try:
                try: s.cuerpo(f[1], out)
                except PSError as e:
                    if f[2] is None: raise
                    antes = s.vars[-1].get('_', VACIO); s.vars[-1]['_'] = Obj(Exception=Obj(Message=str(e)), __str=str(e))
                    try: s.cuerpo(f[2], out)
                    finally:
                        if antes is VACIO: s.vars[-1].pop('_', None)
                        else: s.vars[-1]['_'] = antes
            finally:
                if f[3]: s.cuerpo(f[3], out)
        elif k == 'continue': raise _Cont()
        elif k == 'return': raise _Ret(VACIO if f[1] is None else s.val(f[1], crudo=True))
        elif k == 'throw': raise PSError(texto(s.val(f[1])))
        elif k == 'exit': raise Salir()
        elif k == 'pon': s.pon(f[1], f[2], f[3])
        elif k == 'inc': s.pon(f[1], '+=' if f[2] == '++' else '-=', ('lit', 1))
        else: out += s.salida(f)
    def pon(s, d, op, e):
        if e[0] in ('pon', 'if', 'foreach', 'try'): o = []; s.frase(e, o); v = junta(o)
        else: v = s.val(e)
        if op != '=': a = s.val(d); v = s.opera('+' if op == '+=' else '-', a, v)
        if d[0] == 'var':
            if d[1] in ('true', 'false', 'null'): raise PSError('no se puede cambiar $' + d[1])
            if d[1].startswith('env:'): s.m.env[d[1][4:]] = v
            else: s.vars[-1][d[1]] = v
        elif d[0] == 'est': pass                                  # [Net.ServicePointManager]::SecurityProtocol
        elif d[0] == 'mem': s.val(d[1]).d[d[2].lower()] = v
        else: raise RuntimeError('asignación que no conozco: ' + d[0])
    # Lo que deja una tubería: una lista de cosas
    def salida(s, e):
        k = e[0]
        if k == 'tubo':
            l = s.salida(e[1][0])
            for x in e[1][1:]: l = s.orden(x, l)
            return l
        if k in ('cmd', 'invoca'): return s.orden(e, None)
        v = s.val(e)
        if v is VACIO: return []
        if v is None and k in ('var', 'mem', 'met', 'estm', 'par', 'idx'): return [None] if k == 'var' and e[1] == 'null' else []
        return saca(v)
    def val(s, e, crudo=False):
        k = e[0]
        if k == 'lit': return e[1]
        if k == 'var': return s.busca(e[1])
        if k in ('tubo', 'cmd', 'invoca'): return junta(s.salida(e))
        if k == 'par':
            if e[1][0] in ('pon', 'inc'): o = []; s.frase(e[1], o); return s.val(e[1][1])
            return s.val(e[1])
        if k == 'sub': return junta(s.cuerpo_valor(e[1]))
        if k == 'tex': return ''.join(texto(s.val(x)) for x in e[1])
        if k == 'lista': return s.cuerpo_valor(e[1])
        if k == 'coma':
            l = [s.val(x) for x in e[1]]
            return l
        if k == 'tabla': return Obj(**{a: s.val(b) for a, b in e[1]})
        if k == 'sb': return Bloque(e[1])
        if k == 'no': return not verdad(s.val(e[1]))
        if k == 'neg': return -numero(s.val(e[1]))
        if k == 'cast': return s.cast(e[1], s.val(e[2]))
        if k == 'op':
            if e[1] == '-and': return verdad(s.val(e[2])) and verdad(s.val(e[3]))
            if e[1] == '-or': return verdad(s.val(e[2])) or verdad(s.val(e[3]))
            return s.opera(e[1], s.val(e[2]), s.val(e[3]))
        if k == 'idx':
            a, i = s.val(e[1]), s.val(e[2])
            if a is None: raise PSError('Cannot index into a null array.')
            a = a.l if isinstance(a, ListaNet) else a; i = numero(i)
            return a[i] if -len(a) <= i < len(a) else None
        if k == 'mem': return s.miembro(s.val(e[1]), e[2])
        if k == 'met': return s.metodo(s.val(e[1]), e[2], [s.val(x) for x in e[3]])
        if k == 'est': return s.estatico(e[1][1], e[2])
        if k == 'estm': return s.estmet(e[1][1], e[2], [Ref(s.vars[-1], x[1]) if x[0] == 'ref' else s.val(x) for x in e[3]])
        if k == 'tipo': return Tipo(e[1])
        raise RuntimeError('no sé evaluar ' + k)
    def cast(s, t, v):
        if t == 'void': return VACIO
        if t == 'string': return texto(v)
        if t == 'bool': return verdad(v)
        if t == 'int': return numero(v)
        if t == 'string[]': return None if v is None else [texto(x) for x in saca(v)]
        raise RuntimeError('conversión que no conozco: ' + t)
    def opera(s, op, a, b):
        if isinstance(a, ListaNet): a = list(a.l)
        if op == '+':
            if isinstance(a, list): return a + (b if isinstance(b, list) else [b])
            if a is None: return b
            return a + numero(b) if isinstance(a, int) and not isinstance(a, bool) else texto(a) + texto(b)
        if op == '-': return numero(a) - numero(b)
        if op == '*': return numero(a) * numero(b)
        if op == '-bor': return a
        if op == '-f':
            v = b if isinstance(b, list) else [b]
            def h(m):
                x = v[int(m[1])]
                if m[2] and isinstance(x, datetime): return x.strftime(m[2].replace('yyyy', '%Y').replace('MM', '%m').replace('dd', '%d').replace('HH', '%H').replace('mm', '%M').replace('ss', '%S'))
                return texto(x)
            return re.sub(r'\{(\d+)(?::([^}]*))?\}', h, a)
        ig = lambda x, y: (texto(x).lower() == texto(y).lower()) if isinstance(x, str) or isinstance(y, str) and x is not None else (x is None and y is None) if x is None or y is None else numero(x) == numero(y)
        if op in ('-contains', '-notcontains'):
            r = any(ig(x, b) for x in (a if isinstance(a, list) else [] if a is None else [a])); return r if op == '-contains' else not r
        if op in ('-eq', '-ieq', '-ne', '-ine'):
            f = (lambda x: ig(x, b)) if op in ('-eq', '-ieq') else (lambda x: not ig(x, b))
            return [x for x in a if f(x)] if isinstance(a, list) else f(a)
        if op in ('-gt', '-lt', '-ge', '-le'):
            x, y = (a.lower(), texto(b).lower()) if isinstance(a, str) else (numero(a), numero(b)); return {'-gt': x > y, '-lt': x < y, '-ge': x >= y, '-le': x <= y}[op]
        raise RuntimeError('operador que no conozco: ' + op)
    def miembro(s, o, n):
        l = n.lower()
        if o is None: return None
        if isinstance(o, list):
            if l in ('count', 'length'): return len(o)
            r = []
            for x in o:
                v = s.miembro(x, n)
                if v is not None: r += saca(v)
            return junta(r)
        if isinstance(o, ListaNet): return len(o.l) if l == 'count' else None
        if isinstance(o, str): return len(o) if l == 'length' else 1 if l == 'count' else None
        if isinstance(o, re.Match): return {'groups': [Obj(Value=o[0])] + [Obj(Value=g or '') for g in o.groups()], 'value': o[0]}.get(l)
        if isinstance(o, Obj): return o.get(n) if o.get(n) is not None else 1 if l == 'count' and 'count' not in o.d else None
        if isinstance(o, datetime): return {'ticks': int(o.timestamp() * 1e7)}.get(l)
        if isinstance(o, (int, bool)): return 1 if l == 'count' else None
        raise RuntimeError(f'propiedad que no conozco: {type(o).__name__}.{n}')
    def metodo(s, o, n, a):
        l = n.lower()
        if o is None: raise PSError('You cannot call a method on a null-valued expression.')
        if isinstance(o, str):
            if l == 'split': return o.split(a[0])
            if l == 'trimend': return o.rstrip(a[0] if a else None)
            if l == 'trim': return o.strip()
            if l == 'tolower': return o.lower()
            if l == 'indexof': return o.lower().find(a[0].lower()) if len(a) > 1 else o.find(a[0])
            if l == 'tostring': return o
        if isinstance(o, ListaNet):
            if l == 'add': o.l.append(a[0]); return VACIO
            if l == 'contains': return a[0] in o.l
            if l == 'toarray': return list(o.l)
        if isinstance(o, Mutex) and l == 'waitone':
            r = s.m.mutex.pop(0) if s.m.mutex and o.n == 'ClaudeGeminiLanzador' else True
            if callable(r): r = r()
            if r == 'abandonado': s.m.cogidos[o.n] = s.m.cogidos.get(o.n, 0) + 1; raise PSError('The wait completed due to an abandoned mutex.')
            if r: s.m.cogidos[o.n] = s.m.cogidos.get(o.n, 0) + 1
            return r
        if isinstance(o, Mutex) and l == 'releasemutex':
            if not s.m.cogidos.get(o.n): raise PSError('Object synchronization method was called from an unsynchronized block of code.')
            s.m.cogidos[o.n] -= 1; return VACIO
        if isinstance(o, datetime) and l == 'tostring': return o.isoformat()
        if isinstance(o, Obj) and l == 'tostring': return texto(o)
        raise RuntimeError(f'método que no conozco: {type(o).__name__}.{n}')
    def estatico(s, t, n):
        k = (t.lower().replace('system.', ''), n.lower())
        if k == ('datetime', 'now'): return datetime.now()
        if k[0] in ('net.servicepointmanager', 'net.securityprotocoltype', 'stringcomparison', 'windows.forms.dialogresult'): return n
        raise RuntimeError(f'[{t}]::{n} no lo conozco')
    def estmet(s, t, n, a):
        k = (t.lower().replace('system.', ''), n.lower())
        if k == ('windows.forms.messagebox', 'show'): s.m.avisos.append(a[0]); return s.m.respuestas.pop(0) if s.m.respuestas else 'OK'
        if k == ('io.file', 'readalltext'):
            try: return open(s.m.r(a[0]), encoding='utf-8-sig').read()
            except OSError as e: raise PSError(str(e))
        if k == ('io.path', 'ispathrooted'): return bool(re.match(r'^([A-Za-z]:|[\\/])', a[0]))
        if k == ('io.path', 'getfilename'): return a[0].rsplit('\\', 1)[-1]
        if k == ('io.path', 'getdirectoryname'): return a[0].rsplit('\\', 1)[0]
        if k == ('regex', 'matches'): return list(re.finditer(a[1], a[0]))
        if k == ('regex', 'unescape'):
            if re.search(r'\\[A-Za-z_]', re.sub(r'\\\\|\\u[0-9a-fA-F]{4}|\\[nrtfvae]', '', a[0])): raise PSError('Unrecognized escape sequence')
            return re.sub(r'\\(u([0-9a-fA-F]{4})|.)', lambda m: chr(int(m[2], 16)) if m[2] else {'n': '\n', 't': '\t', 'r': '\r'}.get(m[1], m[1]), a[0])
        if k == ('math', 'max'): return max(numero(a[0]), numero(a[1]))
        if k == ('int', 'tryparse'):
            m = re.fullmatch(r'\s*-?\d+\s*', a[0]); a[1].sc[a[1].n] = int(a[0]) if m else 0; return bool(m)
        if k == ('guid', 'newguid'): return Obj(__str=os.urandom(16).hex())
        raise RuntimeError(f'[{t}]::{n}() no lo conozco')
    # ------------------------------------------------------------ órdenes
    SI_NO = {'raw', 'recurse', 'force', 'file', 'directory', 'usebasicparsing', 'noprofile', 'parent', 'leaf', 'passthru'}
    def orden(s, e, entra):
        if e[0] == 'invoca':
            r = s.val(e[2])
            if isinstance(r, Bloque): return s.cuerpo_valor(r.st)
            if e[1] == '.': return s.ejecuta(r)
            s.vars.append({})
            try: return s.ejecuta(r)
            finally: s.vars.pop()
        if e[0] != 'cmd': raise RuntimeError('esto no puede ir en una tubería: ' + e[0])
        n, pos, par, ar = e[1], [], {}, e[2]; i = 0
        f = s.fun.get(n.lower())
        while i < len(ar):
            t, v = ar[i]
            if t == '-':
                if v.lower() in s.SI_NO or i + 1 >= len(ar) or ar[i + 1][0] == '-': par[v.lower()] = True
                else: par[v.lower()] = s.val(ar[i + 1][1]); i += 1
            else: pos.append(s.val(v))
            i += 1
        if f:
            d = {}
            for j, (nom, tipo, df) in enumerate(f[2]):
                v = par.get(nom, pos[j] if j < len(pos) else s.val(df) if df else None); d[nom] = s.cast(tipo, v) if tipo and (v is not None or tipo == 'string') else v
            if len(pos) > len(f[2]) or set(par) - {x[0] for x in f[2]}: raise PSError(f'{n}: sobran parámetros')
            s.vars.append(d); out = []
            try: s.cuerpo(f[3], out)
            except _Ret as r: out += [] if r.v is VACIO else saca(r.v)
            finally: s.vars.pop()
            return out
        h = getattr(s, 'o_' + n.lower().replace('-', '_'), None)
        if not h: raise PSError(f"The term '{n}' is not recognized as the name of a cmdlet, function, script file, or operable program.")
        calla = texto(par.pop('erroraction', '')).lower() == 'silentlycontinue'; par.pop('errorvariable', None)
        try: r = h(pos, par, entra)
        except PSError:
            if calla: return []
            raise
        except OSError as x:
            if calla: return []
            raise PSError(str(x))
        return r if isinstance(r, list) else [] if r is None else [r]
    def ruta(s, pos, par, entra=None):
        p = par.get('literalpath', par.get('path', pos[0] if pos else None))
        if p is None and entra: p = entra[0]
        if isinstance(p, Obj): p = p.get('fullname')
        if not p: raise PSError('Cannot bind argument to parameter because it is an empty string.')
        return p
    def o_join_path(s, pos, par, e):
        a, b = par.get('path', pos[0] if pos else None), pos[-1]
        if not a: raise PSError("Cannot bind argument to parameter 'Path' because it is null.")
        if re.match(r'^[A-Za-z]:', a): s.m.r(a[:2] + '\\')
        return a.rstrip('\\') + '\\' + b.lstrip('\\')
    def o_split_path(s, pos, par, e):
        p = pos[0] if pos else par.get('path'); s.m.r(p); p = p.rstrip('\\'); return p.rsplit('\\', 1)[-1] if par.get('leaf') else p.rsplit('\\', 1)[0]
    def o_test_path(s, pos, par, e):
        p = s.ruta(pos, par)
        try: return os.path.exists(s.m.r(p))
        except PSError: return False
    def o_get_content(s, pos, par, e):
        t = open(s.m.r(s.ruta(pos, par)), encoding='utf-8-sig', newline='').read()
        return t if par.get('raw') else t.replace('\r\n', '\n').rstrip('\n').split('\n') if t else []
    def lineas(s, v): return ''.join(texto(x) + '\r\n' for x in saca(v))
    def o_set_content(s, pos, par, e): open(s.m.r(s.ruta(pos, par)), 'w', encoding='utf-8-sig', newline='').write(s.lineas(par.get('value')))
    def o_add_content(s, pos, par, e): open(s.m.r(s.ruta(pos, par)), 'a', encoding='utf-8', newline='').write(s.lineas(par.get('value')))
    def o_get_date(s, pos, par, e): return datetime.now()
    def o_get_itemproperty(s, pos, par, e): raise PSError('no existe esa clave')
    def o_get_ciminstance(s, pos, par, e): return [Obj(CommandLine=x) for x in s.m.abierta()]
    def o_convertfrom_json(s, pos, par, e):
        try: return aobj(json.loads('\n'.join(texto(x) for x in e)))
        except ValueError: raise PSError('Invalid JSON primitive')
    def cada(s, b, l):
        for x in l:
            s.vars.append({'_': x}); o = []
            try: s.cuerpo(b.st, o)
            finally: s.vars.pop()
            yield x, o
    def o_where_object(s, pos, par, e): return [x for x, o in s.cada(pos[0], e or []) if verdad(o)]
    def o_foreach_object(s, pos, par, e): return [y for _, o in s.cada(pos[0], e or []) for y in o]
    def o_select_object(s, pos, par, e): return (e or [])[:par.get('first', None)]
    def o_out_null(s, pos, par, e): return []
    def o_start_sleep(s, pos, par, e):
        if not s.m.dormir: raise RuntimeError('Start-Sleep sin nada que lo acabe')
        s.m.dormir(numero(par['seconds']))
    def libre(s, r):
        if any(x == r or x.startswith(r + os.sep) or r.startswith(x + os.sep) for x in s.m.bloqueadas): raise PSError(f'The process cannot access the file {s.m.w(r)} because it is being used by another process.')
    def o_remove_item(s, pos, par, e):
        r = s.m.r(s.ruta(pos, par, e))
        if not os.path.lexists(r): raise PSError(f'Cannot find path {s.m.w(r)} because it does not exist.')
        s.libre(r)
        if os.path.isdir(r):
            if os.listdir(r) and not par.get('recurse'): raise PSError('la carpeta no está vacía y falta -Recurse')
            shutil.rmtree(r)
        else: os.remove(r)
    def o_copy_item(s, pos, par, e):
        a, b = s.m.r(s.ruta(pos, par, e)), s.m.r(par['destination'])
        if not os.path.exists(a): raise PSError(f'Cannot find path {s.m.w(a)} because it does not exist.')
        if os.path.isdir(b): b = os.path.join(b, os.path.basename(a))          # como en Windows: si el destino existe, va dentro
        if not os.path.isdir(os.path.dirname(b)): raise PSError(f'Could not find a part of the path {s.m.w(b)}.')
        s.libre(b); (shutil.copytree(a, b, dirs_exist_ok=bool(par.get('force'))) if par.get('recurse') else os.mkdir(b)) if os.path.isdir(a) else shutil.copyfile(a, b)
    def o_rename_item(s, pos, par, e):
        a = s.m.r(s.ruta(pos, par)); n = par['newname']
        if '\\' in n: raise PSError('Cannot rename the specified target, because it represents a path')
        b = os.path.join(os.path.dirname(a), n)
        if not os.path.exists(a): raise PSError(f'Cannot rename because item at {s.m.w(a)} does not exist.')
        if os.path.exists(b): raise PSError('Cannot create a file when that file already exists.')
        if a in getattr(s.m, 'fijas', ()): raise PSError('Access to the path is denied.')      # se puede escribir dentro, pero no cambiarle el nombre
        s.libre(a); os.rename(a, b)
    def o_new_item(s, pos, par, e):
        r = s.m.r(s.ruta(pos, par))
        if os.path.exists(r) and not par.get('force'): raise PSError('An item with the specified name already exists.')
        os.makedirs(r, exist_ok=True); return s.m.f(r)
    def o_get_childitem(s, pos, par, e):
        r = s.m.r(s.ruta(pos, par))
        if not os.path.exists(r): raise PSError(f'Cannot find path {s.m.w(r)}')
        l = [os.path.join(d, x) for d, ds, fs in os.walk(r) for x in ds + fs] if par.get('recurse') else [os.path.join(r, x) for x in sorted(os.listdir(r))]
        return [s.m.f(x) for x in sorted(l) if not (par.get('file') and os.path.isdir(x)) and not (par.get('directory') and not os.path.isdir(x))]
    def o_unblock_file(s, pos, par, e): return []
    def o_add_type(s, pos, par, e): return []
    def o_set_clipboard(s, pos, par, e): return []
    def o_new_object(s, pos, par, e):
        t = pos[0].lower()
        if t.startswith('system.collections.generic.list['): return ListaNet()
        if t == 'system.threading.mutex':
            if not (isinstance(pos[1], list) and pos[1][0] is False and isinstance(pos[1][1], str)): raise PSError('Mutex: parámetros')
            return Mutex(s.m, pos[1][1])
        raise RuntimeError('New-Object que no conozco: ' + t)
    def o_invoke_restmethod(s, pos, par, e): return aobj(json.loads(s.m.red(par['uri']).decode('utf-8-sig')))
    def o_invoke_webrequest(s, pos, par, e): open(s.m.r(par['outfile']), 'wb').write(s.m.red(par['uri']))
    def o_expand_archive(s, pos, par, e): zipfile.ZipFile(s.m.r(s.ruta(pos, par))).extractall(s.m.r(par['destinationpath']))
    def o_start_process(s, pos, par, e):
        a = [texto(x) for x in saca(par.get('argumentlist') or [])]; s.m.arrancado.append((par.get('filepath', pos[0] if pos else None), a)); s.m.chrome(a)
