# Pruebas con la réplica fiel de Claude (React + el editor TipTap/ProseMirror de verdad).
# Uso:  python3 -I pruebas/fiel.py [parte]     partes: puentes, borradores (por defecto, todas)
# La réplica se hace con pruebas/fiel/claude.jsx; ver ahí las opciones. Termina con «FAILS: 0».
import asyncio, json, os, sys, tempfile, shutil, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import probar
from probar import check, CAPT
from playwright.async_api import async_playwright
EXT = os.environ.get('EXT', probar.EXT)
P = '#puente-ia >> '
NEW = 'https://claude.ai/new'
FORMAS = ['texto', 'partido', 'guion', 'invisible', 'atributo', 'sombra', 'sombracerrada', 'hover', 'mudo', 'puntero', 'remonta']

class Nav:
    async def __aenter__(s):
        s.ud = tempfile.mkdtemp(); s.pw = await async_playwright().start()
        s.ctx = await s.pw.chromium.launch_persistent_context(s.ud, executable_path='/usr/bin/google-chrome', headless=False,
            args=['--headless=new', '--no-sandbox', f'--disable-extensions-except={EXT}', f'--load-extension={EXT}', '--no-proxy-server', '--ignore-certificate-errors',
                  '--host-resolver-rules=MAP claude.ai:443 127.0.0.1:8443, MAP gemini.google.com:443 127.0.0.1:8443, MAP raw.githubusercontent.com:443 127.0.0.1:8443, MAP api.github.com:443 127.0.0.1:8443, MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'],
            viewport={'width': 1300, 'height': 820}, ignore_https_errors=True)
        s.sw = s.ctx.service_workers[0] if s.ctx.service_workers else await s.ctx.wait_for_event('serviceworker', timeout=15000)
        s.pg = await s.ctx.new_page(); s.errs = []
        s.pg.on('pageerror', lambda e: s.errs.append(str(e)[:300]))
        return s
    async def __aexit__(s, *a):
        await s.ctx.close(); await s.pw.stop(); shutil.rmtree(s.ud, ignore_errors=True)
    async def st(s, k): return (await s.sw.evaluate(f'chrome.storage.local.get({json.dumps([k])})')).get(k)
    async def pon(s, d): await s.sw.evaluate('d => chrome.storage.local.set(d)', d)
    async def opc(s, **o):
        await s.pg.goto('https://claude.ai/__vacio'); await s.pg.evaluate("o => localStorage.setItem('fiel', JSON.stringify(o))", o)
    async def enviados(s): return await s.pg.evaluate("JSON.parse(localStorage.getItem('claudeSent') || '[]')")

VIEJOS = "[1,2,3,4,5,6].map(i => ({ id: 'vieja' + i, file_name: 'puente-contexto.txt', file_size: 9, file_type: 'text/plain', extracted_content: 'uno\\ndos', lineas: 7 }))"
SEVEN = """() => { const v = e => [...e.getClientRects()].some(r => r.width > 2 && r.height > 2); return [...document.querySelectorAll('.ficha, ficha-sombra')].filter(v).length }"""

