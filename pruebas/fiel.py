# Pruebas con la réplica fiel de Claude (React + el editor TipTap/ProseMirror de verdad).
# Uso:  python3 -I pruebas/fiel.py [parte]     partes: puentes, borradores, memoria, buzon, estado, original, ias, viejos, info, planes, menuplan
# La réplica se hace con pruebas/fiel/claude.jsx; ver ahí las opciones. Termina con «FAILS: 0».
import asyncio, json, os, sys, tempfile, shutil, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import probar, mirar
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
    # Si contesta sin contar lo que sabe, no se da por hecho: queda apuntado y se le vuelve a pedir
    async with Nav() as n:
        await n.opc(); await n.pon({'mem': G, 'gh': {'repo': 'yo/privado', 'token': 'llave-de-prueba', 'status': 'ok'}}); await n.pg.add_init_script("window.__sabe = ['']")
        await n.pg.goto(NEW); await n.pg.wait_for_timeout(3000); await escribe(n.pg, 'hola'); await n.pg.keyboard.press('Enter')
        async def dicho():
            return next((x['body'] for x in probar.issues() if x['title'].startswith('[estado]') and 'sin contar lo que sabe' in x['body']), None)
        b = await hasta(dicho, 20); check(bool(b), 'si contesta sin contar lo que sabe, el parte lo dice')
        s = await n.st('sabe'); check(not s['claude']['lista'], 'y se le vuelve a pedir en el siguiente chat nuevo')
    # «Recordar: nada» sí es una respuesta: no se le vuelve a pedir y no es un fallo
    async with Nav() as n:
        await n.opc(); await n.pon({'mem': G, 'gh': {'repo': 'yo/privado', 'token': 'llave-de-prueba', 'status': 'ok'}}); await n.pg.add_init_script("window.__sabe = ['Recordar: nada']")
        await n.pg.goto(NEW); await n.pg.wait_for_timeout(3000); await escribe(n.pg, 'hola'); await n.pg.keyboard.press('Enter')
        async def dicho():
            return next((x['body'] for x in probar.issues() if x['title'].startswith('[estado]') and 'no sabe nada más' in x['body']), None)
        b = await hasta(dicho, 20); s = await n.st('sabe'); v = (await ve(n.pg, '[data-testid="assistant-message"]'))[0]
        check(bool(b) and s['claude']['lista'] and '✗' not in b.split('<details>')[0] and 'Recordar' not in v, 'si dice que no sabe nada más, vale como respuesta y no se ve')
        check(not [x for x in await n.st('mem') if x['by'] == 'claude' and 'nada' in x['text']], 'y «nada» no se guarda como un dato')
    # Una página que no para de moverse (en la 2.7 no se leía nunca lo que contaba Gemini)
    async with Nav() as n:
        await n.pg.add_init_script("addEventListener('DOMContentLoaded', () => setInterval(() => { let s = document.getElementById('tic'); if (!s) { s = document.createElement('i'); s.id = 'tic'; document.body.append(s); } s.textContent = String(Date.now()); }, 300))")
        await n.pon({'mem': G[2:]}); await n.pg.goto('https://gemini.google.com/app'); await n.pg.wait_for_timeout(3500); await n.pg.click('.ql-editor'); await n.pg.keyboard.type('hola'); await n.pg.keyboard.press('Enter')
        async def leido():
            m = [x['text'] for x in await n.st('mem') if x['by'] == 'gemini']; return m if len(m) >= 3 else None
        t = time.time(); m = await hasta(leido, 20); check(bool(m), f'página en movimiento: lo que cuenta Gemini se lee igual, en {time.time() - t:.0f} s {m}')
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
        # La revisión diaria: se ve cuándo pasó, y si se para, también
        for t, que, quiero in [(None, '', 'Todavía no ha pasado'), (time.time() - 3600, 'Todo bien, nada que arreglar.', 'Todo bien, nada que arreglar.'), (time.time() - 5 * 86400, 'x', 'la tarea se ha parado')]:
            l = [x for x in probar.issues() if x['title'] != '[tarea] Revisión diaria']
            if t: l.append({'number': 7, 'title': '[tarea] Revisión diaria', 'state': 'closed', 'body': 'Hola\n```json\n' + J.dumps({'t': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(t)), 'que': que}) + '\n```'})
            J.dump(l, open(probar.ISSUES, 'w', encoding='utf-8'), ensure_ascii=False); await n.sw.evaluate('buzon(true)'); await n.pg.click(P + '[data-tab=mem]'); await n.pg.click(P + '[data-tab=cfg]'); await n.pg.wait_for_timeout(500)
            v = await n.pg.locator(P + '#rev').inner_text(); check(quiero in v, f'revisión diaria: {v!r}')
            check(await n.pg.locator(P + '#wdot').is_visible() == (que == 'x'), 'el punto naranja de ☰ sale solo si se ha parado')
            if que == 'x': await n.pg.screenshot(path=CAPT + '/fiel_revision.png')
        await n.pg.click(P + '[data-tab=mem]')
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
        check('quitados 6' in b and '✓ puentes' in b and 'Panel de IAs: datos del' in b and 'recomendacion' not in b, 'dice cuántos «puente» ha quitado y de cuándo son los datos del panel: ' + ' | '.join(b.split('\n')[4:8]))
        check('mi texto privado' not in b and 'privado de prueba' not in b, 'no lleva lo que estabas escribiendo')
        h, s = mirar.revisar([{**x, 'state': x.get('state', 'open'), 'updated_at': '2026-12-23T00:00:00Z'} for x in i], VER, time.strftime('%Y-%m-%d')); check(len(h) == 1 and 'buzón' in h[0] and VER in s[0], f'mirar.py entiende el parte de la app {h} {s[:1]}')
        check('{contents}' in b and 'model-selector-dropdown' in b and 'type=file' in b, 'lleva la caja de escribir entera, también lo que antes se saltaba')
        await n.pg.goto('https://claude.ai/chat/abc'); await n.pg.wait_for_timeout(12000)
        i = [x for x in probar.issues() if x['title'].startswith('[estado]')]; check(len(i) == 1 and 'claude · chat' in i[0]['body'] and 'claude · inicio' in i[0]['body'], 'es un solo aviso que se va actualizando')
        await n.pg.click(P + '#menu'); await n.pg.click(P + '[data-tab=cfg]'); await n.pg.wait_for_timeout(700); t = await n.pg.locator(P + '#pbody').inner_text()
        check('Sin comprobar todavía' in t and 'sin archivos «puente» a la vista' in t, 'en Ajustes, lo que no se ha comprobado no sale como si fuera bien'); await n.pg.screenshot(path=CAPT + '/fiel_estado.png')
        await n.pg.click(P + '#close')
    # Si no se pudieran quitar ni esconder, tiene que decirlo
    async with Nav() as n:
        await n.opc(borrador='oculto'); await n.pg.evaluate("window.v=" + VIEJOS + "; localStorage.setItem('srv-new', btoa(JSON.stringify(v)))")
        await n.pon({'gh': {'repo': 'yo/privado', 'token': 'llave-de-prueba', 'status': 'ok'}})
        await n.pg.add_init_script("setInterval(() => { document.querySelectorAll('[data-puente-oculto]').forEach(f => { f.style.removeProperty('display'); f.removeAttribute('data-puente-oculto'); }); document.querySelectorAll('.ficha button[aria-label]').forEach(b => { b.replaceWith(document.createElement('i')); }); }, 5)")
        await n.pg.goto(NEW); await n.pg.wait_for_timeout(24000)
        f = [x['title'] for x in probar.issues()]; check(any('puente' in x and 'fallo' in x for x in f), f'si alguno sigue a la vista, avisa {f}')

VER = json.load(open(os.path.join(EXT, 'manifest.json'), encoding='utf-8'))['version']
TODOS = ['Opus 5.6', 'Opus 5.5', 'Opus 3', 'Sonnet 5.6', 'Haiku 5.5', 'Fable 5.2']
async def abre(n, op, desde='Haiku 5.5', lista=TODOS, ver=VER, url='https://claude.ai/chat/abc'):
    # La lista ya leída, para que cada caso pruebe solo el cambio
    if os.path.exists(probar.ISSUES): os.remove(probar.ISSUES)
    await n.opc(**op); await n.pg.evaluate("m => localStorage.setItem('fmod', JSON.stringify({ m, e: 'Medio' }))", desde)
    await n.pon({'cfg': {'ctx': False}, 'gh': {'repo': 'yo/privado', 'token': 'llave-de-prueba', 'status': 'ok'}, 'menuModelos': {'modelos': lista, 'niveles': {}, 't': int(time.time() * 1000), 'ver': ver, 'foto': ''}})
    await n.pg.goto(url); await n.pg.wait_for_timeout(3000)
