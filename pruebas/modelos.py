# Pruebas del modelo y esfuerzo automáticos (extension/modelos.js y content.js).
# Uso:  python3 -I pruebas/modelos.py       (termina con «FAILS: 0» si todo va bien)
import asyncio, json, os, sys, tempfile, shutil
AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import probar
from probar import check, fails, EXT, CAPT, issues
from playwright.async_api import async_playwright

async def main():
    ud = tempfile.mkdtemp()
    async with async_playwright() as p:
        ctx = await p.chromium.launch_persistent_context(ud, executable_path='/usr/bin/google-chrome', headless=False,
            args=['--headless=new', '--no-sandbox', f'--disable-extensions-except={EXT}', f'--load-extension={EXT}', '--no-proxy-server', '--ignore-certificate-errors',
                  '--host-resolver-rules=MAP claude.ai:443 127.0.0.1:8443, MAP gemini.google.com:443 127.0.0.1:8443, MAP raw.githubusercontent.com:443 127.0.0.1:8443, MAP api.github.com:443 127.0.0.1:8443, MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'],
            viewport={'width': 1300, 'height': 820}, ignore_https_errors=True)
        sw = ctx.service_workers[0] if ctx.service_workers else await ctx.wait_for_event('serviceworker', timeout=15000)
        errs = []
        page = await ctx.new_page()
        page.on('pageerror', lambda e: errs.append(str(e)))
        # 1) Clasificador
        frases = json.load(open(AQUI + '/frases.json', encoding='utf-8'))
        await page.goto('https://claude.ai/new'); await page.add_script_tag(content='var PIEZAS={};' + open(EXT + '/modelos.js', encoding='utf-8').read() + ';window.M=MODELOS')
        mal = []
        for k, l in frases.items():
            c, _, enp = k.partition('@')
            for t in l:
                r = await page.evaluate("([t,p]) => M.clasificar(t,{enPuntual:p})", [t, bool(enp)])
                if r not in c.split('|'): mal.append((t, k, r))
        check(not mal, f'frases bien clasificadas ({sum(map(len, frases.values()))}) {mal}')

        E = '#puente-ia >> #elige'
        sent = lambda: page.evaluate("JSON.parse(localStorage.getItem('claudeSent')||'[]')")
        async def ir(url, m=None, e='alto'):
            if m: await page.evaluate("([m,e]) => localStorage.setItem('mod', JSON.stringify({m,e}))", [m, e]); await sw.evaluate("chrome.storage.local.remove('modelos')")
            await page.goto(url); await page.wait_for_timeout(2600)
        async def di(t, espera=2200):
            n = len(await sent())
            await page.click('.ProseMirror'); await page.keyboard.type(t); await page.keyboard.press('Enter')
            await page.wait_for_timeout(espera); s = await sent()
            return s[n:]
        async def caso(nombre, t, m):
            s = await di(t); check(len(s) == 1 and s[0]['t'] == t and s[0]['m'] == m, f'{nombre}: {s}')
        N = 'https://claude.ai/new'
        await page.evaluate("localStorage.clear()")

        # 2) Pregunta concreta -> ligero; sigue; luego trabajo grande en el mismo chat -> pregunta y vuelve
        await ir(N, 'Opus 5.5')
        await caso('dato', 'dime la capital d francia', 'Haiku 5.5 bajo')
        await caso('seguir en el mismo chat', 'y la de italia?', 'Haiku 5.5 bajo')
        await caso('sencilla sube solo hasta Sonnet', 'que es un agujero negro', 'Sonnet 5.6 medio')
        check(await di('vale ahora hazme un videojuego') == [] and await page.locator(E).is_visible(), 'trabajo grande: pregunta y no envía')
        check('Seguir con Opus 5.5 · Alto' in await page.locator(E).inner_text(), 'ofrece seguir con el modelo del usuario')
        await page.screenshot(path=CAPT + '/m01_elige.png')
        n = len(await sent()); await page.keyboard.press('Enter'); await page.wait_for_timeout(2200); s = (await sent())[n:]
        check([(x['t'], x['m']) for x in s] == [('vale ahora hazme un videojuego', 'Opus 5.5 alto')], f'Enter sigue con el del usuario y envía una vez: {s}')
        await caso('ese chat ya no baja', 'cual fue el goty del 2005', 'Opus 5.5 alto')
        check(await page.locator('.menu').count() == 0, 'no queda ningún menú abierto')

        # 3) Duda tras pregunta rápida en otro chat -> vuelve al del usuario
        await ir(N); await caso('otra rápida', 'cuanto mide el everest', 'Haiku 5.5 bajo')
        await ir(N); await caso('duda: vuelve al tuyo', 'cuantas pastillas de ibuprofeno puedo tomar', 'Opus 5.5 alto')
        # chat antiguo con el modelo bajado por otro chat
        await ir(N); await caso('rápida', 'cuanto mide el everest', 'Haiku 5.5 bajo')
        await ir('https://claude.ai/chat/abc'); await caso('chat antiguo: vuelve al tuyo', 'cuando nacio cervantes', 'Opus 5.5 alto')

        # Enter repetido y texto escrito a toda prisa: un solo envío
        await ir(N, 'Opus 5.5'); n = len(await sent()); await page.click('.ProseMirror'); await page.keyboard.type('capital de francia')
        for _ in range(4): await page.keyboard.press('Enter'); await page.wait_for_timeout(40)
        await page.keyboard.type('zz'); await page.wait_for_timeout(2500); s = (await sent())[n:]
        check([x['t'] for x in s] == ['capital de francia'], f'cuatro Enter seguidos = un mensaje {s}')

        # 4) Elegir otro, cancelar, y elegir a mano
        await ir(N, 'Sonnet 5.6', 'alto'); await di('quiero crear un videojuego')
        n = len(await sent()); await page.keyboard.press('3'); await page.wait_for_timeout(2500); s = (await sent())[n:]
        check([x['m'] for x in s] == ['Opus 5.6 max'], f'tecla 3: Opus al máximo {s}')
        await caso('no vuelve a preguntar en ese chat', 'crea tambien el menu', 'Opus 5.6 max')
        await ir(N, 'Opus 5.5'); await di('hazme una web')
        await page.keyboard.press('Escape'); await page.wait_for_timeout(300)
        check(not await page.locator(E).is_visible() and await page.locator('.ProseMirror').inner_text() == 'hazme una web', 'Esc: no envía ni borra')
        await page.click('#mbtn'); await page.click('.menu [role=menuitemradio]:has-text("Sonnet 5.6")'); await page.wait_for_timeout(1500)
        n = len(await sent()); await page.click('.ProseMirror'); await page.keyboard.press('Enter'); await page.wait_for_timeout(1500); s = (await sent())[n:]
        check([x['m'] for x in s] == ['Sonnet 5.6 alto'], f'si lo eliges tú a mano, se respeta y no pregunta {s}')

        # 5) Casos que no se tocan
        await ir(N, 'Haiku 5.5', 'bajo'); await caso('nunca sube solo', 'que es un agujero negro', 'Haiku 5.5 bajo')
        await ir('https://claude.ai/project/p1', 'Opus 5.5'); await caso('en un proyecto no baja', 'capital de francia', 'Opus 5.5 alto')
        await ir(N, 'Opus 5.5'); await page.set_input_files('input[type=file]', {'name': 'a.txt', 'mimeType': 'text/plain', 'buffer': b'x'})
        await page.wait_for_timeout(300); s = await di('que significa ubicuo'); check([x['m'] for x in s] == ['Opus 5.5 alto'], f'con archivo tuyo no baja {s}')
        await sw.evaluate("chrome.storage.local.get('cfg').then(d => chrome.storage.local.set({cfg:{...(d.cfg||{}),autoModelo:false,askGrande:false}}))")
        await ir(N, 'Opus 5.5'); await caso('apagado: dato', 'capital de francia', 'Opus 5.5 alto')
        await ir(N); await caso('apagado: grande', 'hazme una web', 'Opus 5.5 alto')
        await sw.evaluate("chrome.storage.local.get('cfg').then(d => chrome.storage.local.set({cfg:{...(d.cfg||{}),autoModelo:true,askGrande:true}}))")

        # 6) Otro diseño de menú: inglés, abre con pointerdown, submenú al pasar el ratón, sin data-testid
        B = N + '?v=menub'
        await ir(B, 'Opus 5.5'); s = await di('capital de francia', 5000); check([x['m'] for x in s] == ['Haiku 5.5 bajo'], f'menú distinto: baja {s}')
        await di('hazme una web', 1200); n = len(await sent()); await page.keyboard.press('Enter'); await page.wait_for_timeout(6000); s = (await sent())[n:]
        check([x['m'] for x in s] == ['Opus 5.5 alto'], f'menú distinto: vuelve (en «More models») {s}')

        # 7) Menú que no se abre: el mensaje sale igual, una vez, y se avisa
        await sw.evaluate("chrome.storage.local.set({gh:{repo:'a/b',token:'llave-de-prueba',status:'ok'}})")
        R = N + '?v=menuroto'; k = len(issues())
        await ir(R, 'Opus 5.5'); s = await di('capital de francia', 5000); check([x['m'] for x in s] == ['Opus 5.5 alto'], f'menú roto: se envía con el tuyo {s}')
        await page.wait_for_timeout(1500); nu = issues()[k:]
        check(any('cambiar modelo y esfuerzo' in i['title'] for i in nu), f"menú roto: aviso enviado {[i['title'] for i in nu]}")
        check(all('capital de francia' not in i['body'] for i in nu), 'el aviso no lleva el mensaje')
        await ir(R, 'Opus 5.5'); await di('hazme una web', 900); n = len(await sent()); await page.keyboard.press('2'); await page.wait_for_timeout(5000)
        s = (await sent())[n:]; check([x['m'] for x in s] == [], f'menú roto + elegir otro: no envía a ciegas {s}')

        # 8) Botón «Probar» de Ajustes
        await ir(N, 'Opus 5.5'); await page.click('#puente-ia >> #menu'); await page.click('#puente-ia >> [data-tab=cfg]'); await page.wait_for_timeout(500)
        await page.click('#puente-ia >> #mprobar'); await page.wait_for_timeout(2500)
        t = await page.locator('#puente-ia >> #mres').inner_text(); check('Todo bien' in t and 'Haiku 5.5' in t and 'Bajo' in t, 'probar: ' + t)
        check((await page.evaluate("localStorage.getItem('mod')")) == '{"m":"Opus 5.5","e":"alto"}', 'probar no cambia nada')
        await page.locator('#puente-ia >> #mprobar').scroll_into_view_if_needed(); await page.screenshot(path=CAPT + '/m02_ajustes.png')
        check(not errs, f'sin errores {errs}')
        await ctx.close()
    shutil.rmtree(ud, ignore_errors=True)
    print('\nFAILS:', len(fails))
    for f in fails: print(' -', f)

if __name__ == '__main__':
    os.makedirs(CAPT, exist_ok=True)
    srv = probar.arrancar_servidor()
    try: asyncio.run(main())
    finally: srv.terminate()
    sys.exit(1 if fails else 0)