async def puentes():
    # Los «puente» que dejó la versión vieja en el borrador, dibujados de 11 formas. El borrador está donde la
    # app no puede leerlo («oculto»), así que tiene que quitarlos de la página.
    for f in FORMAS:
        async with Nav() as n:
            await n.opc(ficha=f, borrador='oculto')
            await n.pg.evaluate("window.v=" + VIEJOS + "; localStorage.setItem('srv-new', btoa(JSON.stringify(v.slice(0,3).concat({ id: 'mio', file_name: 'mis-apuntes.txt', lineas: 4, extracted_content: 'x' }, v.slice(3)))))")
            # Se apunta si en algún momento llega a verse alguno
            await n.pg.add_init_script("""addEventListener('DOMContentLoaded', () => { window.__visto = 0; const m = () => { const v = e => [...e.getClientRects()].some(r => r.width > 2 && r.height > 2); const k = [...document.querySelectorAll('.ficha, ficha-sombra')].filter(e => v(e) && !/apuntes/.test(e.textContent + (e.getAttribute('n') || '') + [...e.querySelectorAll('[data-nombre]')].map(x => x.dataset.nombre))).length; if (k) window.__visto++; requestAnimationFrame(m); }; m(); })""")
            await n.pg.goto(NEW); await n.pg.wait_for_timeout(5200)
            adj = await n.pg.evaluate('window.__E.get().adj.map(a => a.file_name)'); ven = await n.pg.evaluate(SEVEN); fr = await n.pg.evaluate('window.__visto')
            check(adj == ['mis-apuntes.txt'] and ven == 1, f'{f}: se quitan los 6 y tu archivo se queda a la vista (quedan {adj}, se ven {ven}, fotogramas con alguno {fr})')
            check(fr <= 1, f'{f}: no llegan a verse')
            if f in ('texto', 'sombracerrada'): await n.pg.screenshot(path=f'{CAPT}/fiel_puentes_{f}.png')
            # Y en un mensaje antiguo que los llevaba
            await n.pg.evaluate("localStorage.setItem('fconv:viejo', JSON.stringify([{ r: 'u', t: 'hola, esto va del puente-contexto', f: ['PUENTE1', 'mis-apuntes.txt', 'PUENTE2'] }, { r: 'a', t: 'El archivo puente-contexto se ve aquí' }]))")
            await n.pg.goto('https://claude.ai/chat/viejo'); await n.pg.wait_for_timeout(2500)
            ven = await n.pg.evaluate(SEVEN); hay = await n.pg.evaluate("document.querySelectorAll('.adjuntos .ficha, .adjuntos ficha-sombra').length"); check(hay == 3, f'{f}: (la prueba tiene los 3 archivos puestos)'); tx = await n.pg.locator('[data-testid="user-message"]').is_visible() and await n.pg.locator('[data-testid="assistant-message"]').is_visible()
            check(ven == 1 and tx, f'{f}: en un mensaje antiguo no se ve el puente, y sí tu archivo y los textos ({ven})')
            tit = await n.pg.locator('nav a[href="/chat/viejo"]').is_visible(); check(tit, f'{f}: el título del chat en la lista no se toca')
            check(not n.errs, f'{f}: sin errores {n.errs[:2]}')

async def borradores():
    # El borrador guardado se limpia antes de que Claude lo lea, sin dejarlo roto
    for b in ['ls', 'idb', 'idbarchivo', 'cadena']:
        async with Nav() as n:
            await n.opc(ficha='sombracerrada', borrador=b)
            await n.pg.goto(NEW); await n.pg.wait_for_timeout(500)
            await n.pg.evaluate("async () => { await window.__guardar('new', " + VIEJOS + ".concat({ id: 'mio-1', file_name: 'mis-apuntes.txt', lineas: 4, extracted_content: 'x' })); await window.__guardar('abc', " + VIEJOS + "); await new Promise(r => setTimeout(r, 200)) }")
            await n.pg.goto(NEW); await n.pg.wait_for_timeout(5000)
            adj = await n.pg.evaluate('window.__E.get().adj.map(a => a.file_name)')
            check(adj == ['mis-apuntes.txt'] and not await n.pg.locator('#rota').count(), f'borrador «{b}»: limpio y sin romperse {adj}')
            await n.pg.goto(NEW); await n.pg.wait_for_timeout(1500)
            check(await n.pg.evaluate('window.__E.get().adj.map(a => a.file_name)') == ['mis-apuntes.txt'], f'borrador «{b}»: al volver a abrir sigue limpio')
            check(not n.errs, f'borrador «{b}»: sin errores {n.errs[:2]}')
    async with Nav() as n:   # si no hay bases de datos, no se crea ninguna
        await n.pg.goto('https://claude.ai/__vacio'); await n.pg.wait_for_timeout(800)
        check(await n.pg.evaluate('indexedDB.databases().then(d => d.length)') == 0, 'no se crean bases de datos donde no las hay')