async def original():
    # El modelo y el esfuerzo se cambian con el menú de Claude: la app no pone nada encima ni lo abre por su cuenta
    async with Nav() as n:
        await n.ctx.add_init_script("window.__menus = 0; new MutationObserver(() => { if (document.querySelector('[role=menu]')) window.__menus++; }).observe(document, { childList: true, subtree: true });")
        await abre(n, {}, ver='2.7.0'); await n.pg.wait_for_timeout(4000)
        check(await n.pg.evaluate('window.__menus') == 0, 'la app no abre el menú de Claude por su cuenta')
        await n.pg.click('[data-testid="model-selector-dropdown"]'); await n.pg.wait_for_timeout(600); m = n.pg.locator('[role=menu]').first
        check(await m.is_visible() and await m.evaluate('e => getComputedStyle(e).opacity') == '1' and not await n.pg.locator(P + '#sel').count(), 'al pulsar el modelo sale el menú de Claude, a la vista, y nada de la app')
        await n.pg.keyboard.press('Escape'); await n.pg.click(P + '#menu'); await n.pg.click(P + '[data-tab=cfg]'); await n.pg.wait_for_timeout(500)
        check('Cuando se acaba el uso' in (t := await n.pg.locator(P + '#panel').inner_text()) and 'Selector' not in t and not n.errs, f'ni rastro en los ajustes {n.errs[:2]}'); await n.pg.screenshot(path=CAPT + '/fiel_original.png')

VIEJO_G = "localStorage.setItem('conv:/app/g124', JSON.stringify([['u', 'Hola, gracias por la ruta'], ['a', 'De nada.'], ['u', 'Otra pregunta'], ['a', 'Dime.']]))"
async def viejos():
    # Lo que Claude no sabe va con el próximo mensaje, también en un chat ya empezado. Antes solo iba en los nuevos
    ahora = int(time.time() * 1000); al = lambda q: {'ids': [], 'instr': '', 'lista': q}
    M = [{'id': f'g{i}', 'text': x, 't': 1, 'by': 'gemini'} for i, x in enumerate(['Vive cerca de Madrid', 'Estudia informática', 'Le gusta la escalada'])] + [{'id': 'c1', 'text': 'Usa Windows', 't': 1, 'by': 'claude'}]
    for op in [dict(envio='editor', burbuja='varios'), dict(envio='estado', burbuja='uno')]:
        nom = f"chat ya empezado, envío «{op['envio']}»"
        async with Nav() as n:
            await n.opc(**op); await n.pon({'mem': M, 'sabe': {'claude': al(1), 'gemini': al(ahora)}, 'gh': {'repo': 'yo/privado', 'token': 'llave-de-prueba', 'status': 'ok'}})
            await n.pg.goto('https://claude.ai/chat/abc'); await n.pg.wait_for_timeout(3500)
            await n.pg.evaluate("() => { window.__nota = 0; const m = () => { const v = x => x.nodeType === 3 ? x.data : x.nodeType === 1 && x.getClientRects().length && !x.classList.contains('_of10i') ? [...x.childNodes].map(v).join('') : ''; if (/Puente|Nota de mi app/.test(v(document.body))) window.__nota++; requestAnimationFrame(m); }; m(); }")
            await escribe(n.pg, 'y el domingo que hago'); await n.pg.keyboard.press('Enter'); await n.pg.wait_for_timeout(3000)
            e = await n.enviados(); t = e[0]['t'] if e else ''
            check(len(e) == 1 and t.startswith('y el domingo que hago') and all(x in t for x in ['Madrid', 'informática', 'escalada']) and 'Usa Windows' not in t and 'todo lo que ya sabes' not in t, f'{nom}: va con tu mensaje lo que Claude no sabe, y nada más')
            m = await ve(n.pg, 'main [role=feed]'); check('Puente' not in m[0] and 'Madrid' not in m[0] and 'y el domingo que hago' in m[0] and await n.pg.evaluate('window.__nota') <= 1, f"{nom}: no se ve ({await n.pg.evaluate('window.__nota')} fotogramas)")
            async def sabido():
                s = await n.st('sabe'); return s if len(s['claude']['ids']) == 3 else None
            check(bool(await hasta(sabido)), f'{nom}: queda apuntado que ya lo sabe')
            async def dicho():
                return next((x['body'] for x in probar.issues() if x['title'].startswith('[estado]') and 'Notas puestas 1, confirmadas 1' in x['body'] and '✓ nota' in x['body']), None)
            check(bool(await hasta(dicho, 8)), f'{nom}: el parte lo confirma enseguida')
            await n.pg.wait_for_timeout(1500); await escribe(n.pg, 'vale'); await n.pg.keyboard.press('Enter'); await n.pg.wait_for_timeout(2500); e = await n.enviados()
            check(len(e) == 2 and e[1]['t'] == 'vale', f'{nom}: el siguiente mensaje va limpio ({e[-1]["t"][:60]!r})')
            # Llega algo nuevo de Gemini mientras el chat está abierto
            await n.pon({'mem': M + [{'id': 'g9', 'text': 'Tiene un perro que se llama Toby', 't': ahora, 'by': 'gemini'}]}); await n.pg.wait_for_timeout(500)
            await escribe(n.pg, 'otra cosa'); await n.pg.click('[aria-label="Enviar mensaje"]'); await n.pg.wait_for_timeout(2500); t = (await n.enviados())[-1]['t']
            check(t.startswith('otra cosa') and 'Toby' in t and 'Madrid' not in t, f'{nom}: si hay algo nuevo, va solo eso')
            await n.pg.reload(); await n.pg.wait_for_timeout(3500); m = await ve(n.pg, 'main [role=feed]'); check('Toby' not in m[0] and 'Puente' not in m[0], f'{nom}: al reabrirlo sigue sin verse')
            check(not n.errs, f'{nom}: sin errores {n.errs[:2]}')
    # Donde no debe ir
    async with Nav() as n:
        await n.opc(); await n.pon({'mem': M, 'sabe': {'claude': al(ahora), 'gemini': al(ahora)}})
        await n.pg.goto('https://claude.ai/chat/abc'); await n.pg.wait_for_timeout(3000)
        await escribe(n.pg, '/model sonnet'); await n.pg.keyboard.press('Enter'); await n.pg.wait_for_timeout(2000)
        check([x['t'] for x in await n.enviados()] == ['/model sonnet'], 'las órdenes que empiezan por / van tal cual')
        await escribe(n.pg, 'hola'); await n.pg.keyboard.press('Enter'); await n.pg.wait_for_timeout(2500); check('Madrid' in (await n.enviados())[-1]['t'], 'y la nota espera al siguiente mensaje')
        await n.pon({'sabe': {'claude': al(ahora), 'gemini': al(ahora)}}); await n.pg.goto('https://claude.ai/new?incognito=true'); await n.pg.wait_for_timeout(2500)
        await escribe(n.pg, 'secreto'); await n.pg.keyboard.press('Enter'); await n.pg.wait_for_timeout(2500); await escribe(n.pg, 'otro secreto'); await n.pg.keyboard.press('Enter'); await n.pg.wait_for_timeout(2500)
        check([x['t'] for x in await n.enviados()][-2:] == ['secreto', 'otro secreto'] and '/chat/' in n.pg.url and 'incognito' not in n.pg.url, 'incógnito: tampoco en los mensajes siguientes, aunque la dirección ya no lo diga')
        await n.pg.reload(); await n.pg.wait_for_timeout(3000); await escribe(n.pg, 'y otro'); await n.pg.keyboard.press('Enter'); await n.pg.wait_for_timeout(2000); check((await n.enviados())[-1]['t'] == 'y otro', 'ni al recargar la página')
        await n.pg.goto('https://claude.ai/project/p1'); await n.pg.wait_for_timeout(2500)
        if await n.pg.locator('.ProseMirror').count():
            await escribe(n.pg, 'en un proyecto'); await n.pg.keyboard.press('Enter'); await n.pg.wait_for_timeout(2000); check((await n.enviados())[-1]['t'] == 'en un proyecto', 'en un proyecto no: su memoria puede ir aparte')
    # Un menú recién abierto frena la nota; uno que está siempre puesto es parte de la página
    async with Nav() as n:
        await n.opc(); await n.pon({'mem': M, 'sabe': {'claude': al(ahora), 'gemini': al(ahora)}, 'gh': {'repo': 'yo/privado', 'token': 'llave-de-prueba', 'status': 'ok'}})
        await n.pg.goto('https://claude.ai/chat/abc'); await n.pg.wait_for_timeout(3000)
        await n.pg.evaluate("(() => { const m = document.createElement('div'); m.setAttribute('role', 'listbox'); m.style.cssText = 'position:fixed;top:90px;right:9px;width:90px;height:50px'; m.textContent = 'x'; document.body.append(m); })()")
        await escribe(n.pg, 'con menu'); await n.pg.keyboard.press('Enter'); await n.pg.wait_for_timeout(1500); check((await n.enviados())[-1]['t'] == 'con menu', 'con un menú recién abierto, la nota espera')
        await n.pg.wait_for_timeout(21000); await escribe(n.pg, 'ya es parte de la pagina'); await n.pg.keyboard.press('Enter'); await n.pg.wait_for_timeout(2000); check('Madrid' in (await n.enviados())[-1]['t'], 'si lleva ahí mucho rato, es parte de la página y la nota va')
    # Si con la nota no se pudiera enviar, tu siguiente Enter va sin ella: nunca te deja sin poder escribir
    async with Nav() as n:
        await n.opc(); await n.pon({'mem': M, 'sabe': {'claude': al(ahora), 'gemini': al(ahora)}, 'gh': {'repo': 'yo/privado', 'token': 'llave-de-prueba', 'status': 'ok'}})
        await n.pg.goto('https://claude.ai/chat/abc'); await n.pg.wait_for_timeout(3000)
        await n.pg.evaluate("window.__editor.setOptions({ editorProps: { ...window.__editor.options.editorProps, handleKeyDown: (v, e) => e.key === 'Enter' && v.state.doc.textContent.length > 200 } })")
        await escribe(n.pg, 'mensaje normal'); await n.pg.keyboard.press('Enter'); await n.pg.wait_for_timeout(11500)
        check((await n.pg.locator('.ProseMirror').inner_text()).strip() == 'mensaje normal' and not await n.enviados(), 'no sale con la nota: tu texto sigue en la caja, limpio')
        await n.pg.keyboard.press('Enter'); await n.pg.wait_for_timeout(1500); check([x['t'] for x in await n.enviados()] == ['mensaje normal'], 'el segundo Enter lo envía sin la nota')
        async def queja(): return next((x for x in probar.issues() if 'pasarle a Claude' in x['title'] or 'sin ella sí' in x['body']), None)
        check(bool(await hasta(queja, 10)), 'y queda avisado que la culpa era de la nota')
    # Gemini: en un chat ya empezado también se le cuenta, y se le pide lo que sabe
    async with Nav() as n:
        await n.pon({'mem': M[3:], 'instr': 'Háblame de tú'})
        await n.pg.goto('https://gemini.google.com/app/g124'); await n.pg.evaluate(VIEJO_G); await n.pg.reload(); await n.pg.wait_for_timeout(3500); G = "JSON.parse(localStorage.getItem('gemSent') || '[]')"
        await n.pg.click('.ql-editor'); await n.pg.keyboard.type('gracias'); await n.pg.keyboard.press('Enter')
        async def contado():
            m = [x['text'] for x in await n.st('mem') if x['by'] == 'gemini']; return m if 'Se llama Marcos' in m else None
        m = await hasta(contado, 20); e = await n.pg.evaluate(G); check(len(e) == 1 and e[0].startswith('gracias') and 'Usa Windows' in e[0] and 'Háblame de tú' in e[0], 'Gemini, chat ya empezado: tu mensaje lleva lo que sabe Claude'); check(bool(m), f'y cuenta lo que sabe de ti {m}')
        s = await n.st('sabe'); check('/app/g124' in s['gemini']['chats'] and s['gemini']['lista'] > 0, 'queda apuntado en qué chat')
        await n.pg.click('.ql-editor'); await n.pg.keyboard.type('nada mas'); await n.pg.keyboard.press('Enter'); await n.pg.wait_for_timeout(1500); e = await n.pg.evaluate(G); check(e[-1] == 'nada mas' and len(e) == 2, f'el siguiente va limpio {e[-1][:50]!r}')
        await n.pon({'mem': (await n.st('mem')) + [{'id': 'c8', 'text': 'Se ha comprado una moto', 't': int(time.time() * 1000) + 5, 'by': 'claude'}]}); await n.pg.wait_for_timeout(500)
        await n.pg.click('.ql-editor'); await n.pg.keyboard.type('una duda'); await n.pg.keyboard.press('Enter'); await n.pg.wait_for_timeout(2500); e = await n.pg.evaluate(G); check(len(e) == 3 and 'moto' in e[-1] and 'Usa Windows' not in e[-1], 'y si Claude aprende algo, va solo eso')
        v = await ve(n.pg, 'infinite-scroller'); check('Puente' not in v[0] and 'Recordar' not in v[0] and 'una duda' in v[0], 'sin que se vea nada')
        # Con una mención en la caja no se rehace tu mensaje
        await n.pg.evaluate("document.querySelector('.ql-editor').innerHTML = '<p>mira <span contenteditable=\"false\" class=\"mention\">@Gmail</span> porfa</p>'"); await n.pon({'mem': (await n.st('mem')) + [{'id': 'c9', 'text': 'Habla francés', 't': int(time.time() * 1000) + 5, 'by': 'claude'}]}); await n.pg.wait_for_timeout(500)
        await n.pg.evaluate("window.__men = 0; new MutationObserver(l => l.forEach(m => m.removedNodes.forEach(x => { if (x.nodeType === 1 && (x.matches('.mention') || x.querySelector('.mention'))) window.__men++; }))).observe(document.querySelector('.ql-editor'), { childList: true, subtree: true })")
        await n.pg.evaluate("(() => { const e = document.querySelector('.ql-editor'); e.focus(); const r = document.createRange(); r.selectNodeContents(e); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); window.__envia = e.innerText; })()"); await n.pg.keyboard.press('Enter'); await n.pg.wait_for_timeout(1200); e = await n.pg.evaluate(G)
        check(len(e) == 4 and '@Gmail' in e[-1] and 'francés' in e[-1], f'con una mención en la caja, se conserva y la nota va detrás {e[-1][:40]!r}')
        check(not n.errs, f'Gemini: sin errores {n.errs[:2]}')
    # Dos mensajes seguidos: no se le pide la lista dos veces, y lo que contesta al primero se lee igual
    async with Nav() as n:
        await n.pon({'mem': M[3:]}); await n.pg.goto('https://gemini.google.com/app'); await n.pg.wait_for_timeout(3500); G = "JSON.parse(localStorage.getItem('gemSent') || '[]')"
        await n.pg.click('.ql-editor'); await n.pg.keyboard.type('primera'); await n.pg.keyboard.press('Enter'); await n.pg.wait_for_timeout(1700); await n.pg.click('.ql-editor'); await n.pg.keyboard.type('segunda'); await n.pg.keyboard.press('Enter')
        async def contado2():
            m = [x['text'] for x in await n.st('mem') if x['by'] == 'gemini']; return m if 'Se llama Marcos' in m else None
        m = await hasta(contado2, 20); e = await n.pg.evaluate(G); check(len(e) == 2 and 'todo lo que ya sabes' in e[0] and e[1] == 'segunda' and bool(m), f'dos mensajes seguidos a Gemini: el segundo va limpio y la lista se lee {[x[:30] for x in e]}')
    # Mientras Gemini responde, su botón de enviar es el de parar: ahí no se toca nada
    async with Nav() as n:
        await n.pon({'mem': M[3:], 'sabe': {'claude': al(ahora), 'gemini': al(ahora)}}); await n.pg.goto('https://gemini.google.com/app/g124'); await n.pg.evaluate(VIEJO_G); await n.pg.reload(); await n.pg.wait_for_timeout(3000)
        await n.pg.evaluate("(() => { const b = document.querySelector('.send-button'); b.setAttribute('aria-label', 'Stop response'); window.__para = 0; b.onclick = () => window.__para++; })()")
        await n.pg.evaluate("document.querySelector('.ql-editor').addEventListener('keydown', e => { if (e.key === 'Enter') e.stopImmediatePropagation(); }, true)")
        await n.pg.click('.ql-editor'); await n.pg.keyboard.type('espera'); await n.pg.keyboard.press('Enter'); await n.pg.wait_for_timeout(3500)
        check(await n.pg.evaluate('window.__para') == 0 and INI not in await n.pg.locator('.ql-editor').inner_text(), 'Gemini respondiendo: ni se para la respuesta ni se añade nada')

