# Servidor local para las pruebas: hace de claude.ai, gemini.google.com, raw.githubusercontent.com
# y api.github.com usando las réplicas de pruebas/replicas.
#
#   ?v=planb  -> réplica con piezas cambiadas que solo se encuentran con el plan B
#   ?v=roto   -> réplica con una pieza que ya no se encuentra de ninguna forma
#
# Los avisos (issues) que crea la extensión se guardan en el archivo que diga ISSUES_FILE.
import http.server, ssl, json, os, sys, urllib.parse

AQUI = os.path.dirname(os.path.abspath(__file__))
REPLICAS = os.path.join(AQUI, 'replicas')
ISSUES = os.environ.get('ISSUES_FILE', '/tmp/puente-issues.json')
VER = {'version': os.environ.get('VERSION_REMOTA', '9.9.9'), 'notas': 'Versión de prueba'}

VARIANTES = {
    'claude': {
        'planb': [('data-testid="user-message"', 'data-testid="user-message-v2"'), ('aria-label="Send message"', 'aria-label="Submit"')],
        'roto': [('data-testid="user-message"', 'data-x="m"')],
        'menub': [("const MENU='A'", "const MENU='B'"), ('data-testid="model-selector-dropdown"', 'data-x="m"')],
        'menuc': [("const MENU='A'", "const MENU='C'")],
        'sinesfuerzo': [("  item(d,`<span>${TX.ef}", "  if(0)item(d,`<span>${TX.ef}")],
        'menuroto': [("addEventListener(MENU==='B'?'pointerdown':'click',abreMenu)", "addEventListener('nada',abreMenu)")],
    },
    'gemini': {
        'planb': [('<user-query>', '<div data-test-id="user-query-v2">'), ('</user-query>', '</div>')],
        'roto': [('<user-query>', '<div class="uq">'), ('</user-query>', '</div>')],
    },
}

def leer_issues():
    try:
        return json.load(open(ISSUES, encoding='utf-8'))
    except Exception:
        return []

class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def enviar(self, code, body, ct='application/json'):
        b = body if isinstance(body, bytes) else body.encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', ct)
        self.send_header('Content-Length', str(len(b)))
        if ct.startswith('text/html'):  # las páginas reales no dejan meter marcos de fuera
            self.send_header('Content-Security-Policy', "frame-src 'self'; child-src 'self'")
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', '*')
        self.send_header('Access-Control-Allow-Methods', '*')
        self.end_headers()
        self.wfile.write(b)

    def do_OPTIONS(self):
        self.enviar(204, b'')

    def do_GET(self):
        host = self.headers.get('Host', '')
        u = urllib.parse.urlparse(self.path)
        if 'githubusercontent' in host:
            return self.enviar(200, json.dumps(VER))
        if 'api.github.com' in host:
            if self.headers.get('Authorization', '') != 'Bearer llave-de-prueba':
                return self.enviar(401, json.dumps({'message': 'Bad credentials'}))
            p = u.path.split('/repos/')[-1].split('/')
            if len(p) == 3 and p[2] == 'issues':
                return self.enviar(200, json.dumps(leer_issues()[::-1]))
            if len(p) == 4 and p[2] == 'issues':
                i = next((x for x in leer_issues() if str(x['number']) == p[3]), None)
                return self.enviar(200 if i else 404, json.dumps(i or {'message': 'Not Found'}))
            return self.enviar(200, json.dumps({'full_name': u.path.split('/repos/')[-1], 'private': True}))
        if u.path.startswith('/favicon'):
            return self.enviar(404, b'', 'text/plain')
        if u.path == '/__vacio':
            return self.enviar(200, '<!doctype html><title>vacío</title>', 'text/html; charset=utf-8')
        if u.path == '/__fiel.js':
            return self.enviar(200, open(os.path.join(REPLICAS, 'claude-fiel.js'), 'rb').read(), 'text/javascript; charset=utf-8')
        sitio = 'gemini' if 'gemini' in host else 'claude'
        # FIEL=1: la réplica hecha con React y el editor de verdad (ver pruebas/fiel/claude.jsx)
        nombre = 'claude-fiel' if sitio == 'claude' and os.environ.get('FIEL') else sitio
        html = open(os.path.join(REPLICAS, nombre + '.html'), encoding='utf-8').read()
        v = urllib.parse.parse_qs(u.query).get('v', [''])[0]
        for a, b in VARIANTES[sitio].get(v, []):
            html = html.replace(a, b)
        self.enviar(200, html, 'text/html; charset=utf-8')

    def do_POST(self):
        host = self.headers.get('Host', '')
        n = int(self.headers.get('Content-Length', '0') or 0)
        data = self.rfile.read(n)
        if 'api.github.com' in host and self.path.endswith('/issues'):
            if self.headers.get('Authorization', '') != 'Bearer llave-de-prueba':
                return self.enviar(401, json.dumps({'message': 'Bad credentials'}))
            issues = leer_issues()
            issue = json.loads(data.decode('utf-8'))
            issue['number'] = len(issues) + 1
            issues.append(issue)
            json.dump(issues, open(ISSUES, 'w', encoding='utf-8'), ensure_ascii=False)
            return self.enviar(201, json.dumps({'number': issue['number'], 'html_url': f'https://github.com/x/y/issues/{issue["number"]}'}))
        self.enviar(404, b'{}')

    def do_PATCH(self):
        n = int(self.headers.get('Content-Length', '0') or 0)
        data = json.loads(self.rfile.read(n).decode('utf-8'))
        if self.headers.get('Authorization', '') != 'Bearer llave-de-prueba':
            return self.enviar(401, json.dumps({'message': 'Bad credentials'}))
        l = leer_issues(); i = next((x for x in l if str(x['number']) == self.path.split('/')[-1]), None)
        if not i: return self.enviar(404, json.dumps({'message': 'Not Found'}))
        i.update(data); json.dump(l, open(ISSUES, 'w', encoding='utf-8'), ensure_ascii=False)
        self.enviar(200, json.dumps(i))

if __name__ == '__main__':
    cert, key = sys.argv[1], sys.argv[2]
    s = http.server.ThreadingHTTPServer(('127.0.0.1', int(os.environ.get('PUERTO', '8443'))), H)
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(cert, key)
    s.socket = ctx.wrap_socket(s.socket, server_side=True)
    s.serve_forever()