INI, FIN = '⟦Puente⟧', '⟦/Puente⟧'
VE = "e => { const v = x => x.nodeType === 3 ? x.data : x.nodeType === 1 && x.getClientRects().length ? [...x.childNodes].map(v).join(/^(P|LI|DIV)$/.test(x.tagName) ? '' : '') : ''; return v(e) }"   # texto que de verdad se ve
async def ve(pg, css):
    return [await e.evaluate(VE) for e in await pg.locator(css).element_handles()]
async def escribe(pg, t):
    await pg.click('.ProseMirror'); await pg.keyboard.type(t); await pg.wait_for_timeout(350)
async def hasta(f, s=12):
    t = time.time()
    while time.time() - t < s:
        r = await f()
        if r: return r
        await asyncio.sleep(0.2)
    return await f()

async def memoria():
    ahora = int(time.time() * 1000); G = [{'id': 'g1', 'text': 'Vive cerca de Madrid', 't': 1, 'by': 'gemini'}, {'id': 'g2', 'text': 'Estudia informática', 't': 1, 'by': 'gemini'}, {'id': 'c1', 'text': 'Usa Windows', 't': 1, 'by': 'claude'}]
    for op in [dict(envio='editor', burbuja='varios'), dict(envio='editor', burbuja='uno', separador='\n'), dict(envio='estado', burbuja='varios')]:
        nom = f"envío «{op['envio']}», burbuja «{op['burbuja']}»"
        async with Nav() as n:
            await n.opc(**op); await n.pon({'mem': G, 'instr': 'Háblame de tú', 'sabe': {'claude': {'ids': [], 'instr': '', 'lista': ahora}, 'gemini': {'ids': [], 'instr': '', 'lista': ahora}}})
            # Con el botón o con Enter; se mira cada fotograma por si llega a verse la nota
            await n.pg.add_init_script("""addEventListener('DOMContentLoaded', () => { window.__nota = 0; const m = () => { const v = x => x.nodeType === 3 ? x.data : x.nodeType === 1 && x.getClientRects().length && !x.classList.contains('_of10i') ? [...x.childNodes].map(v).join('') : ''; if (/Puente|Nota de mi app/.test(v(document.body))) window.__nota++; requestAnimationFrame(m); }; m(); })""")
            await n.pg.goto(NEW); await n.pg.wait_for_timeout(3500)
            check(await n.pg.locator(P + '#chip').is_hidden(), f'{nom}: no sale ningún aviso ni botón')
            await escribe(n.pg, 'hola, ayudame con un problema'); await n.pg.keyboard.press('Enter'); await n.pg.wait_for_timeout(2500)
            e = await n.enviados()
            check(len(e) == 1, f'{nom}: un Enter = un mensaje ({len(e)})')
            t = e[0]['t'] if e else ''
            if True:
                check(t.startswith('hola, ayudame con un problema') and INI in t and FIN in t and 'Vive cerca de Madrid' in t and 'Estudia informática' in t and 'Háblame de tú' in t and 'Usa Windows' not in t, f'{nom}: lleva detrás lo que Claude no sabe')
                s = await hasta(lambda: n.st('sabe')); check(set(s['claude']['ids']) == {'g1', 'g2'} and s['claude']['instr'], f'{nom}: queda apuntado que ya lo sabe')
            m = await ve(n.pg, 'main [role=feed]'); check('Puente' not in m[0] and 'Nota de mi app' not in m[0] and 'hola, ayudame con un problema' in m[0], f'{nom}: en tu mensaje solo se ve lo tuyo {m[0][:80]!r}')
            await n.pg.wait_for_timeout(1500)
            check((await n.pg.locator('.ProseMirror').inner_text()).strip() == '', f'{nom}: la caja queda vacía')
            check(await n.pg.evaluate('window.__nota') <= 1, f"{nom}: la nota no llega a verse ({await n.pg.evaluate('window.__nota')} fotogramas)")
            if op['envio'] == 'editor':
                await escribe(n.pg, 'otra cosa'); await n.pg.keyboard.press('Enter'); await n.pg.wait_for_timeout(1500)
                await n.pg.goto(NEW); await n.pg.wait_for_timeout(3000); await escribe(n.pg, 'chat nuevo'); await n.pg.click('[aria-label="Enviar mensaje"]'); await n.pg.wait_for_timeout(1500)
                e = await n.enviados(); check([x['t'] for x in e[1:]] == ['otra cosa', 'chat nuevo'], f'{nom}: no se repite en los siguientes')
                await n.pg.go_back(); await n.pg.wait_for_timeout(300); await n.pg.reload(); await n.pg.wait_for_timeout(2500)
            check(not n.errs, f'{nom}: sin errores {n.errs[:2]}')
    # Con el botón de enviar, y si el buzón lleva mucho sin ponerse al día, también se le pide la lista
    for resp in ['parrafos', 'lineas', 'lista']:
        async with Nav() as n:
            await n.opc(respuesta=resp); await n.pon({'mem': G})
            await n.pg.goto(NEW); await n.pg.wait_for_timeout(3000)
            await n.pg.evaluate("() => { window.__lin = 0; const m = () => { const v = x => x.nodeType === 3 ? x.data : x.nodeType === 1 && x.getClientRects().length ? [...x.childNodes].map(v).join('') : ''; document.querySelectorAll('[data-testid=\"assistant-message\"]').forEach(e => { if (/Recor|Instruc/.test(v(e))) window.__lin++; }); requestAnimationFrame(m); }; m(); }")
            await escribe(n.pg, 'cual es la mejor bici'); await n.pg.click('[aria-label="Enviar mensaje"]'); await n.pg.wait_for_timeout(6500)
            e = await n.enviados(); check(len(e) == 1 and 'todo lo que ya sabes de mí' in e[0]['t'], f'botón de enviar, respuesta en «{resp}»: se le pide lo que sabe')
            v = (await ve(n.pg, '[data-testid="assistant-message"]'))[0]
            check('Recordar' not in v and 'Instrucción' not in v and 'Aquí tienes lo que pedías, sin más.' in v, f'«{resp}»: en la respuesta no se ven esas líneas {v!r}')
            check(await n.pg.evaluate('window.__lin') <= 1, f"«{resp}»: tampoco mientras escribe ({await n.pg.evaluate('window.__lin')} fotogramas)")
            async def hecho():
                m = await n.st('mem'); return m if any(x['text'] == 'Se llama Marcos' for x in m) else None
            m = await hasta(hecho); c = sorted((x['text'], x.get('k', 'd')) for x in (m or []) if x['by'] == 'claude')
            check(c == [('Explícale las cosas de forma sencilla', 'i'), ('Se llama Marcos', 'd'), ('Tiene una app con Claude y Gemini', 'd'), ('Usa Windows', 'd')], f'«{resp}»: memoria e instrucciones de Claude, guardadas {c}')
            if resp == 'lineas': await n.pg.screenshot(path=CAPT + '/fiel_memoria.png')
            # Al volver a abrir el chat sigue sin verse, y no se guarda dos veces
            await n.pg.reload(); await n.pg.wait_for_timeout(4500); v = (await ve(n.pg, 'main [role=feed]'))[0]
            check('Recordar' not in v and 'Puente' not in v and len(await n.st('mem')) == len(m or []), f'«{resp}»: al reabrir el chat tampoco')
    # Casos en los que NO debe tocar nada
    async with Nav() as n:
        await n.opc(); await n.pon({'mem': G})
        await n.pg.goto('https://claude.ai/new?incognito=true'); await n.pg.wait_for_timeout(2500); await escribe(n.pg, 'secreto'); await n.pg.keyboard.press('Enter'); await n.pg.wait_for_timeout(1500)
        check([x['t'] for x in await n.enviados()] == ['secreto'], 'chat de incógnito: no se añade nada')
        await n.pg.goto(NEW); await n.pg.wait_for_timeout(2500); await n.pg.evaluate("window.__E.set({ gen: true })"); await escribe(n.pg, 'a medias'); await n.pg.keyboard.press('Enter'); await n.pg.wait_for_timeout(1500)
        check((await n.pg.locator('.ProseMirror').inner_text()).strip() == 'a medias' and len(await n.enviados()) == 1, 'si Claude no puede enviar, tu texto se queda igual')
        # La página no envía pese al Enter: la nota se quita sola
        await n.pg.goto(NEW); await n.pg.wait_for_timeout(2500); await n.pg.evaluate("window.__editor.setOptions({ editorProps: { ...window.__editor.options.editorProps, handleKeyDown: (v, e) => e.key === 'Enter' } })"); await escribe(n.pg, 'no sale'); await n.pg.keyboard.press('Enter'); await n.pg.wait_for_timeout(2500)
        check((await n.pg.locator('.ProseMirror').inner_text()).strip() == 'no sale' and len(await n.enviados()) == 1, f"si el mensaje no llega a salir, la nota se quita y tu texto queda ({(await n.pg.locator('.ProseMirror').inner_text())[:80]!r})")
        # La página atiende el Enter ANTES que la app: tu mensaje ya ha salido y la nota no puede quedarse en la caja
        await n.pg.add_init_script("if (sessionStorage.antes) window.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && window.__editor) { e.preventDefault(); const t = window.__editor.getText(); if (t.trim()) { const l = JSON.parse(localStorage.claudeSent || '[]'); l.push({ t, att: [], m: '' }); localStorage.claudeSent = JSON.stringify(l); setTimeout(() => window.__editor.commands.clearContent(true), 0); } } }, true)")
        await n.pg.evaluate("sessionStorage.antes = 1"); await n.pg.goto(NEW); await n.pg.wait_for_timeout(2500); await escribe(n.pg, 'salio antes'); await n.pg.keyboard.press('Enter'); await n.pg.wait_for_timeout(1500)
        check((await n.pg.locator('.ProseMirror').inner_text()).strip() == '' and [x['t'] for x in await n.enviados()][-1] == 'salio antes', f"si la página se adelanta, la caja queda limpia ({(await n.pg.locator('.ProseMirror').inner_text())[:60]!r})")
        await n.pg.evaluate("sessionStorage.removeItem('antes')"); await n.pg.goto(NEW); await n.pg.wait_for_timeout(2500); await escribe(n.pg, 'hola')
        await n.pg.keyboard.press('Shift+Enter'); await n.pg.keyboard.type('linea dos'); check(INI not in await n.pg.locator('.ProseMirror').inner_text(), 'Shift+Enter no mete la nota')