async def guia(pg, k):
    # Abre «Guía IAs» por la pestaña k
    if not await pg.locator(P + '#ias').is_visible(): await pg.click(P + '#iasb')
    if k in ('tuyas', 'otras'): await pg.click(P + '#iast [data-parte=plan]'); await pg.click(P + f'#plant [data-parte={k}]')
    elif k == 'plan': await pg.click(P + '#iast [data-parte=plan]')
    else: await pg.click(P + f'#iast [data-parte={k}]')

async def info():
    async with Nav() as n:
        ahora = int(time.time() * 1000); al = {'ids': [], 'instr': '', 'lista': ahora}
        await n.opc(); await n.pon({'mem': [{'id': 'g1', 'text': 'Vive cerca de Madrid', 't': 1, 'by': 'gemini'}, {'id': 'c1', 'text': 'Usa Windows', 't': 1, 'by': 'claude'}], 'sabe': {'claude': al, 'gemini': al}, 'tarea': {'n': 1, 't': ahora - 36e5, 'que': 'Todo bien.'}, 'update': {'version': VER, 'notas': 'Prueba de novedades.', 'checked': ahora}})
        await n.pg.goto(NEW); await n.pg.wait_for_timeout(3500); I = P + '#info'; cuerpo = n.pg.locator(P + '#infoc')
        await n.pg.click(P + '#infob'); await n.pg.wait_for_timeout(300); t = await cuerpo.inner_text()
        check(await n.pg.locator(I).is_visible() and all(k in t for k in ['Dónde están tus datos', 'Lo que hay en ☰', 'Los botones de la barra', 'Lo que hace sola', 'Lo que no hace nunca', 'Si algo va mal', 'Prueba de novedades']), 'el botón «Info» abre el panel de la app')
        check(f'la {VER}' in t and 'Claude ha contado una cosa de ti y Gemini, una cosa' in t and 'le falta una por saber' in t and ('Claude revisó la app hoy' in t or 'Claude revisó la app ayer' in t), 'cuenta cómo está todo de verdad'); await n.pg.screenshot(path=CAPT + '/fiel_info.png')
        await n.pg.keyboard.type('zzz'); check(not (await n.pg.locator('.ProseMirror').inner_text()).strip(), 'con el panel abierto, las teclas no van al chat')
        await n.pg.keyboard.press('Escape'); check(not await n.pg.locator(I).is_visible() and await n.pg.evaluate("document.activeElement.classList.contains('ProseMirror')"), 'Esc lo cierra y vuelves a la caja')
        await n.pg.click(P + '#infob'); await n.pg.click(P + '#iasb'); check(not await n.pg.locator(I).is_visible() and await n.pg.locator(P + '#ias').is_visible(), 'solo hay un panel abierto a la vez (IAs)')
        await n.pg.click(P + '#iasx'); await n.pg.click(P + '#infob'); await n.pg.click(I + ' >> [data-ir=mem]'); check(await n.pg.locator(P + '#panel').is_visible() and not await n.pg.locator(I).is_visible() and 'Vive cerca de Madrid' in await n.pg.locator(P + '#pbody').inner_text(), '«Ver lo que saben de mí» lleva a la memoria')
        await n.pg.click(P + '#infob'); check(await n.pg.locator(I).is_visible() and not await n.pg.locator(P + '#panel').is_visible(), 'y al revés'); await n.pg.click(I + ' >> [data-ir=cfg]'); check('Revisión diaria' in await n.pg.locator(P + '#pbody').inner_text() and await n.pg.locator(P + '#tabs .tb.on').inner_text() == 'Ajustes', '«Ir a Ajustes» también'); await n.pg.click(P + '#close')
        for w in (1300, 700, 500, 390):
            await n.pg.set_viewport_size({'width': w, 'height': 700}); await n.pg.click(P + '#infob'); m = await cuerpo.evaluate("e => [e.scrollWidth <= e.clientWidth, [...e.querySelectorAll('h4, b, p, dt, dd, li, span')].every(x => { const r = x.getBoundingClientRect(); return !r.width || (r.left >= 0 && r.right <= innerWidth) })]"); await n.pg.click(P + '#infox')
            b = await n.pg.locator(P + '#bar').evaluate('e => { const r = e.getBoundingClientRect(); return [r.left >= 0, r.right <= innerWidth] }'); check(all(m) and all(b), f'ancho {w}: nada se sale, ni la barra {m} {b}')
        await n.pg.set_viewport_size({'width': 1300, 'height': 820})
        # Con algo roto lo dice
        await n.pg.evaluate("document.querySelectorAll('.x').length"); await n.pon({'salud': {'claude': {'ver': VER, 't': ahora, 'checks': {'send': {'st': 'fallo', 'como': 'x'}}}}}); await n.pg.reload(); await n.pg.wait_for_timeout(3000); await n.pg.click(P + '#infob'); t = await cuerpo.inner_text(); check('algo no va: botón de enviar' in t, 'si algo falla, lo dice')
        g = await n.ctx.new_page(); await g.goto('https://gemini.google.com/app'); await g.wait_for_timeout(3500); await g.click(P + '#infob'); await g.wait_for_timeout(300); check('En Gemini funciona' in await g.locator(P + '#infoc').inner_text(), 'también se abre en Gemini')
        check(not n.errs, f'sin errores {n.errs[:2]}')

