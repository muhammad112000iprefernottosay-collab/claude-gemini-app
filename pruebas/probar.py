# Pruebas de la extensión con réplicas de Claude y Gemini (no toca las páginas reales).
# Uso:  python3 -I pruebas/probar.py        (desde la raíz del repositorio)
# Necesita Google Chrome en /usr/bin/google-chrome y el paquete playwright de Python.
# Termina con «FAILS: 0» si todo va bien; si no, enumera lo que ha fallado y sale con código 1.
import asyncio, tempfile, shutil, json, os, sys, subprocess, time
from playwright.async_api import async_playwright

AQUI = os.path.dirname(os.path.abspath(__file__))
EXT = os.path.normpath(os.path.join(AQUI, '..', 'extension'))
MARK = '⟦Puente⟧'
ISSUES = os.path.join(tempfile.gettempdir(), 'puente-issues.json')
CAPT = os.path.join(tempfile.gettempdir(), 'puente-capturas')
fails = []
def check(c, m):
    print(('OK   ' if c else 'FAIL ') + m, flush=True)
    if not c: fails.append(m)

def arrancar_servidor():
    d = tempfile.mkdtemp()
    cert, key = os.path.join(d, 'c.pem'), os.path.join(d, 'k.pem')
    subprocess.run(['openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '2', '-subj', '/CN=localhost'],
                   check=True, capture_output=True)
    if os.path.exists(ISSUES): os.remove(ISSUES)
    env = dict(os.environ, ISSUES_FILE=ISSUES)
    p = subprocess.Popen([sys.executable, '-I', os.path.join(AQUI, 'servidor.py'), cert, key], env=env)
    time.sleep(1.2)
    return p

def issues():
    try: return json.load(open(ISSUES, encoding='utf-8'))
    except Exception: return []

def versiones():
    leer = lambda f: open(os.path.join(AQUI, '..', f), encoding='utf-8').read()
    m = json.loads(leer('extension/manifest.json'))['version']; v = json.loads(leer('version.json'))['version']
    check(m == v and f"const CODIGO = '{m}';" in leer('extension/background.js'), 'same version in manifest.json, version.json and background.js (CODIGO)')

async def main():
    versiones()
    ud = tempfile.mkdtemp()
    async with async_playwright() as p:
        ctx = await p.chromium.launch_persistent_context(ud, executable_path='/usr/bin/google-chrome', headless=False,
            args=['--headless=new', '--no-sandbox', f'--disable-extensions-except={EXT}', f'--load-extension={EXT}',
                  '--no-proxy-server', '--ignore-certificate-errors',
                  '--host-resolver-rules=MAP claude.ai:443 127.0.0.1:8443, MAP gemini.google.com:443 127.0.0.1:8443, MAP raw.githubusercontent.com:443 127.0.0.1:8443, MAP api.github.com:443 127.0.0.1:8443, MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'],
            viewport={'width': 1300, 'height': 820}, ignore_https_errors=True)
        sw = ctx.service_workers[0] if ctx.service_workers else await ctx.wait_for_event('serviceworker', timeout=15000)
        check(bool(sw.url), 'extension loaded')
        errs = []
        def watch(pg):
            pg.on('pageerror', lambda e: errs.append(f'{pg.url}: {e}'))
            pg.on('console', lambda m: errs.append(f'{pg.url} console: {m.text}') if m.type == 'error' else None)
        ctx.on('page', watch)
        async def st(keys):
            return await sw.evaluate(f"chrome.storage.local.get({json.dumps(keys)})")
        async def setcfg(patch):
            await sw.evaluate("p => chrome.storage.local.get('cfg').then(d => chrome.storage.local.set({cfg: {...(d.cfg||{}), ...p}}))", patch)
        async def ls(page, key):
            return await page.evaluate("k => JSON.parse(localStorage.getItem(k) || '[]')", key)

        page = await ctx.new_page()
        watch(page)
        bar = '#puente-ia >> #bar'

        # 1) Claude: barra visible, memoria capturada con autor
        await page.goto('https://claude.ai/chat/abc')
        await page.wait_for_timeout(6000)
        check(await page.locator(bar).is_visible(), 'bar visible on Claude')
        estado = lambda: sw.evaluate("chrome.windows.getAll({windowTypes:['normal','app','popup']}).then(a => a.map(w => w.state))")
        e = await estado(); check('maximized' in e, f'la ventana se abre maximizada {e}')
        await sw.evaluate("chrome.windows.getAll().then(a => Promise.all(a.map(w => chrome.windows.update(w.id, {state:'normal'}))))")
        await page.reload(); await page.wait_for_timeout(4000)
        e = await estado(); check('maximized' not in e, f'si la haces pequeña, no la vuelve a agrandar {e}')
        mem = (await st('mem')).get('mem', [])
        check(any(m['text'] == 'Le gusta correr por la montaña' and m['by'] == 'claude' for m in mem), 'memory captured from Claude with author claude')
        check(not await page.locator('#puente-ia >> #banner').is_visible(), 'no false limit alert')
        check(await page.locator('#puente-ia >> .s.on').inner_text() == 'Claude', 'Claude segment active')
        await page.screenshot(path=CAPT + '/f01_claude.png')
        await page.click('#puente-ia >> #menu')
        await page.wait_for_timeout(500)
        ptxt = await page.locator('#puente-ia >> #pbody').inner_text()
        check('Le gusta correr' in ptxt and 'Claude (1)' in ptxt, 'panel shows memory with author filter')
        await page.screenshot(path=CAPT + '/f02_panel.png')
        await page.click('#puente-ia >> #close')

        # 2) Chat nuevo en Claude: no se adjunta nada, y los «puente» de borradores antiguos se quitan
        await page.goto('https://claude.ai/new'); await page.wait_for_timeout(5000)
        check(await page.evaluate('window.__att.length') == 0 and await page.locator('.att').count() == 0, 'chat nuevo de Claude sin ningún archivo')
        await page.evaluate("localStorage.setItem('borrador', JSON.stringify([1,2,3,4].map(()=>({name:'puente-contexto.txt',text:'x'})).concat({name:'mis-apuntes.txt',text:'y'})))")
        await page.goto('https://claude.ai/new?borrador=1'); await page.wait_for_timeout(6000)
        a = await page.evaluate('window.__att.map(x=>x.name)')
        check(a == ['mis-apuntes.txt'] and await page.locator('.att').count() == 1 and await page.locator('.att').is_visible(), f'los puentes viejos se quitan y tu archivo se queda {a}')
        await page.screenshot(path=CAPT + '/f_sin_fichas.png')
        await page.evaluate("localStorage.removeItem('borrador'); localStorage.setItem('conv:/chat/viejo', JSON.stringify([['u','hola','puente-contexto.txt'],['a','ey']]))")
        await page.goto('https://claude.ai/chat/viejo'); await page.wait_for_timeout(4000)
        check(not await page.locator('.att').is_visible() and await page.locator('[data-testid="user-message"]').is_visible(), 'en chats antiguos tampoco se ve, y tu mensaje sí')
        await page.goto('https://claude.ai/new'); await page.wait_for_timeout(4000)
        check(await ls(page, 'claudeSent') == [], 'nothing sent on Claude')
        await page.screenshot(path=CAPT + '/f03_claude_new.png')

        # 3) Se acaba Claude con una pregunta escrita -> pregunta; no cambia sola. Con «Sí», a Gemini y la envía
        await page.goto('https://claude.ai/chat/abc')
        await page.wait_for_timeout(3000)
        await page.click('.ProseMirror')
        await page.keyboard.type('¿Y mañana qué hago?')
        await page.evaluate("""() => { const d=document.createElement('div'); d.innerHTML='<span>5-hour limit reached</span> <span>- resets 3:00 PM</span> <button>Upgrade</button>'; document.querySelector('main').appendChild(d); }""")
        await page.wait_for_timeout(500)
        bt = await page.locator('#puente-ia >> #banner').inner_text()
        check('15:00' in bt and '¿Seguimos en Gemini?' in bt and 'tu mensaje' in bt and 'en {s}' not in bt and ' s…' not in bt, 'al acabarse pregunta, con la hora y sin cuenta atrás: ' + bt.replace('\n', ' | ')[:140])
        check(await page.locator('#puente-ia >> #bgo').inner_text() == 'Sí, seguir en Gemini' and await page.locator('#puente-ia >> #bno').inner_text() == 'No, me quedo', 'botones «Sí, seguir en Gemini» y «No, me quedo»')
        await page.screenshot(path=CAPT + '/f04_limit.png')
        await page.wait_for_timeout(8000)
        check(page.url == 'https://claude.ai/chat/abc' and await page.locator('#puente-ia >> #banner').is_visible(), 'no cambia sola: sigue en Claude esperando a que contestes')
        check(not (await st('away')).get('away'), 'y no da nada por hecho')
        await page.click('#puente-ia >> #bgo')
        await page.wait_for_url('https://gemini.google.com/app/g123', timeout=25000)
        await page.wait_for_timeout(1500)
        gs = await ls(page, 'gemSent')
        check(len(gs) == 1, 'one message auto-sent in Gemini')
        g0 = gs[0] if gs else ''
        check(g0.startswith(MARK) and 'Vengo de Claude' in g0, 'Gemini message has handoff header')
        check('Claude: ¡Claro, Marcos!' in g0 and 'Yo: Hola, me llamo Marcos' in g0, 'Gemini message carries Claude conversation')
        check('(Claude) Le gusta correr' in g0, 'Gemini message carries shared memory with author')
        check(g0.rstrip().endswith('¿Y mañana qué hago?'), 'pending question sent at the end')
        chats = (await st('chats')).get('chats', {})
        link = [c for c in chats.values() if c.get('claude') == '/chat/abc']
        check(bool(link) and link[0].get('gemini') == '/app/g123', 'shared chat linked: /chat/abc <-> /app/g123 ' + str([(c.get('claude'), c.get('gemini')) for c in chats.values()]))
        s = await st(['away', 'limits'])
        check(bool(s.get('away')) and s['limits'].get('claude', {}).get('resetAt'), 'away state and Claude reset stored')
        await page.wait_for_timeout(1500)
        check(await page.locator('.puente-ctx').count() >= 1, 'handoff block folded in Gemini chat')
        check(await page.locator('side-navigation-v2 a[href="/app/g123"] .puente-badge').count() == 1, 'C+G badge in Gemini sidebar')
        check(await page.locator('#puente-ia >> .s.on').inner_text() == 'Gemini', 'Gemini segment active after switch')
        await page.screenshot(path=CAPT + '/f05_gemini.png')

        # 4) Mensaje normal en Gemini: sale tal cual
        await page.click('.ql-editor')
        await page.keyboard.type('¿Y el domingo?')
        await page.keyboard.press('Enter')
        await page.wait_for_timeout(1500)
        gs = await ls(page, 'gemSent')
        check(gs[-1] == '¿Y el domingo?', 'normal Gemini message goes untouched')

        # 4b) Escribir mientras responde: el botón es el de «detener» y no es un fallo. Si de verdad falta, sí se avisa
        envio = lambda: sw.evaluate("chrome.storage.local.get('salud').then(d => ((((d.salud||{}).gemini||{}).checks||{}).send||{}).st)")
        await page.evaluate("() => { const b = document.querySelector('.send-button'); window.__b = b; b.className = 'x'; b.setAttribute('aria-label', 'Stop response'); }")
        await page.click('.ql-editor'); await page.keyboard.type('otra cosa'); await page.wait_for_timeout(6500)
        check(await envio() != 'fallo', f'escribir mientras responde no da un fallo falso {await envio()}')
        await page.evaluate("() => window.__b.setAttribute('aria-label', 'x')")
        await page.keyboard.type(' más'); await page.wait_for_timeout(2500); check(await envio() != 'fallo', 'no se da por perdido a la primera')
        await page.wait_for_timeout(4500); check(await envio() == 'fallo', f'si el botón falta de verdad, se apunta {await envio()}')
        await page.evaluate("() => { window.__b.className = 'send-button'; window.__b.setAttribute('aria-label', 'Send message'); }")
        await page.keyboard.type('!'); await page.wait_for_timeout(1500); check(await envio() == 'ok', f'y al volver, queda bien {await envio()}')
        await page.keyboard.press('Control+a'); await page.keyboard.press('Backspace')

        # 5) Claude se renueva -> pregunta si vuelve; con «Sí», a Claude con lo hablado en Gemini adjunto, sin enviar
        await sw.evaluate("chrome.storage.local.get('limits').then(d => { const l=d.limits||{}; delete l.claude; return chrome.storage.local.set({limits:l}); })")
        await page.wait_for_selector('#puente-ia >> #banner:not([hidden])', timeout=40000); await page.wait_for_timeout(6000)
        bt = await page.locator('#puente-ia >> #banner').inner_text()
        check('Claude vuelve a tener uso' in bt and '¿Volvemos a Claude con esta conversación?' in bt and page.url.startswith('https://gemini.google.com/'), 'cuando Claude vuelve, pregunta y no se mueve sola: ' + bt.replace('\n', ' | ')[:120])
        await page.screenshot(path=CAPT + '/f05b_vuelve.png')
        await page.click('#puente-ia >> #bgo')
        await page.wait_for_url('https://claude.ai/chat/abc', timeout=40000)
        await page.wait_for_timeout(4000)
        att = await page.evaluate('window.__att')
        a2 = [a for a in att if a['name'] == 'Conversacion con Gemini.txt']
        check(bool(a2), 'back on Claude: Gemini part attached as file')
        if a2:
            t = a2[0]['text']
            check('Gemini: Respuesta de Gemini de prueba.' in t and 'Yo: ¿Y el domingo?' in t, 'attachment has the Gemini turns')
            check('[Lo que sabéis de mí' not in t, 'no repeated memory block when returning to linked chat')
            check('Yo: ¿Y mañana qué hago?' in t, 'attachment includes the question asked in Gemini')
        check(await ls(page, 'claudeSent') == [], 'nothing sent automatically on Claude')
        check(not (await st('away')).get('away'), 'away cleared after coming back')
        check(await page.locator('nav a[href="/chat/abc"] .puente-badge').count() == 1, 'C+G badge in Claude sidebar')
        await page.screenshot(path=CAPT + '/f06_back_claude.png')

        # 6) Claude sin uso: el Enter no se para nunca. Claude lo rechaza, la app pregunta; «No» y no insiste;
        #    al volver a escribir, pregunta otra vez; «Sí» y el mensaje sale en Gemini (chat enlazado)
        for modo, texto in (('enseña', 'hola desde claude'), ('pierde', 'otra vez desde claude')):
            await page.evaluate("m => localStorage.setItem('sinUso', m)", modo); await page.reload(); await page.wait_for_timeout(3000)
            antes = len(await ls(page, 'claudeSent'))
            await page.click('.ProseMirror'); await page.keyboard.press('Control+a'); await page.keyboard.press('Delete')
            await page.keyboard.type(texto); await page.keyboard.press('Enter'); await page.wait_for_timeout(1500)
            cs = await ls(page, 'claudeSent')
            check(len(cs) == antes + 1 and cs[-1]['t'].startswith(texto), f'{modo}: el Enter llega a Claude, sin pararlo ni pulsarlo dos veces')
            bt = await page.locator('#puente-ia >> #banner').inner_text() if await page.locator('#puente-ia >> #banner').is_visible() else ''
            check('¿Seguimos en Gemini?' in bt and 'tu mensaje' in bt, f'{modo}: al decir Claude que no hay uso, pregunta: ' + bt.replace('\n', ' | ')[:120])
            if modo == 'enseña':
                await page.click('#puente-ia >> #bno'); await page.wait_for_timeout(500)
                await page.evaluate("() => { const d=document.createElement('div'); d.innerHTML='<span>5-hour limit reached</span> <span>- resets 3:00 PM</span>'; document.querySelector('main').appendChild(d); }")
                await page.wait_for_timeout(1500)
                check(not await page.locator('#puente-ia >> #banner').is_visible() and page.url == 'https://claude.ai/chat/abc', 'con «No, me quedo» se cierra y no insiste mientras no escribas')
                continue
            await page.click('#puente-ia >> #bgo')
            await page.wait_for_url('https://gemini.google.com/app/g123', timeout=20000)
            await page.wait_for_timeout(2500)
            gs = await ls(page, 'gemSent')
            check(gs[-1].rstrip().endswith(texto) and gs[-1].startswith(MARK), f'{modo}: con «Sí» el mensaje sale en el chat enlazado de Gemini: ' + repr([x[:80]+'…'+x[-60:] for x in gs[-2:]]))
            check('hola desde claude' in gs[-1] and gs[-1].count('hola desde claude') == 1, 'lleva lo que quedó en Claude, una sola vez')
            check('[Lo que sabéis de mí' not in gs[-1], 'no repeated memory in linked chat')
        enviados_antes = len(cs)   # lo que se mandó en Claude en el paso 6
        await sw.evaluate("chrome.storage.local.get('limits').then(d => { const l=d.limits||{}; delete l.claude; return chrome.storage.local.set({limits:l}); })")

        # 7) Gemini se agota con una pregunta escrita y Claude disponible -> pregunta; con «Sí», a Claude, pregunta escrita, sin enviar
        await sw.evaluate("chrome.storage.local.get('limits').then(d => { const l=d.limits||{}; delete l.claude; return chrome.storage.local.set({limits:l}); })")
        await page.goto('https://gemini.google.com/app/g123')
        await page.wait_for_timeout(3000)
        # si salta el aviso de volver a Claude, lo cancelamos para probar el límite de Gemini
        if await page.locator('#puente-ia >> #banner').is_visible():
            await page.click('#puente-ia >> #bno')
        await page.click('.ql-editor')
        await page.keyboard.type('pregunta pendiente')
        await page.evaluate("""() => { const d=document.createElement('div'); d.textContent="You've reached your limit for 3.1 Pro. Your limit resets at 6:00 PM."; document.querySelector('main').appendChild(d); }""")
        try: await page.wait_for_function("() => (document.querySelector('#puente-ia').shadowRoot.querySelector('#banner').innerText || '').includes('Seguimos en Claude')", timeout=5000)
        except Exception: pass
        bt = await page.locator('#puente-ia >> #banner').inner_text() if await page.locator('#puente-ia >> #banner').is_visible() else ''
        check('uso de Gemini hasta' in bt and '18:00' in bt and 'las sábado' not in bt and '¿Seguimos en Claude?' in bt and page.url.startswith('https://gemini.google.com/'), 'si se acaba Gemini, también pregunta: ' + bt.replace('\n', ' | ')[:120])
        await page.click('#puente-ia >> #bgo')
        await page.wait_for_url('https://claude.ai/chat/abc', timeout=20000)
        await page.wait_for_timeout(4000)
        comp = await page.evaluate("document.querySelector('.ProseMirror').innerText.trim()")
        check(comp == 'pregunta pendiente', 'question left written in Claude composer: ' + repr(comp[:60]))
        att = await page.evaluate('window.__att')
        check(any(a['name'] == 'Conversacion con Gemini.txt' and 'Vengo de Gemini' in a['text'] for a in att), 'Gemini context attached in Claude after Gemini limit')
        check(len(await ls(page, 'claudeSent')) == enviados_antes, 'still nothing sent on Claude')

        # 7b) Abrir Claude sin uso: pregunta si vas a Gemini, y no te lleva sola
        await sw.evaluate("chrome.storage.local.set({limits:{claude:{at:Date.now(), resetAt:Date.now()+3600000}}})")
        await page.goto('https://claude.ai/new'); await page.evaluate("localStorage.removeItem('sinUso')"); await page.wait_for_timeout(6000)
        bt = await page.locator('#puente-ia >> #banner').inner_text() if await page.locator('#puente-ia >> #banner').is_visible() else ''
        check('Claude sigue sin uso' in bt and '¿Vamos a Gemini?' in bt and page.url == 'https://claude.ai/new', 'al abrir Claude sin uso, pregunta y no se mueve: ' + bt.replace('\n', ' | ')[:100])
        await page.click('#puente-ia >> #bno'); await page.wait_for_timeout(500)
        check(not await page.locator('#puente-ia >> #banner').is_visible() and page.url == 'https://claude.ai/new', 'con «No» te quedas en Claude')

        # 8) Ya no hay botón Auto/Manual. Llevar un chat no enlazado con ⇄
        await sw.evaluate("chrome.storage.local.set({limits:{}})")
        await page.goto('https://claude.ai/chat/zzz')
        await page.wait_for_timeout(3000)
        check(not await page.locator('#puente-ia >> #mode').count() and 'Manual' not in await page.locator('#puente-ia >> #bar').inner_text(), 'ya no sale el botón Auto/Manual')
        await page.click('#puente-ia >> #carry')
        await page.wait_for_url('https://gemini.google.com/app', timeout=15000)
        await page.wait_for_timeout(3000)
        chip = await page.locator('#puente-ia >> #chip').inner_text()
        check('irá junto a tu próximo mensaje' in chip, 'chip says context goes with next message: ' + chip)
        await page.click('.ql-editor')
        await page.keyboard.type('sigue')
        await page.keyboard.press('Enter')
        await page.wait_for_timeout(2500)
        gs = await ls(page, 'gemSent')
        check(gs[-1].startswith(MARK) and 'Sigo aquí una conversación' in gs[-1] and gs[-1].rstrip().endswith('sigue') and 'Es un tope de mensajes' in gs[-1], 'carried chat context prepended to user message in Gemini: ' + repr([x[:80]+'…'+x[-60:] for x in gs[-2:]]))
        await page.wait_for_timeout(1000)
        chats = (await st('chats')).get('chats', {})
        check(any(c.get('claude') == '/chat/zzz' and (c.get('gemini') or '').startswith('/app/g') for c in chats.values()), 'carried chat linked on Gemini: ' + str([(c.get('claude'), c.get('gemini')) for c in chats.values()]))

        # 9) Chat nuevo en Gemini: la memoria va con el primer mensaje
        await page.goto('https://gemini.google.com/app')
        await page.wait_for_timeout(3000)
        check(await page.locator('#puente-ia >> #chip').is_hidden(), 'chat nuevo de Gemini: sin avisos')
        await page.click('.ql-editor')
        await page.keyboard.type('hola')
        await page.keyboard.press('Enter')
        await page.wait_for_timeout(2000)
        gs = await ls(page, 'gemSent')
        check(gs[-1].startswith('hola') and MARK in gs[-1] and '(Claude) Le gusta correr' in gs[-1], 'chat nuevo de Gemini: tu mensaje va delante y lo que se sabe de ti detrás: ' + repr([x[:80]+'…'+x[-60:] for x in gs[-1:]]))
        v = await page.evaluate("(() => { const v = x => x.nodeType === 3 ? x.data : x.nodeType === 1 && x.getClientRects().length ? [...x.childNodes].map(v).join('') : ''; return v(document.getElementById('h')) })()")
        check('Puente' not in v and 'Nota de mi app' not in v and 'Recordar' not in v and 'Instrucción' not in v and 'hola' in v, 'y en Gemini no se ve nada de eso ' + repr(v[:200]))
        async def gem():
            m = (await st('mem')).get('mem', []); return {(x['text'], x.get('k')) for x in m if x['by'] == 'gemini'}
        for _ in range(30):
            if len(await gem()) >= 3: break
            await page.wait_for_timeout(300)
        check({('Se llama Marcos', 'd'), ('Usa ejemplos', 'i')} <= await gem(), f'Gemini cuenta lo que sabe de ti, instrucciones incluidas, y se guarda solo {await gem()}')
        await page.screenshot(path=CAPT + '/f_gemini_memoria.png')
        await page.goto('https://gemini.google.com/app'); await page.wait_for_timeout(3500); await page.click('.ql-editor'); await page.keyboard.type('me he comprado una bici'); await page.keyboard.press('Enter'); await page.wait_for_timeout(5000)
        gs = await ls(page, 'gemSent'); check('todo lo que ya sabes' not in gs[-1] and 'Usa ejemplos' in gs[-1], 'la segunda vez ya no se le pide la lista')
        check(any(x[0] == 'Tiene una bici nueva' for x in await gem()), 'lo nuevo que le cuentas también se guarda')
        # memoria guardada por Gemini
        await page.goto('https://gemini.google.com/app/xyz')
        await page.wait_for_timeout(6000)
        mem = (await st('mem')).get('mem', [])
        check(any(m['text'] == 'Vive cerca de Madrid' and m['by'] == 'gemini' for m in mem), 'memory captured from Gemini with author gemini')
        # selección -> tú
        box = await page.locator('message-content p').first.bounding_box()
        await page.mouse.move(box['x'] + 2, box['y'] + box['height'] / 2)
        await page.mouse.down()
        await page.mouse.move(box['x'] + box['width'] - 2, box['y'] + box['height'] / 2, steps=8)
        await page.mouse.up()
        await page.wait_for_timeout(300)
        await page.click('#puente-ia >> #pill')
        await page.wait_for_timeout(500)
        mem = (await st('mem')).get('mem', [])
        check(any('Pedriza' in m['text'] and m['by'] == 'tu' for m in mem), 'selected text saved with author tú')
        check(not await page.locator('#puente-ia >> #banner').is_visible(), 'Gemini sidebar text does not trigger limit')

        # 10) Actualizaciones
        gcount = len(await ls(page, 'gemSent'))
        await sw.evaluate("checkUpdate()")
        await page.reload()
        await page.wait_for_timeout(4000)
        check(await page.locator('#puente-ia >> #dot').is_visible(), 'update dot shown on menu')
        await page.click('#puente-ia >> #menu')
        await page.wait_for_timeout(500)
        check('9.9.9' in await page.locator('#puente-ia >> #pbody').inner_text(), 'panel shows new version notice')
        await page.screenshot(path=CAPT + '/f07_update.png')
        await page.click('#puente-ia >> [data-tab=chats]')
        await page.wait_for_timeout(400)
        ctext = await page.locator('#puente-ia >> #pbody').inner_text()
        check('Plan running' in ctext and 'Abrir en Gemini' in ctext, 'shared chats list')
        await page.screenshot(path=CAPT + '/f08_chats.png')
        await page.click('#puente-ia >> #close')

        # 11) Proyecto enlazado
        await page.goto('https://claude.ai/project/p1')
        await page.wait_for_timeout(3500)
        await page.click('#puente-ia >> #menu')
        await page.click('#puente-ia >> [data-tab=proj]')
        await page.wait_for_timeout(400)
        await page.click('#puente-ia >> #plinkgo')
        await page.wait_for_timeout(600)
        pr = (await st('projects')).get('projects', [])
        check(any(x.get('claude') == '/project/p1' and x.get('name') == 'Proyecto Viaje' for x in pr), 'Claude project linked: ' + str(pr))
        await page.screenshot(path=CAPT + '/f09_proj.png')
        await page.click('#puente-ia >> #close')

        # 12) Cambiar desde un chat nuevo: solo cambia de IA
        n_before = gcount
        await page.goto('https://claude.ai/new')
        await page.wait_for_timeout(3000)
        await page.click('#puente-ia >> .s[data-site=gemini]')
        await page.wait_for_url('https://gemini.google.com/app', timeout=10000)
        await page.wait_for_timeout(2500)
        g2=await ls(page, 'gemSent'); check(len(g2) == n_before, 'plain switch sends nothing: ' + repr([x[:80] for x in g2[n_before:]]))
        check(not (await st('pending')).get('pending'), 'no pending handoff after plain switch')


        # 13) Revisión propia e informes a GitHub
        check(issues() == [], 'no reports while everything works: ' + str([i.get('title') for i in issues()]))
        await page.goto('https://claude.ai/chat/abc')
        await page.wait_for_timeout(10000)
        sal = (await st('salud')).get('salud', {})
        cc = sal.get('claude', {}).get('checks', {})
        check(all(cc.get(k, {}).get('st') == 'ok' for k in ['composer', 'user', 'ai', 'fileInput']), 'health check all ok on Claude: ' + str({k: v.get('st') for k, v in cc.items()}))
        gc = sal.get('gemini', {}).get('checks', {})
        check(gc.get('enviar', {}).get('st') == 'ok' and gc.get('insertar', {}).get('st') == 'ok', 'Gemini send verified as working: ' + str({k: v.get('st') for k, v in gc.items()}))
        check(not await page.locator('#puente-ia >> #wdot').is_visible(), 'no warning dot when healthy')
        # llave de GitHub
        await page.click('#puente-ia >> #menu')
        await page.click('#puente-ia >> [data-tab=cfg]')
        await page.wait_for_timeout(500)
        ptxt = await page.locator('#puente-ia >> #pbody').inner_text()
        check('Estado en Claude' in ptxt and 'caja de texto' in ptxt, 'Estado section shown in settings')
        await page.fill('#puente-ia >> #ghtok', 'llave-mala')
        await page.click('#puente-ia >> #ghsave')
        await page.wait_for_timeout(1500)
        check((await st('gh'))['gh'].get('status') == 'error', 'bad key rejected')
        await page.fill('#puente-ia >> #ghtok', 'llave-de-prueba')
        await page.click('#puente-ia >> #ghsave')
        await page.wait_for_timeout(1500)
        gh = (await st('gh'))['gh']
        check(gh.get('status') == 'ok' and gh.get('repo', '').endswith('/claude-gemini-informes'), 'good key saved: ' + str({k: v for k, v in gh.items() if k != 'token'}))
        await page.screenshot(path=CAPT + '/f10_estado.png')
        await page.click('#puente-ia >> #close')
        # plan B: funciona, pero avisa
        await page.goto('https://claude.ai/chat/abc?v=planb')
        await page.wait_for_timeout(3000)
        await page.click('.ProseMirror')
        await page.keyboard.type('probando')
        await page.wait_for_timeout(9000)
        cc = (await st('salud'))['salud']['claude']['checks']
        check(cc.get('user', {}).get('st') == 'aviso' and cc.get('send', {}).get('st') == 'aviso', 'plan B detected as warning: ' + str({k: (v.get('st'), v.get('como')) for k, v in cc.items()}))
        avisos = [i for i in issues() if i['title'].startswith('[aviso]')]
        check(len(avisos) >= 1, 'warning report posted: ' + str([i['title'] for i in issues()]))
        await page.keyboard.press('Control+a'); await page.keyboard.press('Delete')
        # roto: no se encuentra, se avisa
        await page.goto('https://claude.ai/chat/abc?v=roto')
        await page.wait_for_timeout(21000)
        cc = (await st('salud'))['salud']['claude']['checks']
        check(cc.get('user', {}).get('st') == 'fallo', 'broken piece detected: ' + str({k: v.get('st') for k, v in cc.items()}))
        fallos = [i for i in issues() if i['title'].startswith('[fallo]')]
        check(len(fallos) == 1 and 'tus mensajes' in fallos[0]['title'], 'failure report posted: ' + str([i['title'] for i in issues()]))
        check(await page.locator('#puente-ia >> #wdot').is_visible(), 'warning dot shown on menu')
        if fallos:
            b = fallos[0]['body']
            check('Estructura de la página' in b and 'mensaje: sin texto' in b and 'editable' in b, 'report has page structure')
            secretos = ['Marcos', 'correr', 'montaña', 'Plan running', 'Proyecto Viaje', 'explicación', 'probando', 'Respuesta de Claude', 'llego al', 'Explícame', 'tope de mensajes']
            check(not any(x in b for x in secretos), 'report has no chat text: ' + str([x for x in secretos if x in b]))
            check(len(b) < 65000, 'report fits in a GitHub issue')
        # no se repite
        n = len(issues())
        await page.reload()
        await page.wait_for_timeout(21000)
        check(len(issues()) == n, 'same failure not reported twice')
        # Gemini roto también se detecta
        await page.goto('https://gemini.google.com/app/g123?v=roto')
        await page.wait_for_timeout(21000)
        gc = (await st('salud'))['salud']['gemini']['checks']
        check(gc.get('user', {}).get('st') == 'fallo', 'broken Gemini piece detected: ' + str({k: v.get('st') for k, v in gc.items()}))
        gi = [i for i in issues() if i['title'].startswith('[fallo] Gemini')]
        check(bool(gi), 'Gemini failure reported')
        if gi:
            secretos = ['Pedriza', 'Madrid', 'domingo', 'sigue', 'hola', 'Vengo de Claude', 'Respuesta de Gemini', 'Rutas', 'Marcos']
            check(not any(x in gi[0]['body'] for x in secretos), 'Gemini report has no chat text: ' + str([x for x in secretos if x in gi[0]['body']]))
            check('send-button' in gi[0]['body'] and 'Send message' in gi[0]['body'], 'Gemini report keeps composer buttons for diagnosis')
        await page.screenshot(path=CAPT + '/f11_gemini_roto.png')

        print('ERRORS:', [e for e in errs if 'net::ERR' not in e and 'Failed to load resource' not in e])
        await ctx.close()
    shutil.rmtree(ud, ignore_errors=True)
    print('\nFAILS:', len(fails))
    for f in fails: print(' -', f)

if __name__ == '__main__':
    os.makedirs(CAPT, exist_ok=True)
    srv = arrancar_servidor()
    try:
        asyncio.run(main())
    finally:
        srv.terminate()
    print('Capturas en', CAPT)
    sys.exit(1 if fails else 0)
