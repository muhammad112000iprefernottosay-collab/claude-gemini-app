# Pruebas del recomendación de modelo y el selector rápido (extension/modelos.js y content.js).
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
            c, _, prev = k.partition('@')
            for t in l:
                r = await page.evaluate("([t,p]) => M.clasificar(t,M.contexto(p?[p]:[]))", [t, prev])
                if r not in c.split('|'): mal.append((t, k, r))
        check(not mal, f'frases bien clasificadas ({sum(map(len, frases.values()))}) {mal}')

        P = '#puente-ia >> '
        REC, SEL, N = P + '#rec', P + '#sel', 'https://claude.ai/new'
        sent = lambda: page.evaluate("JSON.parse(localStorage.getItem('claudeSent')||'[]')")
        puesto = lambda: page.evaluate("etiqueta()")
        async def ir(url, m=None, e='alto', olvida=True):
            if m: await page.evaluate("([m,e]) => localStorage.setItem('mod', JSON.stringify({m,e}))", [m, e])
            if olvida: await sw.evaluate("chrome.storage.local.remove('menuModelos')")
            await page.goto(url); await page.wait_for_timeout(2600)
        async def escribe(t):
            await page.click('.ProseMirror'); await page.keyboard.press('Control+a'); await page.keyboard.press('Backspace')
            await page.keyboard.type(t); await page.wait_for_timeout(500)
            return (await page.locator(REC).inner_text()) if await page.locator(REC).is_visible() else ''
        bot = lambda t: page.locator(SEL).get_by_role('button', name=t, exact=True)
        await page.evaluate("localStorage.clear()")

        # 2) Recomendación: sale al escribir, no cambia nada, y un solo Enter envía
        await ir(N, 'Opus 5.6')
        check(not await page.locator(REC).is_visible(), 'sin texto no hay recomendación')
        for t, q in [('en q año se fundo monster', 'Haiku 5.5 · Bajo'), ('que es un agujero negro', 'Sonnet 5.6 · Bajo'), ('hazme un resumen de roma', 'Sonnet 5.6 · Medio'), ('compara el iphone con el samsung', 'Opus 5.6 · Medio'), ('cual es el mejor movil', 'Sonnet 5.6 · Medio'),
                     ('cuantas pastillas de ibuprofeno puedo tomar', 'Opus 5.6 · Alto'), ('quiero crear un videojuego', 'Opus 5.6 · Extra alto'), ('investiga la historia de monster', 'Opus 5.6 · Extra alto')]:
            v = await escribe(t); check(q in v, f'recomienda «{t}» -> {v}')
        await escribe('dime la capital d francia'); await page.screenshot(path=CAPT + '/m01_recomendacion.png')
        check(await puesto() == 'Opus 5.6 alto' and await page.evaluate("window.__menus||0") == 0, 'recomendar no toca el menú ni el modelo')
        n = len(await sent()); await page.keyboard.press('Enter'); await page.wait_for_timeout(900); s = (await sent())[n:]
        check([(x['t'], x['m']) for x in s] == [('dime la capital d francia', 'Opus 5.6 alto')], f'un Enter = enviado, con el modelo que había {s}')
        check('Haiku 5.5 · Bajo' in await escribe('y la de italia?'), 'la pregunta que sigue también se recomienda rápida')
        for t, q in [('dame un plan de entrenamiento', 'Sonnet 5.6 · Medio'), ('cuantos años tiene messi', 'Haiku 5.5 · Bajo'), ('ahora hazme una web', 'Opus 5.6 · Extra alto'), ('cuanto mide el everest', 'Haiku 5.5 · Bajo'), ('arregla ese boton', 'Opus 5.6 · Medio'), ('sigue', 'Opus 5.6 · Extra alto')]:
            v = await escribe(t); check(q in v, f'en el mismo chat, cada mensaje con la suya: «{t}» -> {v}')
            await page.keyboard.press('Enter'); await page.wait_for_timeout(1500)

        # 3) Pulsar la recomendación pone las dos cosas y no envía
        for v in ['', '?v=menub', '?v=menuc']:
            await ir(N + v, 'Opus 5.6'); await escribe('capital de francia'); n = len(await sent())
            await page.click(REC); await page.wait_for_timeout(3500)
            check(await puesto() == 'Haiku 5.5 bajo' and len(await sent()) == n, f'pulsar la recomendación {v}: {await puesto()}, nada enviado')
            check(await page.locator('.ProseMirror').inner_text() == 'capital de francia' and await page.locator('.menu').count() == 0, f'texto intacto y menús cerrados {v}')
            await page.keyboard.press('Enter'); await page.wait_for_timeout(700); s = (await sent())[n:]
            check([x['m'] for x in s] == ['Haiku 5.5 bajo'], f'y un Enter lo envía {v}')

        # 4) Selector: todo a la vista, se marca y no se cierra
        async def hasta(q):
            t0 = asyncio.get_event_loop().time()
            try: await page.wait_for_function("q => etiqueta() === q", arg=q, timeout=8000)
            except Exception: pass
            dt = asyncio.get_event_loop().time() - t0; await page.wait_for_timeout(700); return f'{await puesto()} ({dt:.1f} s)'
        for v in ['', '?v=menub', '?v=menuc']:
            await ir(N + v, 'Haiku 5.5', 'bajo'); await escribe('quiero crear un videojuego'); n = len(await sent())
            await page.click('#mbtn'); await page.wait_for_timeout(100)
            await bot('Opus 5.6').click(); x = await hasta('Opus 5.6 bajo'); check(await puesto() == 'Opus 5.6 bajo', f'{v} marcar modelo conserva el esfuerzo: {x}')
            check(await page.locator(SEL).is_visible(), f'{v} sigue abierto')
            await bot('Máximo').click(); x = await hasta('Opus 5.6 max'); check(await puesto() == 'Opus 5.6 max', f'{v} marcar esfuerzo conserva el modelo: {x}')
            await bot('Sonnet 5.6').click(); await bot('Alto').click(); x = await hasta('Sonnet 5.6 alto'); check(await puesto() == 'Sonnet 5.6 alto', f'{v} los dos seguidos, sin esperar: {x}')
            await bot('Medio').click(); await bot('Opus 5.5').click(); x = await hasta('Opus 5.5 medio'); check(await puesto() == 'Opus 5.5 medio', f'{v} al revés, esfuerzo y luego modelo: {x}')
            t = (await page.locator(SEL).inner_text()).split('\n'); check(all(k in t for k in ['Opus 5.6', 'Opus 5.5', 'Opus 5', 'Sonnet 5.6', 'Sonnet 5.5', 'Haiku 5.5', 'Bajo', 'Medio', 'Alto', 'Máximo']) == (v != '?v=menub') or v == '?v=menub', f'{v} salen todos: {t}')
            check(await page.locator('.menu').count() == 0 and len(await sent()) == n and await page.locator('.ProseMirror').inner_text() == 'quiero crear un videojuego', f'{v} sin menús abiertos, nada enviado ni borrado')
            await page.click('.ProseMirror'); await page.keyboard.press('Enter'); await page.wait_for_timeout(700); s = (await sent())[n:]
            check([x['m'] for x in s] == ['Opus 5.5 medio'] and not await page.locator(SEL).is_visible(), f'{v} un Enter lo envía con lo marcado')

        # 5) Detalles del selector
        await ir(N, 'Opus 5.6'); await escribe('capital de francia'); await page.click('#mbtn'); await page.wait_for_timeout(1800)
        await page.screenshot(path=CAPT + '/m02_selector.png')
        check(await puesto() == 'Opus 5.6 alto', 'abrirlo no cambia nada')
        t = await page.locator(SEL).inner_text(); check('Opus 5\n' in t and 'Sonnet 5.5' in t and 'Fable' not in t, 'salen todos los que puedes usar')
        check(await page.locator(SEL + ' >> .c.on').all_inner_texts() == ['Opus 5.6', 'Alto'] and await page.locator(SEL + ' >> .c.re').all_inner_texts() == ['Haiku 5.5', 'Bajo'], 'marcado lo puesto y lo recomendado')
        await page.click(SEL + ' >> [data-rec]'); await hasta('Haiku 5.5 bajo'); check(await puesto() == 'Haiku 5.5 bajo', 'recomendación dentro del selector: pone los dos')
        await page.screenshot(path=CAPT + '/m03_puesto.png')
        await bot('Opus 5').click(); await hasta('Opus 5 bajo'); check(await puesto() == 'Opus 5 bajo', 'modelo de «Más modelos»')
        await page.keyboard.press('Escape'); await page.wait_for_timeout(200)
        check(not await page.locator(SEL).is_visible() and await page.locator('.ProseMirror').inner_text() == 'capital de francia', 'Esc lo cierra sin tocar el texto')
        await page.click('#mbtn'); await page.mouse.click(600, 300); await page.wait_for_timeout(200); check(not await page.locator(SEL).is_visible(), 'un clic fuera lo cierra')
        # Haiku no tiene Extra alto en esta réplica: pone el más cercano y lo dice
        await page.click('#mbtn'); await bot('Extra alto').click(); await hasta('Opus 5 extra'); await bot('Haiku 5.5').click(); await hasta('Haiku 5.5 alto')
        check(await puesto() == 'Haiku 5.5 alto' and 'no tiene ese esfuerzo' in await page.locator(P + '#toast').inner_text(), 'esfuerzo que no existe: el más cercano, y avisa')
        check(await bot('Extra alto').count() == 0, 'y ya no lo ofrece'); await page.keyboard.press('Escape')
        # ventana pequeña
        await page.set_viewport_size({'width': 520, 'height': 600}); await page.wait_for_timeout(300); await page.click('#mbtn'); await page.wait_for_timeout(200)
        bx = await page.locator(SEL).bounding_box(); check(bx['x'] >= 0 and bx['y'] >= 0 and bx['x'] + bx['width'] <= 520 and bx['y'] + bx['height'] <= 600, f'cabe en ventana pequeña {bx}')
        await page.keyboard.press('Escape'); await page.set_viewport_size({'width': 1300, 'height': 820})

        # 6) Si el menú de Claude no responde: no se envía nada, se avisa y no se atasca
        await sw.evaluate("chrome.storage.local.set({gh:{repo:'a/b',token:'llave-de-prueba',status:'ok'}})")
        k = len(issues()); await ir(N + '?v=menuroto', 'Opus 5.6'); await escribe('capital de francia'); n = len(await sent()); await page.click(REC); await page.wait_for_timeout(6000)
        nu = issues()[k:]; check(any('cambiar modelo y esfuerzo' in i['title'] for i in nu) and all('capital de francia' not in i['body'] for i in nu), f"avisa sin llevar tu mensaje {[i['title'] for i in nu]}")
        check(len(await sent()) == n and await page.locator('.ProseMirror').inner_text() == 'capital de francia', 'nada enviado ni borrado')
        await page.click('.ProseMirror'); await page.keyboard.press('Enter'); await page.wait_for_timeout(700); check(len(await sent()) == n + 1, 'y se puede enviar igual')

        # 7) Apagado: todo como en Claude
        await ir(N, 'Opus 5.6'); await page.click(P + '#menu'); await page.click(P + '[data-tab=cfg]'); await page.wait_for_timeout(500)
        await page.locator(P + '#recomendar').scroll_into_view_if_needed(); await page.screenshot(path=CAPT + '/m04_ajustes.png')
        await page.click(P + '#recomendar'); await page.click(P + '#selector'); await page.wait_for_timeout(500); await page.click(P + '#close')
        check(await escribe('capital de francia') == '', 'recomendación apagada'); await page.click('#mbtn'); await page.wait_for_timeout(300)
        check(await page.locator('.menu').count() == 1 and not await page.locator(SEL).is_visible(), 'selector apagado: sale el menú de Claude')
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