async def plugins():
    # Pestaña «Plugins» de «Guía IAs»: guía de lo que se le puede añadir a cada IA
    async with Nav() as n:
        await n.opc(); await n.pon({'planes': {'claude': {'p': 'pro', 'de': 'pagina', 't': int(time.time() * 1000)}}})
        await n.pg.goto(NEW); await n.pg.wait_for_timeout(3500); G = P + '#plug'; cuerpo = n.pg.locator(P + '#plugc')
        await guia(n.pg, 'plug'); await n.pg.wait_for_timeout(300); t = await cuerpo.inner_text()
        check(await n.pg.locator(G).is_visible() and 'Un plugin es algo que le añades' in t and 'Apps conectadas' in t and 'Conectores' in t, 'la pestaña «Plugins» abre la guía'); await n.pg.screenshot(path=CAPT + '/fiel_plugins_que.png')
        for k, dice in (('claude', 'Claude in Chrome'), ('gemini', 'Google Workspace'), ('consejo', 'Para que te vaya bien')):
            await n.pg.click(P + f'#plugt [data-parte={k}]'); await n.pg.wait_for_timeout(250); t = await cuerpo.inner_text()
            check(dice in t and await n.pg.locator(P + f'#plugt [data-parte={k}]').get_attribute('class') == 'f on', f'pestaña «{k}»'); await n.pg.screenshot(path=CAPT + f'/fiel_plugins_{k}.png')
        await n.pg.click(P + '#plugt [data-parte=claude]'); t = await cuerpo.inner_text()
        check('no entra en tu plan' not in t and t.count('planes de pago') == 2, 'con Pro no dice que falte nada')
        await n.pg.click(P + '#plugc >> [data-parte=gemini]'); check('Gems' in await cuerpo.inner_text(), '«Ver lo de Gemini» lleva a su parte')
        await n.pg.keyboard.type('zzz'); check(not (await n.pg.locator('.ProseMirror').inner_text()).strip(), 'con la guía abierta, las teclas no van al chat')
        await n.pg.keyboard.press('Escape'); check(not await n.pg.locator(G).is_visible() and await n.pg.evaluate("document.activeElement.classList.contains('ProseMirror')"), 'Esc la cierra y vuelves a la caja')
        await guia(n.pg, 'plug'); await n.pg.click(P + '#infob'); check(not await n.pg.locator(G).is_visible() and await n.pg.locator(P + '#info').is_visible(), 'con Info también'); await n.pg.click(P + '#infox')
        await guia(n.pg, 'plug'); await n.pg.click(P + '#menu'); check(not await n.pg.locator(G).is_visible() and await n.pg.locator(P + '#panel').is_visible(), 'y con ☰'); await n.pg.click(P + '#close')
        await guia(n.pg, 'plug'); await n.pg.click(P + '#iasx'); check(not await n.pg.locator(G).is_visible() and await n.pg.locator(P + '#iasb').get_attribute('aria-expanded') == 'false', 'la × la cierra')
        for w in (1300, 700, 500, 390):
            await n.pg.set_viewport_size({'width': w, 'height': 700}); await guia(n.pg, 'plug'); ok = True
            for k in ('que', 'claude', 'gemini', 'consejo'):
                await n.pg.click(P + f'#plugt [data-parte={k}]'); await n.pg.wait_for_timeout(150)
                m = await cuerpo.evaluate("e => [e.scrollWidth <= e.clientWidth, [...e.querySelectorAll('h3, h4, b, p, span, li, button')].every(x => { const r = x.getBoundingClientRect(); return !r.width || (r.left >= 0 && r.right <= innerWidth + 1) })]"); ok = ok and all(m)
                if w == 390: await n.pg.screenshot(path=CAPT + f'/fiel_plugins_{k}_390.png')
            b = await n.pg.locator(P + '#bar').evaluate('e => { const r = e.getBoundingClientRect(); return [r.left >= 0, r.right <= innerWidth] }')
            check(ok and all(b), f'ancho {w}: en ninguna pestaña se sale nada, ni la barra {b}'); await n.pg.click(P + '#iasx')
        await n.pg.set_viewport_size({'width': 1300, 'height': 820})
        await guia(n.pg, 'plug'); await n.pg.click(P + '#plugt [data-parte=claude]'); await n.pg.click(P + '#plugc >> [data-ir="https://claude.ai/plugins"]'); await n.pg.wait_for_timeout(1500)
        check(n.pg.url == 'https://claude.ai/plugins', 'el botón lleva a los plugins de Claude, en la misma ventana')
        g = await n.ctx.new_page(); await g.goto('https://gemini.google.com/app'); await g.wait_for_timeout(3500); await guia(g, 'plug'); await g.wait_for_timeout(300); await g.click(P + '#plugt [data-parte=claude]')
        tg = await g.locator(P + '#plugc').inner_text(); check('Claude Code' in tg and 'Abrir los plugins de Claude' not in tg, 'en Gemini también, sin el botón que se iría de la página')
        check(not n.errs, f'sin errores {n.errs[:2]}')