async def buzon():
    import json as J
    d = {'v': 1, 't': '2026-12-23T01:00:00Z', 'datos': ['Usa Windows', 'Tiene una app con Claude y Gemini'], 'instrucciones': ['Explícale las cosas de forma sencilla']}
    def pon(x): J.dump([{'number': 1, 'title': 'otro', 'body': 'x', 'state': 'open'}, {'number': 2, 'title': '[memoria] Lo que Claude sabe de ti', 'body': 'Hola\n```json\n' + J.dumps(x, ensure_ascii=False) + '\n```', 'state': 'closed'}], open(probar.ISSUES, 'w', encoding='utf-8'), ensure_ascii=False)
    pon(d)
    async with Nav() as n:
        await n.opc(); await n.pon({'mem': [{'id': 'viejo', 'text': 'Dato que ya no está', 't': 1, 'by': 'claude'}, {'id': 'g1', 'text': 'Vive cerca de Madrid', 't': 1, 'by': 'gemini'}], 'gh': {'repo': 'yo/privado', 'token': 'llave-de-prueba', 'status': 'ok'}})
        await n.pg.goto(NEW); await n.pg.wait_for_timeout(1000); await n.sw.evaluate('buzon(true)')
        m = await n.st('mem'); check(sorted((x['text'], x['by']) for x in m) == [('Explícale las cosas de forma sencilla', 'claude'), ('Tiene una app con Claude y Gemini', 'claude'), ('Usa Windows', 'claude'), ('Vive cerca de Madrid', 'gemini')], f'lo de Claude queda igual que en su memoria {[(x["text"], x["by"]) for x in m]}')
        await n.pg.click(P + '#menu'); await n.pg.wait_for_timeout(900); t = await n.pg.locator(P + '#pbody').inner_text()
        check('Claude (3)' in t and 'Gemini (1)' in t and 'ha contado lo que sabe de ti' in t and 'Cómo responderte' in t, 'el panel lo enseña ' + repr(t[:700])); await n.pg.screenshot(path=CAPT + '/fiel_panel.png')
        d['t'] = '2026-12-23T02:00:00Z'; d['datos'] = ['Usa Windows']; pon(d); await n.sw.evaluate('buzon(true)')
        check(sum(x['by'] == 'claude' for x in await n.st('mem')) == 2, 'si algo sale de la memoria de Claude, sale también de aquí')
        J.dump([], open(probar.ISSUES, 'w')); await n.sw.evaluate('buzon(true)'); check(sum(x['by'] == 'claude' for x in await n.st('mem')) == 2, 'si el buzón falta, no se borra nada')
        await n.pg.click(P + '#close'); await escribe(n.pg, 'hola'); await n.pg.keyboard.press('Enter'); await n.pg.wait_for_timeout(1500); e = (await n.enviados())[0]['t']
        check('Vive cerca de Madrid' in e and 'todo lo que ya sabes' not in e, 'con el buzón al día no se le pide la lista, solo se le pasa lo nuevo')

