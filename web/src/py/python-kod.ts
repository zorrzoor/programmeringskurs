// The Python that runs inside Pyodide (loaded once per engine). It runs the learner's code with its output
// streamed to a callback, describes an error as plain data, and answers the three kinds of checks. Comparing and
// the Swedish wording are done in TypeScript (rattning.ts, felmeddelanden.ts), so that they can be tested without it.
export const PYTHON_KOD = `
import sys, io, json, math, builtins, os, re, shutil, warnings

_ARBETE = "/tmp/kurs"

def _satt_filer(filer_json):
    # A fresh working directory for every run: the lesson's files and nothing left over from earlier runs.
    os.chdir("/tmp")
    shutil.rmtree(_ARBETE, ignore_errors=True)
    os.makedirs(_ARBETE, exist_ok=True)
    os.chdir(_ARBETE)
    for namn, innehall in json.loads(filer_json).items():
        with open(os.path.join(_ARBETE, namn), "w", encoding="utf-8", newline="") as f:
            f.write(innehall)

def _las_fil(namn):
    try:
        with open(os.path.join(_ARBETE, namn), encoding="utf-8", newline="") as f:
            return json.dumps({"finns": True, "text": f.read()})
    except OSError:
        return json.dumps({"finns": False, "text": ""})
    except UnicodeDecodeError:
        return json.dumps({"finns": True, "text": "", "annanKodning": True})

# The limits are BaseException, so that "except Exception" in the learner's code does not catch them (#258).
class _ForMycket(BaseException):
    pass

def _lika(a, b):
    if isinstance(a, bool) or isinstance(b, bool):
        return type(a) is type(b) and a == b
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return math.isclose(a, b, rel_tol=1e-9, abs_tol=1e-9)
    if isinstance(a, (list, tuple)) and isinstance(b, (list, tuple)):
        return len(a) == len(b) and all(_lika(x, y) for x, y in zip(a, b))
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(_lika(a[k], b[k]) for k in a)
    return a == b

class _Ut:
    def __init__(self, cb, limit):
        self.cb, self.limit, self.n, self.text = cb, limit, 0, ""
    def write(self, s):
        self.n += len(s)
        if self.n > self.limit:
            raise _ForMycket()
        self.text += s
        self.cb(s)
        return len(s)
    def flush(self):
        pass

# "Did you mean ...?" for a name Python does not know (#266). Stricter than Python's own suggestions: a wrong one is worse
# than none, so nothing is said when the likeness is weak or two names are equally close.
_INBYGGDA = ("print", "input", "int", "float", "str", "len", "sum", "max", "min", "round", "sorted", "range", "open", "set", "dict", "abs")
_kod = ""

def _ett_fel_ifran(a, b):
    # One letter added, missing or changed, or two neighbours swapped.
    if len(a) > len(b):
        a, b = b, a
    i = 0
    while i < len(a) and a[i] == b[i]:
        i += 1
    if len(a) < len(b):
        return a[i:] == b[i + 1:]
    return a[i + 1:] == b[i + 1:] or _omkastad(a, b)

def _omkastad(a, b):
    skilda = [i for i in range(len(a)) if a[i] != b[i]] if len(a) == len(b) else []
    return len(skilda) == 2 and skilda[1] == skilda[0] + 1 and a[skilda[0]] == b[skilda[1]] and a[skilda[1]] == b[skilda[0]]

def _delar(namn):
    # What tells names like pris1/pris2 and pris_a/pris_b apart: they are different names, not misspellings.
    return re.findall(r"\\d+|(?<![^_])[^\\W_](?![^_])", namn)

def _forslag(namn, egna):
    egna = {n for n in egna if isinstance(n, str) and not n.startswith("_")}
    # A word without quotes is easily like a function's name, so those are only suggested where something is called.
    anropas = re.search(r"\\b" + re.escape(namn) + r"\\s*\\(", _kod) is not None
    inbyggda = set(_INBYGGDA) if anropas else set()
    lika = [n for n in egna | inbyggda | {"True", "False", "None"} if n.lower() == namn.lower()]
    if lika:
        return lika[0] if len(lika) == 1 else None
    a = namn.lower()
    nara = []
    for n in egna | inbyggda:
        b = n.lower()
        kort = min(len(a), len(b)) < 3 or max(len(a), len(b)) < 4
        if _delar(a) == _delar(b) and (_omkastad(a, b) and len(a) >= 3 if kort else _ett_fel_ifran(a, b)):
            nara.append(n)
    return nara[0] if len(nara) == 1 else None

def _nara(namn, finns):
    # The same for something after a dot or in an import, where all the names are known.
    finns = [n for n in finns if not n.startswith("_")]
    lika = [n for n in finns if n.lower() == namn.lower()] or [n for n in finns if min(len(n), len(namn)) >= 3 and _ett_fel_ifran(namn, n)]
    return lika[0] if len(lika) == 1 else None

def _fel(e):
    rad = None
    ram = None
    if isinstance(e, SyntaxError):
        rad = e.lineno
        meddelande = e.msg
    else:
        meddelande = str(e)
        tb = e.__traceback__
        while tb is not None:
            if tb.tb_frame.f_code.co_filename == "<kod>":
                rad = tb.tb_lineno
                ram = tb.tb_frame
            tb = tb.tb_next
    fel = {"typ": type(e).__name__, "meddelande": meddelande, "rad": rad}
    rader = _kod.split("\\n")
    if rad and rad <= len(rader) and rader[rad - 1].strip():
        fel["kod"] = rader[rad - 1].strip()
    forslag = None
    if type(e) is NameError and e.name and ram is not None:
        forslag = _forslag(e.name, {*ram.f_globals, *ram.f_locals})
    elif type(e) is AttributeError and e.name and e.obj is not None:
        forslag = _nara(e.name, dir(e.obj))
    elif type(e) is ImportError and e.name in sys.modules and getattr(e, "name_from", None):
        forslag = _nara(e.name_from, dir(sys.modules[e.name]))
    if forslag:
        fel["forslag"] = forslag
    return fel

_ns = {}

def _kompilera(kod):
    # Python's warnings about the code (an "r" missing before a pattern) are in English and not something the program
    # printed: kept apart from the output (#272).
    with warnings.catch_warnings(record=True) as varningar:
        warnings.simplefilter("always")
        return compile(kod, "<kod>", "exec"), [str(v.message) for v in varningar]

def _tyst(kod):
    # Why a program printed nothing: functions never called (a call inside the function itself does not count), an SQL
    # query, and whether there is a print at all.
    import ast
    tree = ast.parse(kod)
    def anrop(nod):
        return [n.func.id for n in ast.walk(nod) if isinstance(n, ast.Call) and isinstance(n.func, ast.Name)]
    alla = anrop(tree)
    oanropade = [f.name for f in tree.body if isinstance(f, ast.FunctionDef) and alla.count(f.name) == anrop(f).count(f.name)]
    sql = any(isinstance(n, ast.Constant) and isinstance(n.value, str) and re.search(r"\\bSELECT\\b", n.value, re.I) for n in ast.walk(tree))
    return json.dumps({"oanropade": oanropade, "sql": sql, "print": "print" in alla})

def _kor(kod, cb, limit):
    global _ns, _kod
    _kod = kod
    _ns = {"__name__": "__main__"}
    gammal = (sys.stdout, sys.stderr)
    sys.stdout = sys.stderr = _Ut(cb, limit)
    fel = None
    varningar = []
    try:
        program, varningar = _kompilera(kod)
        exec(program, _ns)
    except BaseException as e:
        fel = _fel(e)
    finally:
        sys.stdout, sys.stderr = gammal
    return json.dumps({"fel": fel, "varningar": varningar})

def _variabel(namn, forvantat_json):
    if namn not in _ns:
        return json.dumps({"finns": False, "lika": False, "faktisk": ""})
    return json.dumps({"finns": True, "lika": bool(_lika(_ns[namn], json.loads(forvantat_json))), "faktisk": repr(_ns[namn])})

def _funktion(namn, indata_json, svar_json):
    f = _ns.get(namn)
    if not callable(f):
        return json.dumps({"finns": False, "lika": False, "faktisk": "", "fel": None})
    try:
        r = f(*json.loads(indata_json))
    except BaseException as e:
        return json.dumps({"finns": True, "lika": False, "faktisk": "", "fel": _fel(e)})
    return json.dumps({"finns": True, "lika": bool(_lika(r, json.loads(svar_json))), "faktisk": repr(r), "fel": None})

def _satt_varden(kod, varden_json):
    # #204: the same program with other values: the first assignment to each name at the top level of the code gets the
    # new value; a name the code never assigns is set first (so a program that ignores it still fails the case).
    import ast
    varden = json.loads(varden_json)
    tree = ast.parse(kod)
    kvar = dict(varden)
    for stmt in tree.body:
        if isinstance(stmt, ast.Assign) and len(stmt.targets) == 1 and isinstance(stmt.targets[0], ast.Name):
            namn = stmt.targets[0].id
            if namn in kvar:
                stmt.value = ast.parse(repr(kvar.pop(namn)), mode="eval").body
    forst = [ast.parse(f"{namn} = {v!r}").body[0] for namn, v in kvar.items()]
    tree.body = forst + tree.body
    return ast.unparse(ast.fix_missing_locations(tree))

def _krav(kod, krav_json):
    import ast, tokenize, io
    tree = ast.parse(kod)
    noder = list(ast.walk(tree))
    def anrop(namn):
        for n in noder:
            if isinstance(n, ast.Call):
                f = n.func
                if (isinstance(f, ast.Name) and f.id == namn) or (isinstance(f, ast.Attribute) and f.attr == namn):
                    return True
        return False
    def boolop(typ):
        return any(isinstance(n, ast.BoolOp) and isinstance(n.op, typ) for n in noder)
    def importerar(modul):
        for n in noder:
            if isinstance(n, ast.Import) and any(a.name.split(".")[0] == modul for a in n.names):
                return True
            if isinstance(n, ast.ImportFrom) and (n.module or "").split(".")[0] == modul:
                return True
        return False
    def kommentarer():
        return [t for t in tokenize.generate_tokens(io.StringIO(kod).readline) if t.type == tokenize.COMMENT]
    saknas = []
    for k in json.loads(krav_json):
        if k == "uträkning":
            ok = any(isinstance(n, ast.BinOp) for n in noder)
        elif k == "kommentar-först":
            rader = [r for r in kod.split("\\n") if r.strip()]
            ok = bool(rader) and rader[0].strip().startswith("#")
        elif k == "kommentar":
            ok = len(kommentarer()) > 0
        elif k == "f-sträng":
            ok = any(isinstance(n, ast.JoinedStr) for n in noder)
        elif k == "for":
            ok = any(isinstance(n, ast.For) for n in noder)
        elif k == "while":
            ok = any(isinstance(n, ast.While) for n in noder)
        elif k == "loop":
            ok = any(isinstance(n, (ast.For, ast.While)) for n in noder)
        elif k == "and":
            ok = boolop(ast.And)
        elif k == "or":
            ok = boolop(ast.Or)
        elif k == "break":
            ok = any(isinstance(n, ast.Break) for n in noder)
        elif k == "continue":
            ok = any(isinstance(n, ast.Continue) for n in noder)
        elif k == "funktion":
            ok = any(isinstance(n, ast.FunctionDef) for n in noder)
        elif k == "jämförelse":
            ok = any(isinstance(n, ast.Compare) for n in noder)
        elif k == "if":
            ok = any(isinstance(n, (ast.If, ast.IfExp)) for n in noder)
        elif k == "else":
            ok = any(isinstance(n, ast.If) and n.orelse and not (len(n.orelse) == 1 and isinstance(n.orelse[0], ast.If)) for n in noder)
        elif k == "elif":
            ok = any(isinstance(n, ast.If) and len(n.orelse) == 1 and isinstance(n.orelse[0], ast.If) for n in noder)
        elif k == "in":
            ok = any(isinstance(n, ast.Compare) and any(isinstance(o, (ast.In, ast.NotIn)) for o in n.ops) for n in noder)
        elif k == "lista":
            ok = any(isinstance(n, (ast.List, ast.ListComp)) for n in noder)
        elif k == "uppslag":
            ok = any(isinstance(n, (ast.Dict, ast.DictComp)) for n in noder)
        elif k.startswith("import:"):
            ok = importerar(k[7:])
        elif k.startswith("anropa:"):
            ok = any(anrop(namn) for namn in k[7:].split(","))
        elif k.startswith("sql:"):
            # #220: an SQL query in the code (a text) that uses the word, e.g. sql:HAVING
            ord_ = k[4:].upper()
            import re as _re
            ok = any(isinstance(n, ast.Constant) and isinstance(n.value, str) and _re.search(r"\\b" + ord_ + r"\\b", n.value.upper())
                     and _re.search(r"\\bSELECT\\b", n.value.upper()) for n in noder)
        elif k.startswith("inte-anropa:"):
            ok = not anrop(k[12:])
        else:
            ok = True
        if not ok:
            saknas.append(k)
    return json.dumps(saknas)

class _ForMangaSteg(BaseException):
    pass

def _visa(v):
    # Things without a value of their own are shown by what they are, not with Python's paths and addresses (#274).
    if isinstance(v, type(sys)):
        return "<modul " + v.__name__ + ">"
    if isinstance(v, io.TextIOWrapper):
        return f"<fil {v.name}{', stängd' if v.closed else ''}>"
    if isinstance(v, type):
        return "<typen " + v.__name__ + ">"
    if callable(v) and hasattr(v, "__name__"):
        return "<funktion " + v.__name__ + ">"
    r = repr(v)
    if re.fullmatch(r"<\\S+ object at 0x[0-9a-f]+>", r):
        return "<databas>" if type(v).__name__ == "Connection" else "<" + type(v).__name__ + ">"
    return r if len(r) <= 60 else r[:57] + "..."

def _snap(frame):
    ut = []
    for namn, v in frame.f_locals.items():
        if namn.startswith("__"):
            continue
        ut.append([namn, _visa(v)])
    return ut

def _satser(kod):
    # The rows that belong to a statement (or to the head of a loop, an if ...) written over several rows, each with the
    # statement's first row; and the first rows of the with statements (#274).
    import ast
    start, med = {}, set()
    for n in ast.walk(ast.parse(kod)):
        if isinstance(n, (ast.With, ast.AsyncWith)):
            delar = [n.items[-1].optional_vars or n.items[-1].context_expr]
            med.add(n.lineno)
        elif isinstance(n, (ast.If, ast.While)):
            delar = [n.test]
        elif isinstance(n, (ast.For, ast.AsyncFor)):
            delar = [n.iter]
        elif isinstance(n, ast.ExceptHandler):
            delar = [n.type] if n.type else []
        elif isinstance(n, ast.stmt) and not hasattr(n, "body") and not isinstance(n, ast.Match):
            delar = [n]
        else:
            continue
        slut = max((d.end_lineno for d in delar), default=n.lineno)
        if slut > n.lineno and not (hasattr(n, "body") and n.body[0].lineno <= slut):
            start.update({r: n.lineno for r in range(n.lineno, slut + 1)})
    return start, med

def _stega(kod, cb, limit, maxsteg):
    global _ns, _kod
    _kod = kod
    _ns = {"__name__": "__main__"}
    gammal = (sys.stdout, sys.stderr)
    ut = _Ut(cb, limit)
    sys.stdout = sys.stderr = ut
    steg = []
    avbruten = False
    fel = None

    borjar = {}  # where in the compiled code each statement begins

    def spar(frame, event, arg):
        # Called for every function call: returns what follows that call row by row.
        namn = frame.f_code.co_name
        # A lambda or a generator expression is a part of the statement it is written in.
        if frame.f_code.co_filename != "<kod>" or (namn.startswith("<") and namn != "<module>"):
            return None
        forra = None

        def rad(frame, event, arg):
            nonlocal avbruten, forra
            if event != "line":
                return rad
            # Python reports every row of a statement written over several rows, and then its first row again. That is one
            # step here (#274), unless the statement really starts again (a loop).
            sats = start.get(frame.f_lineno)
            r = sats or frame.f_lineno
            borjan = borjar.setdefault((frame.f_code, r), frame.f_lasti) == frame.f_lasti
            # A with statement is reported once more when its block is done and the file is closed.
            if not borjan and (r in med or (sats and sats == forra)):
                return rad
            forra = sats
            if len(steg) >= maxsteg:
                avbruten = True  # said here too: a bare "except:" catches even this, and the tracing has then ended
                raise _ForMangaSteg()
            steg.append({"rad": r, "variabler": _snap(frame), "utdata": ut.text, "funktion": None if namn == "<module>" else namn})
            return rad

        return rad

    try:
        program, _ = _kompilera(kod)
        start, med = _satser(kod)
        sys.settrace(spar)
        exec(program, _ns)
    except _ForMangaSteg:
        pass
    except BaseException as e:
        fel = _fel(e)
    finally:
        sys.settrace(None)
        sys.stdout, sys.stderr = gammal
    steg.append({"rad": None, "variabler": [[n, _visa(v)] for n, v in _ns.items() if not n.startswith("__")], "utdata": ut.text, "funktion": None})
    return json.dumps({"steg": steg, "fel": fel, "avbruten": avbruten})
`;