async def planesp():
    # Pestaña «Planes» de «Guía IAs»: qué plan de Claude y de Gemini te conviene, con lo que marcas en el propio panel
    async with Nav() as n:
        await n.opc(); await n.pon({'planes': {'claude': {'p': 'pro', 'de': 'pagina', 't': 1}, 'gemini': {'p': 'gratis', 'de': 'pagina', 't': 1}}, 'gh': {'repo': 'yo/privado', 'token': 'llave-de-prueba', 'status': 'ok'}})
        await n.pg.goto(NEW); await n.pg.wait_for_timeout(3500); L = P + '#plan'; cuerpo = n.pg.locator(P + '#planc')
        await guia(n.pg, 'plan'); await n.pg.wait_for_timeout(300); t = await cuerpo.inner_text()
        check(await n.pg.locator(L).is_visible() and 'Para ti' in t and 'Ahora tienes: Claude Pro y Gemini gratis' in t and 'Google AI Ultra' in t and 'ChatGPT' not in t, 'la pestaña «Planes» abre lo suyo, solo con tus dos IAs')
        check('Dime cuánto quieres gastar' in t and 'cancélalo' not in t, 'de entrada no da nada por hecho: pide cuánto quieres gastar'); await n.pg.screenshot(path=CAPT + '/fiel_planes_panel.png')
        await n.pg.select_option(P + '#planc select[data-perfil=gasto]', 'medio'); await n.pg.select_option(P + '#planc select[data-perfil=uso]', 'programar'); await n.pg.wait_for_timeout(300); t = await cuerpo.inner_text()
        check('Si tienes 18 años o más: Claude Pro y Gemini gratis' in t and 'Ya lo tienes' in t and (await n.st('perfilPlan')) == {'gasto': 'medio', 'edad': '', 'uso': 'programar'}, 'al cambiar lo que marcas, cambia la recomendación y se guarda')
        check(await n.pg.evaluate("document.querySelector('#puente-ia').shadowRoot.activeElement?.dataset.perfil") == 'uso', 'y no pierdes el sitio: sigues en el desplegable')
        await n.pg.select_option(P + '#planc select[data-perfil=edad]', 'menor'); await n.pg.wait_for_timeout(300); t = await cuerpo.inner_text()
        check('Si tienes 18' not in t and 'piden 18 años' in t and 'cancélalo' in t and t.split('Para ti')[1].strip().startswith('Gemini gratis'), 'con menos de 18: Gemini gratis, por qué, y cancelar lo de Claude'); await n.pg.screenshot(path=CAPT + '/fiel_planes_menor.png')
        await n.pg.reload(); await n.pg.wait_for_timeout(3000); await guia(n.pg, 'plan'); await n.pg.wait_for_timeout(300)
        check(await n.pg.locator(P + '#planc select[data-perfil=edad]').input_value() == 'menor', 'al volver a abrir, sigue lo que marcaste')
        await n.pg.keyboard.type('zzz'); check(not (await n.pg.locator('.ProseMirror').inner_text()).strip(), 'con el panel abierto, las teclas no van al chat')
        await n.pg.keyboard.press('Escape'); check(not await n.pg.locator(L).is_visible() and await n.pg.evaluate("document.activeElement.classList.contains('ProseMirror')"), 'Esc lo cierra y vuelves a la caja')
        # Con cualquier panel abierto, la barra se aparta y todos sus botones se pueden pulsar (nada los tapa)
        libres = "() => { const r = document.querySelector('#puente-ia').shadowRoot; return [...r.querySelectorAll('#bar button')].filter(b => b.getClientRects().length).every(b => { const q = b.getBoundingClientRect(); const e = r.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return e && (e === b || b.contains(e)); }) }"
        for w in (1300, 1000):
            await n.pg.set_viewport_size({'width': w, 'height': 760})
            for pan, bt in (('ias', 'iasb'), ('guia', 'guiab'), ('info', 'infob'), ('panel', 'menu')):
                await n.pg.click(P + '#' + bt); await n.pg.wait_for_timeout(250); check(await n.pg.locator(P + '#' + pan).is_visible() and await n.pg.evaluate(libres), f'ancho {w}, con «{pan}» abierto: ningún botón de la barra queda tapado')
                await n.pg.keyboard.press('Escape') if pan != 'panel' else await n.pg.click(P + '#close')
            await n.pg.wait_for_timeout(200); check(await n.pg.evaluate("() => { const b = document.querySelector('#puente-ia').shadowRoot.getElementById('bar').getBoundingClientRect(); return Math.abs(b.left + b.width / 2 - document.documentElement.clientWidth / 2) < 3 }"), f'ancho {w}: al cerrar, la barra vuelve al centro')
        await n.pg.set_viewport_size({'width': 1300, 'height': 820}); await n.pg.screenshot(path=CAPT + '/fiel_planes_barra.png')
        for otro, pan in (('guiab', 'guia'), ('infob', 'info'), ('menu', 'panel')):
            await guia(n.pg, 'plan'); await n.pg.click(P + '#' + otro); check(not await n.pg.locator(L).is_visible() and await n.pg.locator(P + '#' + pan).is_visible() and await n.pg.locator(P + '#iasb').get_attribute('aria-expanded') == 'false', f'solo un panel a la vez ({otro})')
            await n.pg.click(P + '#' + otro) if pan != 'panel' else await n.pg.click(P + '#close')
        await guia(n.pg, 'plan'); await n.pg.click(P + '#iasx'); check(not await n.pg.locator(L).is_visible(), 'la × lo cierra')
        await guia(n.pg, 'plan'); await n.pon({'planes': {'claude': {'p': 'max', 'de': 'pagina', 't': 2}, 'gemini': {'p': 'gratis', 'de': 'pagina', 't': 2}}}); await n.pg.wait_for_timeout(500)
        check('Ahora tienes: Claude Max' in await cuerpo.inner_text(), 'si cambia tu plan con el panel abierto, se pone al día'); await n.pg.click(P + '#iasx')
        for w in (1300, 700, 500, 390):
            await n.pg.set_viewport_size({'width': w, 'height': 700}); await guia(n.pg, 'plan'); await n.pg.wait_for_timeout(150)
            m = await cuerpo.evaluate("e => [e.scrollWidth <= e.clientWidth, [...e.querySelectorAll('h3, h4, b, p, span, select, label')].every(x => { const r = x.getBoundingClientRect(); return !r.width || (r.left >= 0 && r.right <= innerWidth + 1) })]")
            b = await n.pg.locator(P + '#bar').evaluate('e => { const r = e.getBoundingClientRect(); return [r.left >= 0, r.right <= innerWidth] }')
            check(all(m) and all(b), f'ancho {w}: nada se sale, ni la barra {m} {b}')
            if w == 390: await n.pg.screenshot(path=CAPT + '/fiel_planes_390.png')
            await n.pg.click(P + '#iasx')
        await n.pg.set_viewport_size({'width': 1300, 'height': 820})
        g = await n.ctx.new_page(); await g.goto('https://gemini.google.com/app'); await g.wait_for_timeout(3500); await guia(g, 'plan'); await g.wait_for_timeout(300)
        check('Para ti' in await g.locator(P + '#planc').inner_text() and await g.locator(P + '#planc select[data-perfil=edad]').input_value() == 'menor', 'en Gemini también, con lo mismo marcado')
        async def parte():
            return next((x['body'] for x in probar.issues() if x['title'].startswith('[estado]')), None)
        b = await hasta(parte, 10) or ''; check(b and 'menor' not in b and 'perfilPlan' not in b and 'programar' not in b, 'lo que marcas no va en el parte de estado')
        check(not n.errs, f'sin errores {n.errs[:2]}')