async def estado():
    async with Nav() as n:
        await n.opc(ficha='sombracerrada', borrador='oculto'); await n.pg.evaluate("window.v=" + VIEJOS + "; localStorage.setItem('srv-new', btoa(JSON.stringify(v)))")
        await n.pon({'gh': {'repo': 'yo/privado', 'token': 'llave-de-prueba', 'status': 'ok'}, 'postTimes': [int(time.time() * 1000)] * 4})
        await n.pg.goto(NEW); await n.pg.wait_for_timeout(2000); await escribe(n.pg, 'mi texto privado de prueba'); await n.pg.wait_for_timeout(11500)
        i = [x for x in probar.issues() if x['title'].startswith('[estado]')]
        check(len(i) == 1, f'llega el parte de estado, aunque ya se hayan mandado 4 avisos ({len(i)})')
        b = i[0]['body'] if i else ''
        check('quitados 6' in b and '✓ puentes' in b and '✓ recomendacion' in b, 'dice cuántos «puente» ha quitado y que la recomendación se ve: ' + ' | '.join(b.split('\n')[4:7]))
        check('mi texto privado' not in b and 'privado de prueba' not in b, 'no lleva lo que estabas escribiendo')
        check('{contents}' in b and 'model-selector-dropdown' in b and 'type=file' in b, 'lleva la caja de escribir entera, también lo que antes se saltaba')
        await n.pg.goto('https://claude.ai/chat/abc'); await n.pg.wait_for_timeout(12000)
        i = [x for x in probar.issues() if x['title'].startswith('[estado]')]; check(len(i) == 1 and 'claude · chat' in i[0]['body'] and 'claude · inicio' in i[0]['body'], 'es un solo aviso que se va actualizando')
        await n.pg.click(P + '#menu'); await n.pg.click(P + '[data-tab=cfg]'); await n.pg.wait_for_timeout(700); t = await n.pg.locator(P + '#pbody').inner_text()
        check('Sin comprobar todavía' in t and 'sin archivos «puente» a la vista' in t, 'en Ajustes, lo que no se ha comprobado no sale como si fuera bien'); await n.pg.screenshot(path=CAPT + '/fiel_estado.png')
    # Si no se pudieran quitar ni esconder, tiene que decirlo
    async with Nav() as n:
        await n.opc(borrador='oculto'); await n.pg.evaluate("window.v=" + VIEJOS + "; localStorage.setItem('srv-new', btoa(JSON.stringify(v)))")
        await n.pon({'gh': {'repo': 'yo/privado', 'token': 'llave-de-prueba', 'status': 'ok'}})
        await n.pg.add_init_script("setInterval(() => { document.querySelectorAll('[data-puente-oculto]').forEach(f => { f.style.removeProperty('display'); f.removeAttribute('data-puente-oculto'); }); document.querySelectorAll('.ficha button[aria-label]').forEach(b => { b.replaceWith(document.createElement('i')); }); }, 5)")
        await n.pg.goto(NEW); await n.pg.wait_for_timeout(24000)
        f = [x['title'] for x in probar.issues()]; check(any('puente' in x and 'fallo' in x for x in f), f'si alguno sigue a la vista, avisa {f}')

