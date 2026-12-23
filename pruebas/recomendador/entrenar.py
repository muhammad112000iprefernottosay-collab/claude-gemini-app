# Entrena el clasificador de la recomendación y escribe extension/pesos.js.
# Uso:  python3 -I pruebas/recomendador/entrenar.py          (necesita node, numpy y scikit-learn)
# Las frases están en frases_<tipo>.txt, una por línea. NUNCA se copian de los chats del usuario.
# examen.txt no se usa para entrenar: sirve para medir. Tras cambiar frases, mira la nota que imprime.
import base64, glob, json, os, subprocess, sys
import numpy as np
from scipy.sparse import csr_matrix
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold, cross_val_predict
AQUI = os.path.dirname(os.path.abspath(__file__)); EXT = os.path.normpath(os.path.join(AQUI, '..', '..', 'extension'))
CLASES = ['d', 'f', 'n', 'p', 's', 'q', 't', 'x', 'g']

def rasgos(textos):   # los calcula el mismo código que lleva la app
    js = "const fs=require('fs');const R=new Function(fs.readFileSync(process.argv[1],'utf8')+';return RECOMENDAR')();const T=JSON.parse(fs.readFileSync(0,'utf8'));console.log(JSON.stringify(T.map(t=>[...R.rasgos(R.normal(t))])))"
    return json.loads(subprocess.run(['node', '-e', js, os.path.join(EXT, 'recomendar.js')], input=json.dumps(textos), capture_output=True, text=True, check=True).stdout)

X, y = [], []
for k in CLASES:
    for l in open(os.path.join(AQUI, f'frases_{k}.txt'), encoding='utf-8'):
        if l.strip(): X.append(l.strip()); y.append(k)
ex = [l.rstrip('\n').split('\t') for l in open(os.path.join(AQUI, 'examen.txt'), encoding='utf-8') if '\t' in l and not l.startswith('#')]
R, Re = rasgos(X), rasgos([e[1] for e in ex])
df = {}
for r in R:
    for f in r: df[f] = df.get(f, 0) + 1
voc = sorted(f for f, n in df.items() if n >= (4 if f[0] == 'c' else 2))
def matriz(rs, voc):
    ix = {f: i for i, f in enumerate(voc)}; fi, co, va = [], [], []
    for i, r in enumerate(rs):
        c = [ix[f] for f in r if f in ix]; fi += [i] * len(c); co += c; va += [1 / np.sqrt(max(1, len(c)))] * len(c)
    return csr_matrix((va, (fi, co)), shape=(len(rs), len(voc)))
def modelo(C): return LogisticRegression(C=C, max_iter=3000, class_weight='balanced')
y = np.array(y); yo = [e[0] for e in ex]
if '--ajustar' in sys.argv:
    for C in (3, 6, 10, 16, 25, 40):
        p = cross_val_predict(modelo(C), matriz(R, voc), y, cv=StratifiedKFold(5, shuffle=True, random_state=1)); print('C', C, 'validación', round((p == y).mean(), 3))
C = 16
m = modelo(C).fit(matriz(R, voc), y)
# Se quedan los rasgos que más pesan y se entrena otra vez solo con ellos
imp = np.abs(m.coef_).max(0) * np.sqrt([df[f] for f in voc]); voc = sorted(np.array(voc)[np.argsort(-imp)[:7000]].tolist())
m = modelo(C).fit(matriz(R, voc), y)
o = [list(m.classes_).index(c) for c in CLASES]; W = m.coef_[o].T; b = m.intercept_[o]
e = np.abs(W).max() / 127; Q = np.clip(np.round(W / e), -127, 127).astype(np.int8)
with open(os.path.join(EXT, 'pesos.js'), 'w', encoding='utf-8') as f:
    f.write('// Generado por pruebas/recomendador/entrenar.py. No editar a mano.\nconst PESOS = ' + json.dumps({'clases': CLASES, 'b': [round(float(x), 4) for x in b], 'e': round(float(e), 7), 'v': '\n'.join(voc), 'w': base64.b64encode(Q.tobytes()).decode()}, ensure_ascii=False, separators=(',', ':')) + ';\n')
p = np.array(CLASES)[(matriz(Re, voc) @ (Q * e) + b).argmax(1)]
print(f'frases {len(X)}, rasgos {len(voc)}, pesos.js {os.path.getsize(os.path.join(EXT, "pesos.js")) // 1024} KB')
print('examen: tipo exacto', round((p == yo).mean(), 3))
if '--ver' in sys.argv:
    for a, b_, t in zip(yo, p, [e[1] for e in ex]):
        if a != b_: print(f'  {a} -> {b_}  {t}')