async def planes():
    # De qué plan habla el panel de las IAs: lo lee de la página y, si no lo ve, lo marcas tú
    async with Nav() as n:
        await n.pon({'planOculto': {'ver': VER, 'n': 4, 't': int(time.time() * 1000), 'r': 'sin respuesta'}})      # como si no hubiera podido leerlo sola (parte «oculto»)
        await n.opc(); await n.pg.goto(NEW); await n.pg.wait_for_timeout(3500); await guia(n.pg, 'tuyas'); await n.pg.wait_for_timeout(400); C = P + '#iasc'; t = await n.pg.locator(C).inner_text()
        check('Lo que te da tu plan Pro' in t and 'Aún no he podido leer tu plan de Gemini' in t and 'Neon' not in t, 'sin poder leerlo: Claude Pro, y el de Gemini dice que lo leerá cuando lo uses')
        await n.pg.click(C + ' >> [data-elige="gemini|pro"]'); await n.pg.wait_for_timeout(500); t = await n.pg.locator(C).inner_text(); check('No veo' not in t and 'Neon' in t and '5 TB' in t and 'Fuera de tu plan: Carbon' in t and (await n.st('planes'))['gemini']['p'] == 'pro', 'marcas Pro y ya habla de ese plan')
        await n.pg.select_option(C + ' >> select[data-plan=claude]', 'max'); await n.pg.wait_for_timeout(500); t = await n.pg.locator(C).inner_text(); check('Lo que te da tu plan Max' in t and 'Gasta muchísimo' in t and 'Se paga aparte' not in t, 'se puede cambiar con el desplegable'); await n.pg.click(P + '#iasx')
        # Como sale de verdad en Claude: «nombre · Pro», abajo a la izquierda
        await n.pg.evaluate("(() => { const b = document.createElement('button'); b.id = 'cuenta'; b.style.cssText = 'position:fixed;left:4px;bottom:4px'; b.innerHTML = '<span>Marcos</span><span> · </span><span>Pro</span>'; document.querySelector('nav').append(b); })()"); await n.pg.evaluate("document.querySelector('a[href=\"/chat/abc\"]').click()"); await n.pg.wait_for_timeout(5500); x = (await n.st('planes'))['claude']; check((x['p'], x['de']) == ('pro', 'pagina'), f'Claude: entiende «Marcos · Pro» {x}'); await n.pg.evaluate("document.querySelector('#cuenta').remove()"); await n.pon({'planes': {}}); await n.pg.evaluate("document.querySelector('a[href=\"/new\"]').click()"); await n.pg.wait_for_timeout(1500)
        # La página lo dice: manda la página
        await n.pg.evaluate("(() => { const b = document.createElement('button'); b.dataset.testid = 'user-menu-button'; b.innerHTML = '<span>Marcos</span><br><span>Plan Pro</span>'; document.querySelector('nav').append(b); })()"); await n.pg.evaluate("document.querySelector('a[href=\"/chat/abc\"]').click()"); await n.pg.wait_for_timeout(5500)
        async def cl(): x = (await n.st('planes'))['claude']; return x['p'], x['de']
        check(await cl() == ('pro', 'pagina'), f'Claude: lo lee junto a tu nombre {await cl()}')
        await guia(n.pg, 'tuyas'); await n.pg.select_option(C + ' >> select[data-plan=claude]', 'ultra'); await n.pg.wait_for_timeout(400); await n.pg.click(P + '#iasx'); await n.pg.evaluate("document.querySelector('a[href=\"/new\"]').click()"); await n.pg.wait_for_timeout(5500)
        check(await cl() == ('ultra', 'tu'), f'si lo cambias tú viendo lo que pone, manda lo tuyo {await cl()}')
        await n.pg.evaluate("document.querySelector('[data-testid=user-menu-button] span:last-child').textContent = 'Plan Max'; document.querySelector('a[href=\"/chat/abc\"]').click()"); await n.pg.wait_for_timeout(5500); check(await cl() == ('max', 'pagina'), f'y si la página pasa a decir otra cosa, se pone al día {await cl()}')
    for tx, espera in [('PRO', ('pro', 'pagina')), ('Google AI Plus', ('plus', 'pagina')), ('ULTRA', ('ultra', 'pagina')), ('Upgrade', ('gratis', 'quiza')), ('', None)]:
        async with Nav() as n:
            await n.pg.add_init_script("addEventListener('DOMContentLoaded', () => { const h = document.createElement('div'); h.style.cssText = 'position:fixed;top:10px;right:20px'; h.innerHTML = '<button><span>" + tx + "</span></button>'; if (!'" + tx + "') { h.style.cssText = 'position:fixed;top:0;left:240px;right:0;height:60px'; h.innerHTML = '<top-bar-actions><button aria-label=\"Google Account: Marcos (marcos@x.com)\" style=\"float:right;width:200px;height:50px\">Marcos</button></top-bar-actions>'; } document.body.append(h); const c = document.createElement('div'); c.style.cssText = 'position:fixed;top:400px;left:20px'; c.innerHTML = '<a href=\"/app/zz\"><span>Ultra</span></a>'; document.body.append(c); })")
            await n.pg.goto('https://gemini.google.com/app'); await n.pg.wait_for_timeout(8500); p = (await n.st('planes') or {}).get('gemini'); check((p and (p['p'], p['de'])) == espera, f'Gemini, letrero «{tx}» arriba: {p and (p["p"], p["de"])}')
            if tx == 'Upgrade': await guia(n.pg, 'tuyas'); await n.pg.wait_for_timeout(300); check('No he conseguido leer tu plan de Gemini' in await n.pg.locator(P + '#iasc').inner_text(), 'si solo se supone, no lo da por hecho: lo pregunta')
            if tx == '': b = await n.sw.evaluate("chrome.storage.local.get('partes').then(d => textoEstado(d.partes))"); check('La parte de arriba' in b and 'top-bar-actions' in b and 'Google' in b and 'arcos' not in b, 'y si no se ve, el parte lleva cómo es la parte de arriba, sin tu nombre ni tu correo')

MENU_G = '''addEventListener('DOMContentLoaded', () => {
  const F = %s; window.__visto = 0; window.__abierto = 0;
  const b = document.createElement('bard-mode-switcher'); b.innerHTML = '<button data-test-id="bard-mode-menu-button" aria-expanded="false" aria-haspopup="menu">Auto</button>'; b.style.cssText = 'position:fixed;bottom:4px;right:4px'; document.body.append(b);
  const t = b.firstChild, cierra = () => { document.querySelector('.cdk-overlay-container')?.remove(); t.setAttribute('aria-expanded', 'false'); t.focus(); };
  t.onclick = () => { if (t.getAttribute('aria-expanded') === 'true') return cierra(); window.__abierto++; if (window.__roto) return; t.setAttribute('aria-expanded', 'true');
    const c = document.createElement('div'); c.className = 'cdk-overlay-container'; c.style.cssText = 'position:fixed;inset:0;z-index:99'; c.innerHTML = '<div class="cdk-overlay-backdrop" style="position:absolute;inset:0"></div><div class="cdk-overlay-pane" style="position:absolute;bottom:50px;right:9px"><div role="menu"></div></div>'; document.body.append(c); c.firstChild.onclick = cierra;
    setTimeout(() => { F.forEach(([n, d, lock]) => { const f = document.createElement('button'); f.setAttribute('role', 'menuitem'); f.innerHTML = '<div>' + n + '</div><div>' + d + '</div>' + (lock ? '<div>lock</div>' : ''); c.querySelector('[role=menu]').append(f); }); c.querySelector('[role=menuitem]').focus(); }, 250); };
  const m = () => { const c = document.querySelector('.cdk-overlay-container'); if (c && +getComputedStyle(c).opacity > 0) window.__visto++; requestAnimationFrame(m); }; m();
});'''
async def menuplan():
    # Gemini: el plan se lee solo de su menú de modelos, sin que se vea
    A, H, N, C = ['Auto', 'Picks between Helium and a lighter model'], ['Helium', 'Fast all-around help'], ['4 Neon', 'Thinks deeper than Helium'], ['Gemini 4 Carbon', 'Advanced coding']
    for nom, filas, espera in [('gratis, solo Auto', [A], 'gratis'), ('gratis, los demás con candado', [A, H + [1], N + [1], C + [1]], 'gratis'), ('Plus', [A, H, N + [1], C + [1]], 'plus'), ('Pro', [A, H, N], 'pro'), ('Pro, Carbon con candado', [A, H, N, C + [1]], 'pro'), ('Ultra', [A, H, N, C], 'ultra')]:
        async with Nav() as n:
            await n.pg.add_init_script(MENU_G % json.dumps(filas)); await n.pg.goto('https://gemini.google.com/app'); await n.pg.wait_for_timeout(1500); await n.pg.click('.ql-editor')
            async def leido(): return (await n.st('planes') or {}).get('gemini')
            p = await hasta(leido, 12); await n.pg.wait_for_timeout(900)
            e = await n.pg.evaluate("[window.__visto, window.__abierto, !!document.querySelector('.cdk-overlay-container'), document.documentElement.hasAttribute('data-puente-lee'), !!document.activeElement.closest('.ql-editor')]")
            check(p and p['p'] == espera and p['de'] == 'pagina', f'{nom}: lo lee solo {p}'); check(e == [0, 1, False, False, True], f'{nom}: sin que se vea, y deja la página como estaba {e}')
            await guia(n.pg, 'tuyas'); await n.pg.wait_for_timeout(400); t = await n.pg.locator(P + '#iasc').inner_text(); check('Lo que te da tu plan ' + {'gratis': 'gratis', 'plus': 'Plus', 'pro': 'Pro', 'ultra': 'Ultra'}[espera] in t and 'leer tu plan' not in t, f'{nom}: el botón «IAs» ya habla de ese plan'); check(not n.errs, f'{nom}: sin errores {n.errs[:2]}')
            if nom == 'Pro':
                b = await n.sw.evaluate("chrome.storage.local.get('partes').then(d => textoEstado(d.partes))"); check('De dónde se ha leído su plan de Gemini' in b and 'Neon' in b and 'Gemini pro (lo pone la página)' in b, 'el parte dice de dónde ha salido')
                c = await n.ctx.new_page(); await c.goto(NEW); await c.wait_for_timeout(3000); await guia(c, 'tuyas'); await c.wait_for_timeout(300); check('5 TB' in await c.locator(P + '#iasc').inner_text(), 'y en Claude también lo sabe')
                await n.pg.reload(); await n.pg.wait_for_timeout(7000); check(await n.pg.evaluate('window.__abierto') == 0, 'ya leído, no vuelve a abrir el menú')
    async with Nav() as n:   # escribiendo: no se toca. Al vaciar la caja y abrir el panel, sí
        await n.pg.add_init_script(MENU_G % json.dumps([A, H, N])); await n.pg.goto('https://gemini.google.com/app'); await n.pg.wait_for_timeout(1500); await n.pg.click('.ql-editor'); await n.pg.keyboard.type('estoy escribiendo'); await n.pg.wait_for_timeout(6000)
        check(await n.pg.evaluate('window.__abierto') == 0 and (await n.pg.locator('.ql-editor').inner_text()).strip() == 'estoy escribiendo', 'con algo escrito no abre nada')
        for _ in range(17): await n.pg.keyboard.press('Backspace')
        await n.pg.wait_for_timeout(2700); await guia(n.pg, 'tuyas'); await n.pg.wait_for_timeout(2500); check('Lo que te da tu plan Pro' in await n.pg.locator(P + '#iasc').inner_text(), 'al abrir «IAs» en Gemini lo lee en ese momento')
    async with Nav() as n:   # si el menú lo abres tú
        await n.pg.add_init_script(MENU_G % json.dumps([A, H])); await n.pon({'planes': {'gemini': {'p': 'gratis', 'de': 'pagina', 'pag': 'gratis', 't': int(time.time() * 1000)}}}); await n.pg.goto('https://gemini.google.com/app'); await n.pg.wait_for_timeout(5500); await n.pg.click('[data-test-id=bard-mode-menu-button]'); await n.pg.wait_for_timeout(1500)
        check((await n.st('planes'))['gemini']['p'] == 'plus' and await n.pg.evaluate("window.__visto > 5 && !!document.querySelector('.cdk-overlay-container')"), 'si cambias de plan, se entera cuando abres el menú, y tu menú sigue abierto y a la vista')
    async with Nav() as n:   # si el menú no se abre
        await n.pg.add_init_script("window.__roto = 1;" + MENU_G % '[]'); await n.pg.goto('https://gemini.google.com/app'); await n.pg.wait_for_timeout(9000); check(await n.pg.evaluate("window.__abierto <= 3 && !document.documentElement.hasAttribute('data-puente-lee')") and not n.errs, f'si no se abre, lo deja estar {n.errs[:2]}')
        await guia(n.pg, 'tuyas'); await n.pg.wait_for_timeout(3000); check('No he conseguido leer tu plan de Gemini' in await n.pg.locator(P + '#iasc').inner_text(), 'y entonces sí lo pregunta')