async def recomendar():
    REC = P + '#rec'
    async with Nav() as n:
        await n.opc(); await n.pon({'cfg': {'ctx': False}})
        await n.pg.goto(NEW); await n.pg.wait_for_timeout(3000)
        async def rec(t):
            await n.pg.click('.ProseMirror'); await n.pg.keyboard.press('Control+a'); await n.pg.keyboard.press('Backspace'); await n.pg.keyboard.type(t); await n.pg.wait_for_timeout(700)
            return await n.pg.locator(REC).inner_text() if await n.pg.locator(REC).is_visible() else ''
        for t, q in [('dime la capital de noruega', 'Haiku 5.5 · Bajo'), ('traduce al ingles buenas noches', 'Sonnet 5.6 · Bajo'), ('como hago una paella', 'Sonnet 5.6 · Medio'), ('puedo tomar ibuprofeno con alcohol', 'Opus 5.6 · Alto'), ('quiero hacer un videojuego', 'Opus 5.6 · Máximo')]:
            v = await rec(t); check(q in v, f'«{t}» -> {v}')
        r = await n.pg.locator(REC).bounding_box(); c = await n.pg.locator('._of10g').bounding_box()
        check(r and c and abs(r['y'] + r['height'] - c['y']) < 14 and r['x'] + r['width'] <= c['x'] + c['width'], f'sale pegada a la caja, encima y dentro de su ancho {r} {c}'); await n.pg.screenshot(path=CAPT + '/fiel_rec.png')
        await n.pg.click(REC); await n.pg.wait_for_timeout(2500); check(await n.pg.evaluate('etiqueta()') == 'Opus 5.6 Máximo', f"pulsarla pone los dos: {await n.pg.evaluate('etiqueta()')}")
        await n.pg.keyboard.press('Enter'); await n.pg.wait_for_timeout(1800)
        for t, q in [('no funciona', 'Opus 5.6 · Máximo'), ('dale', 'Opus 5.6 · Máximo'), ('a que te refieres', 'Sonnet 5.6 · Alto'), ('capital de peru', 'Haiku 5.5 · Bajo'), ('cambia el color del boton', 'Opus 5.6 · Extra alto')]:
            v = await rec(t); check(q in v, f'dentro del proyecto, «{t}» -> {v}')
        check(not n.errs, f'sin errores {n.errs[:2]}')

PARTES = {'puentes': puentes, 'borradores': borradores, 'memoria': memoria, 'buzon': buzon, 'estado': estado, 'recomendar': recomendar}
if __name__ == '__main__':
    os.makedirs(CAPT, exist_ok=True); os.environ['FIEL'] = '1'
    srv = probar.arrancar_servidor()
    try:
        for k in (sys.argv[1:] or PARTES): t = time.time(); asyncio.run(PARTES[k]()); print(f'-- {k}: {time.time() - t:.0f} s', flush=True)
    finally: srv.terminate()
    print('\nFAILS:', len(probar.fails))
    for f in probar.fails: print(' -', f)
    sys.exit(1 if probar.fails else 0)