async def oculto():
    # Desde Claude, sin entrar en Gemini: lo abre en una ventana minimizada, lee el plan y la cierra
    A, H, N = ['Auto', 'Picks between Helium and a lighter model'], ['Helium', 'Fast all-around help'], ['4 Neon', 'Thinks deeper than Helium']
    def solo(js): return "if (location.hostname.startsWith('gemini')) { " + js + ' }'
    quieta = "requestAnimationFrame = () => 0; Object.defineProperty(document, 'hidden', { get: () => true }); Object.defineProperty(document, 'visibilityState', { get: () => 'hidden' });"   # como va una ventana minimizada
    async def gem(n): return [p for p in n.ctx.pages if 'gemini.google.com' in p.url]
    async def intento(n): return await n.st('planOculto') or {}
    for nom, filas, espera in [('Pro', [A, H, N], 'pro'), ('gratis', [A], 'gratis')]:
        async with Nav() as n:
            vistas = []; n.ctx.on('page', lambda p: vistas.append(p)); await n.ctx.add_init_script(solo(quieta + MENU_G % json.dumps(filas)))
            await n.pon({'gh': {'repo': 'a/b', 'token': 'x', 'status': 'ok'}}); await n.pg.goto(NEW); await n.pg.wait_for_timeout(1500); await n.pg.evaluate('window.__carga = 1')
            async def leido(): return (await n.st('planes') or {}).get('gemini')
            p = await hasta(leido, 30); check(p and p['p'] == espera and p['de'] == 'pagina', f'{nom}: lo lee solo, sin entrar en Gemini {p}'); await n.pg.wait_for_timeout(1500)
            check(len(vistas) == 1 and not await gem(n), f'{nom}: abre una sola ventana y la cierra ({len(vistas)})')
            check(await n.pg.evaluate('window.__carga') == 1 and not await n.enviados() and not n.errs and n.pg.url.startswith('https://claude.ai/new'), f'{nom}: tu página ni se entera {n.errs[:2]}')
            await guia(n.pg, 'tuyas'); await n.pg.wait_for_timeout(400); t = await n.pg.locator(P + '#iasc').inner_text(); check('Lo que te da tu plan ' + ('Pro' if espera == 'pro' else 'gratis') in t.split('Gemini', 1)[1] and 'leer tu plan' not in t, f'{nom}: «IAs» ya habla de ese plan'); await n.pg.screenshot(path=CAPT + f'/fiel_oculto_{espera}.png')
            check((await intento(n))['r'] == 'leído ' + espera, 'queda apuntado cómo ha ido'); await n.pg.reload(); await n.pg.wait_for_timeout(9000); check(len(vistas) == 1, f'{nom}: ya leído, no lo vuelve a abrir')
            b = await n.sw.evaluate("chrome.storage.local.get(['partes', 'planOculto']).then(d => textoEstado(d.partes, d))"); check('ventana minimizada: leído ' + espera in b, 'y el parte lo cuenta')
    async with Nav() as n:   # abres «IAs» nada más entrar
        await n.ctx.add_init_script(solo(quieta + MENU_G % json.dumps([A, H, N]))); await n.pg.goto(NEW); await n.pg.wait_for_timeout(2200); await guia(n.pg, 'tuyas'); await n.pg.wait_for_timeout(900)
        t = await n.pg.locator(P + '#iasc').inner_text(); check('Estoy leyendo tu plan de Gemini' in t and 'márcalo' not in t, 'mientras lo lee lo dice, y no te pregunta nada'); await n.pg.screenshot(path=CAPT + '/fiel_oculto_leyendo.png')
        async def sale(): return 'Lo que te da tu plan Pro' in (await n.pg.locator(P + '#iasc').inner_text()).split('Gemini', 1)[1]
        check(await hasta(sale, 25), 'y sale solo, con el panel abierto')
    async with Nav() as n:   # escribiendo: no abre nada
        vistas = []; n.ctx.on('page', lambda p: vistas.append(p)); await n.ctx.add_init_script(solo(MENU_G % json.dumps([A, H, N]))); await n.pg.goto(NEW); await n.pg.wait_for_timeout(1500); await n.pg.click('.ProseMirror')
        for _ in range(12): await n.pg.keyboard.type('hola '); await n.pg.wait_for_timeout(900)
        check(not vistas, 'mientras escribes no abre nada'); await n.pg.wait_for_timeout(16000); check((await n.st('planes') or {}).get('gemini', {}).get('p') == 'pro' and (await n.pg.locator('.ProseMirror').inner_text()).count('hola') == 12, 'cuando paras, sí, y lo escrito sigue ahí')
    async with Nav() as n:   # el menú no se abre
        vistas = []; n.ctx.on('page', lambda p: vistas.append(p)); await n.ctx.add_init_script(solo("window.__roto = 1;" + MENU_G % '[]')); await n.pg.goto(NEW)
        async def fin(): return (await intento(n)).get('fin')
        check(await hasta(fin, 45) and 'no se ha podido leer' in (await intento(n))['r'] and not await gem(n), f"si no se puede, cierra la ventana y lo apunta: {(await intento(n)).get('r')}"); check(not (await n.st('planes') or {}).get('gemini'), 'sin inventarse el plan')
        await guia(n.pg, 'tuyas'); await n.pg.wait_for_timeout(1500); t = await n.pg.locator(P + '#iasc').inner_text(); check('Aún no he podido leer tu plan de Gemini' in t and len(vistas) == 1, 'entonces deja marcarlo, y no abre ventanas sin parar')
    async with Nav() as n:   # sin sesión en Gemini
        await n.ctx.add_init_script(solo(MENU_G % json.dumps([A]) + "addEventListener('DOMContentLoaded', () => { const a = document.createElement('a'); a.href = 'https://accounts.google.com/ServiceLogin?x=1'; a.textContent = 'Sign in'; a.style.cssText = 'position:fixed;top:5px;right:5px'; document.body.append(a); });")); await n.pg.goto(NEW)
        check(await hasta(fin2(n), 45) and 'sin sesión' in (await intento(n))['r'] and not (await n.st('planes') or {}).get('gemini'), 'sin sesión en Gemini no dice que es gratis')
    async with Nav() as n:   # Gemini no carga
        await n.sw.evaluate("URLS.gemini = 'https://no-existe.example/'"); await n.pg.goto(NEW)
        check(await hasta(fin2(n), 110) and (await intento(n))['r'] == 'sin respuesta', 'si Gemini no carga, al minuto se cierra sola'); await n.pg.wait_for_timeout(800); check(len(n.ctx.pages) == 2, f'sin dejar la ventana abierta {[p.url for p in n.ctx.pages]}')
def fin2(n):
    async def f(): return (await n.st('planOculto') or {}).get('fin')
    return f

async def ias():
    async with Nav() as n:
        await n.pon({'planes': {'gemini': {'p': 'pro', 'de': 'tu', 't': 1}}}); await abre(n, {}, desde='Opus 5.7', lista=TODOS + ['Opus 5.7'])
        A = P + '#ias'; cuerpo = n.pg.locator(P + '#iasc')
        await escribe(n.pg, 'quiero hacer un videojuego'); await n.pg.wait_for_timeout(1500)
        check('ecomendado' not in await n.pg.locator(P + '.w').inner_text(), 'al escribir no sale ninguna recomendación'); await n.pg.screenshot(path=CAPT + '/fiel_escribiendo.png')
        await guia(n.pg, 'tuyas'); await n.pg.wait_for_timeout(400); t = await cuerpo.inner_text()
        check(await n.pg.locator(A).is_visible() and all(k in t for k in ['Claude', 'Gemini', 'Opus 5.6', 'Sonnet 5.6', 'Haiku 5.5', 'Fable 5.2', 'Neon', 'Esfuerzo', 'Máximo']), '«Las que tienes», con las dos')
        check('Opus 5.7' in t and 'todavía no tiene ficha' in t, 'si tienes puesto un modelo sin ficha, sale igual')
        await n.pg.screenshot(path=CAPT + '/fiel_ias.png'); await n.pg.keyboard.type('zzz'); await n.pg.keyboard.press('Enter'); check((await n.pg.locator('.ProseMirror').inner_text()).strip() == 'quiero hacer un videojuego' and not await n.enviados(), 'con el panel abierto, las teclas no van al chat')
        await guia(n.pg, 'otras'); t = await cuerpo.inner_text(); check(all(k in t for k in ['ChatGPT', 'DeepSeek', 'Perplexity', 'Grok', 'Gemma']) and 'Esfuerzo' not in t, 'la otra pestaña, con las demás')
        check(t.count('Te la recomiendo gratis') >= 4 and 'ChatGPT Plus, 23 € al mes' in t, 'en cada una dice si te la recomiendo gratis o con un plan')
        e = await cuerpo.locator('a').evaluate_all('l => l.map(a => [a.href, a.target, a.rel])'); check(len(e) >= 4 and all(h.startswith('https://') and b == '_blank' and 'noopener' in r for h, b, r in e), 'los enlaces se abren aparte'); await n.pg.screenshot(path=CAPT + '/fiel_ias_otras.png')
        await n.pg.keyboard.press('Escape'); check(not await n.pg.locator(A).is_visible() and await n.pg.evaluate("document.activeElement.classList.contains('ProseMirror')"), 'Esc lo cierra y vuelves a la caja')
        await guia(n.pg, 'tuyas'); await n.pg.click(P + '#iasx'); check(not await n.pg.locator(A).is_visible(), 'la × también lo cierra')
        for w in (1300, 700, 500, 390):
            await n.pg.set_viewport_size({'width': w, 'height': 700}); await guia(n.pg, 'tuyas')
            for k in ('usar', 'tuyas', 'otras'):
                await guia(n.pg, k); m = await cuerpo.evaluate("e => [e.scrollWidth <= e.clientWidth, e.getBoundingClientRect().left >= 0, [...e.querySelectorAll('h3, b, p, dt, dd, a, small')].every(x => { const r = x.getBoundingClientRect(); return !r.width || (r.left >= 0 && r.right <= innerWidth) })]"); check(all(m), f'ancho {w}, «{k}»: nada se sale {m}')
            await n.pg.click(P + '#iasx')
        await n.pg.set_viewport_size({'width': 1300, 'height': 820})
        async def parte():
            return next((x['body'] for x in probar.issues() if x['title'].startswith('[estado]') and 'SIN FICHA' in x['body']), None)
        b = await hasta(parte, 15) or ''; check('SIN FICHA: Opus 5.7' in b, 'el parte de estado dice qué modelo no tiene ficha')
        g = await n.ctx.new_page(); await g.goto('https://gemini.google.com/app'); await g.wait_for_timeout(4000); await guia(g, 'tuyas'); await g.wait_for_timeout(300)
        t = await g.locator(P + '#iasc').inner_text(); check(t.strip().startswith('Gemini') and 'Es el que tienes puesto' not in t, 'en Gemini sale Gemini primero'); await g.screenshot(path=CAPT + '/fiel_ias_gemini.png')
        check(not n.errs, f'sin errores {n.errs[:2]}')

async def guias():
    # La barra tiene las dos guías e Info, cada cosa aparte, y «Guía IAs» empieza por cómo usarlas
    async with Nav() as n:
        await n.opc(); await n.pon({'planes': {'claude': {'p': 'pro', 'de': 'pagina', 't': 1}, 'gemini': {'p': 'gratis', 'de': 'pagina', 't': 1}}, 'cfg': {'barMin': True}})
        await n.pg.goto(NEW); await n.pg.wait_for_timeout(3500); cuerpo = n.pg.locator(P + '#iasc')
        check(await n.pg.locator(P + '#bar').is_visible() and not await n.pg.locator(P + '#min').count(), 'sin botón de esconder la barra, y si la tenías escondida vuelve a salir')
        b = await n.pg.locator(P + '#bar .mode').all_inner_texts(); check(b == ['Guía IAs', 'Guía extensión', 'Info'], f'en la barra, las dos guías e Info {b}'); await n.pg.screenshot(path=CAPT + '/fiel_guias_barra.png')
        await n.pg.click(P + '#iasb'); await n.pg.wait_for_timeout(300); t = await cuerpo.inner_text()
        check(all(k in t for k in ['Cuál abrir para cada cosa', 'Cómo pedir las cosas', 'Que el uso te dure más', 'No entra en tu plan gratis']), 'se abre por «Cómo usarlas», con tu plan'); await n.pg.screenshot(path=CAPT + '/fiel_guias_usar.png')
        check(await n.pg.locator(P + '#iast .tb').all_inner_texts() == ['Cómo usarlas', 'Plugins', 'Planes'], 'las tres pestañas')
        for k, c in (('tuyas', 'iasc'), ('plug', 'plugc'), ('plan', 'planc')):
            await guia(n.pg, 'usar'); await n.pg.click(P + f'#iasc [data-ir={k}]'); v = [x for x in ('iasc', 'plugc', 'planc') if await n.pg.locator(P + '#' + x).is_visible()]
            check(v == [c] and await n.pg.locator(P + '#iast .tb.on').get_attribute('data-parte') == ('plan' if k == 'tuyas' else k) and await n.pg.locator(P + '#plant').is_visible() == (k != 'plug'), f'su botón lleva a «{k}», y solo se ve esa parte {v}')
            m = await n.pg.locator(P + '#' + c).evaluate("e => [getComputedStyle(e).overflowY === 'auto', e.getBoundingClientRect().bottom <= innerHeight + 1, e.scrollTop]"); check(m == [True, True, 0], f'«{k}» se puede bajar hasta el final y empieza arriba {m}')
        await n.pg.click(P + '#iasx'); await n.pg.click(P + '#iasb'); check(await n.pg.locator(P + '#planc').is_visible(), 'al volver a abrirla, sigue donde la dejaste')
        await n.pg.set_viewport_size({'width': 390, 'height': 700}); await guia(n.pg, 'otras'); r = await n.pg.locator(P + '#iast .tb.on').evaluate('e => { const r = e.getBoundingClientRect(); return [r.left >= 0, r.right <= innerWidth] }'); check(all(r), 'en estrecho, la pestaña elegida se ve entera')
        await guia(n.pg, 'usar'); await n.pg.screenshot(path=CAPT + '/fiel_guias_390.png'); await n.pg.click(P + '#iasx')
        G = n.pg.locator(P + '#guiac')
        for w in (390, 500, 700, 1300):
            await n.pg.set_viewport_size({'width': w, 'height': 800}); await n.pg.click(P + '#guiab'); await n.pg.wait_for_timeout(150)
            m = await G.evaluate("e => [e.scrollWidth <= e.clientWidth, [...e.querySelectorAll('h4, p, dt, dd, button')].every(x => { const r = x.getBoundingClientRect(); return !r.width || (r.left >= 0 && r.right <= innerWidth) })]")
            b = await n.pg.locator(P + '#bar').evaluate('e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth }'); check(all(m) and b, f'«Guía extensión», ancho {w}: nada se sale {m} {b}')
            if w < 1300: await n.pg.click(P + '#guiax')
        t = await G.inner_text(); check('Para usarla bien' in t and 'Los botones de la barra' not in t, '«Guía extensión» da consejos y no repite «Info»'); await n.pg.screenshot(path=CAPT + '/fiel_guias_extension.png')
        await G.locator('[data-ir=instr]').click(); check(await n.pg.locator(P + '#tabs .tb.on').inner_text() == 'Instrucciones' and not await G.is_visible(), 'sus botones llevan al menú'); await n.pg.click(P + '#close')
        await n.pg.click(P + '#guiab'); await G.locator('[data-ir=ias]').click(); check(await n.pg.locator(P + '#ias').is_visible() and not await G.is_visible(), 'y a la otra guía')
        await guia(n.pg, 'tuyas'); await n.pg.wait_for_timeout(200); await n.pg.screenshot(path=CAPT + '/fiel_guias_tuyas.png'); await n.pg.keyboard.press('Escape'); await n.pg.click(P + '#guiab'); await n.pg.keyboard.press('Escape'); check(not await G.is_visible(), 'Esc la cierra')
        check(not n.errs, f'sin errores {n.errs[:2]}')

PARTES = {'puentes': puentes, 'borradores': borradores, 'memoria': memoria, 'buzon': buzon, 'estado': estado, 'original': original, 'ias': ias, 'viejos': viejos, 'info': info, 'guias': guias, 'plugins': plugins, 'planesp': planesp, 'planes': planes, 'menuplan': menuplan, 'oculto': oculto}
if __name__ == '__main__':
    os.makedirs(CAPT, exist_ok=True); os.environ['FIEL'] = '1'
    srv = probar.arrancar_servidor()
    try:
        for k in (sys.argv[1:] or PARTES): t = time.time(); asyncio.run(PARTES[k]()); print(f'-- {k}: {time.time() - t:.0f} s', flush=True)
    finally: srv.terminate()
    print('\nFAILS:', len(probar.fails))
    for f in probar.fails: print(' -', f)
    sys.exit(1 if probar.fails else 0)
