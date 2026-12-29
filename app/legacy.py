"""Old browsers: a converted copy of the style sheet.

Some devices are stuck on a browser engine from 2020 (for example the built-in Chrome 83 of an Android 11 device). It plays video
well but does not know several newer style features. `convert` rewrites the normal style sheet into one that
engine understands, and returns a list of rules that a small script (compat.js) keeps true while the page
runs: `:has(...)` becomes a class, and so does each container query. Modern browsers never get any of this.
"""
import math
import re

__all__ = ["is_old", "convert"]

OLD_BELOW = 105          # Chrome versions under this get the converted sheet (105 brought :has and container queries)


def is_old(user_agent: str) -> bool:
    m = re.search(r"Chrom(?:e|ium)/(\d+)", user_agent or "")
    return bool(m) and int(m.group(1)) < OLD_BELOW


def _oklch(m: re.Match) -> str:
    parts = m.group(1).replace("/", " / ").split()
    alpha = "1"
    if "/" in parts:
        alpha = parts[parts.index("/") + 1]
        parts = parts[:parts.index("/")]
    num = lambda s: float(s[:-1]) / 100 if s.endswith("%") else float(s)
    L, C, H = num(parts[0]), float(parts[1]), math.radians(float(parts[2].replace("deg", "")))
    a, b = C * math.cos(H), C * math.sin(H)
    l_ = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
    m_ = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
    s_ = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3
    lin = (4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
           -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
           -0.0041960863 * l_ - 0.7034186147 * m_ + 1.7076147010 * s_)
    gamma = lambda v: 12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055
    r, g, bl = (round(255 * min(1.0, max(0.0, gamma(v)))) for v in lin)
    al = num(alpha)
    return f"rgb({r},{g},{bl})" if al >= 1 else f"rgba({r},{g},{bl},{al:g})"


def _split(text: str, sep: str) -> list[str]:
    """Split at sep, but never inside brackets or quotes."""
    out, depth, start, quote = [], 0, 0, ""
    for i, ch in enumerate(text):
        if quote:
            if ch == quote and text[i - 1] != "\\":
                quote = ""
        elif ch in "\"'":
            quote = ch
        elif ch in "([":
            depth += 1
        elif ch in ")]":
            depth -= 1
        elif ch == sep and depth == 0:
            out.append(text[start:i])
            start = i + 1
    out.append(text[start:])
    return [p.strip() for p in out if p.strip()]


def _close(text: str, start: int) -> int:
    """Index of the bracket that closes the one opened just before `start`."""
    depth = 1
    for i in range(start, len(text)):
        depth += {"(": 1, ")": -1}.get(text[i], 0)
        if not depth:
            return i
    return len(text)


def _blocks(css: str):
    """Yield (prelude, body) for each top-level rule; body is None for a statement without a block."""
    i, n = 0, len(css)
    while i < n:
        j = i
        quote = ""
        while j < n and (quote or css[j] not in "{;"):
            if quote:
                if css[j] == quote:
                    quote = ""
            elif css[j] in "\"'":
                quote = css[j]
            j += 1
        if j >= n:
            break
        if css[j] == ";":
            yield css[i:j].strip(), None
            i = j + 1
            continue
        depth, k = 1, j + 1
        while k < n and depth:
            depth += {"{": 1, "}": -1}.get(css[k], 0)
            k += 1
        yield css[i:j].strip(), css[j + 1:k - 1]
        i = k


def _compounds(sel: str) -> list[str]:
    """A selector cut into its compound selectors, each keeping the combinator in front of it."""
    out, depth, start = [], 0, 0
    i, n = 0, len(sel)
    while i < n:
        ch = sel[i]
        if ch in "([":
            depth += 1
        elif ch in ")]":
            depth -= 1
        elif depth == 0 and ch in " >+~" and i > start:
            j = i
            while j < n and sel[j] in " >+~":
                j += 1
            if sel[start:i].strip(" >+~"):
                out.append(sel[start:i])
                start = i
            i = j
            continue
        i += 1
    out.append(sel[start:])
    return [c for c in out if c.strip()]


def _last(part: str) -> str:
    """The last compound selector of a selector, e.g. `body.comfy .top` gives `.top`."""
    return _compounds(part.strip())[-1].strip(" >+~")


SIDES = ("top", "right", "bottom", "left")


def _four(v: list[str]) -> list[str]:
    right = v[1] if len(v) > 1 else v[0]
    return [v[0], right, v[2] if len(v) > 2 else v[0], v[3] if len(v) > 3 else right]


class _Sheet:
    def __init__(self):
        self.css = ""                        # the whole sheet, for looking up what else a selector is used for
        self.flex: dict[str, dict] = {}       # last compound selector -> how that flex box lays out
        self.keep_margin: set[str] = set()    # items that place themselves with an automatic margin
        self.has: list[dict] = []             # {"s": subject selector, "y": what it must contain, "c": class}
        self.queries: list[dict] = []         # {"c": class, "name": container name or "", "min": px, "max": px}
        self.containers: list[dict] = []      # {"s": selector, "name": container name or ""}

    def scan(self, css: str):
        for prelude, body in _blocks(css):
            if body is None:
                continue
            if prelude.startswith("@"):
                if prelude.startswith(("@media", "@supports", "@container")):
                    self.scan(body)
                continue
            if re.search(r"margin(-left|-right|-inline)?\s*:\s*[^;]*\bauto\b", body):
                for part in _split(prelude, ","):
                    last = re.sub(r"::?[\w-]+(\([^)]*\))?$", "", _last(part))
                    if re.fullmatch(r"[.#][\w-]+", last):
                        self.keep_margin.add(last)

    def rules(self, css: str, inside: str = "") -> str:
        """`inside` is the class of the container query these rules sit in, if any."""
        out = []
        for prelude, body in _blocks(css):
            if body is None:
                out.append(prelude + ";")
            elif prelude.startswith(("@media", "@supports")):
                out.append(f"{prelude} {{\n{self.rules(body, inside)}\n}}")
            elif prelude.startswith("@container"):
                out.append(self.rules(body, self.query(prelude)))
            elif prelude.startswith("@"):
                out.append(f"{prelude} {{{body}}}")
            else:
                out.append(self.rule(prelude, body, inside))
        return "\n".join(o for o in out if o)

    def query(self, prelude: str) -> str:
        """`@container tile (max-width: 230px)` becomes a class that the page's script sets on the container."""
        m = re.match(r"@container\s*([\w-]*)\s*\((min|max)-width:\s*([\d.]+)px\)", prelude)
        if not m:
            return "cq-never"
        q = {"name": m.group(1), m.group(2): float(m.group(3))}
        for old in self.queries:
            if {k: v for k, v in old.items() if k != "c"} == q:
                return old["c"]
        q["c"] = f"cq-{len(self.queries) + 1}"
        self.queries.append(q)
        return q["c"]

    def selector(self, part: str) -> str:
        """One selector with `:has(...)` and lists inside `:not(...)` rewritten. Empty when it cannot be kept."""
        while ":has(" in part:
            at = part.index(":has(")
            end = _close(part, at + 5)
            inner = part[at + 5:end].strip()
            if ":hover" in inner or inner[:1] in "~+":          # nothing tells the script about these
                return ""
            subject = part[:at]
            while subject.count("(") > subject.count(")"):      # the :has sits inside :not( or :-webkit-any(
                subject = subject[:subject.rindex("(")]
                subject = subject[:subject.rindex(":")]
            subject = subject.strip()
            found = next((h for h in self.has if h["s"] == subject and h["y"] == inner), None)
            if not found:
                found = {"s": subject, "y": inner, "c": f"has-{len(self.has) + 1}"}
                self.has.append(found)
            part = part[:at] + "." + found["c"] + part[end + 1:]
        at = 0
        while (at := part.find(":not(", at)) >= 0:              # :not(a, b) is newer than :not(a):not(b)
            end = _close(part, at + 5)
            inner = _split(part[at + 5:end], ",")
            fresh = "".join(f":not({x})" for x in inner)
            part = part[:at] + fresh + part[end + 1:]
            at += len(fresh)
        return part

    def rule(self, prelude: str, body: str, inside: str) -> str:
        parts = [s for s in (self.selector(p) for p in _split(prelude, ",")) if s]   # one unknown selector voids a list
        if not parts:
            return ""
        decls, extra = [], []
        props = {}
        for d in _split(body, ";"):
            if ":" not in d:
                continue
            name, value = (s.strip() for s in d.split(":", 1))
            props[name] = value
            important = " !important" if value.endswith("!important") else ""
            plain = value.replace("!important", "").strip()
            if name == "inset":
                decls += [f"{s}: {v}{important}" for s, v in zip(SIDES, _four(_split(plain, " ")))]
            elif name in ("margin-inline", "padding-inline"):
                v = _split(plain, " ")
                base = name.split("-")[0]
                decls += [f"{base}-left: {v[0]}{important}", f"{base}-right: {v[-1]}{important}"]
            elif name in ("margin-block", "padding-block"):
                v = _split(plain, " ")
                base = name.split("-")[0]
                decls += [f"{base}-top: {v[0]}{important}", f"{base}-bottom: {v[-1]}{important}"]
            elif name in ("scale", "rotate", "translate"):
                fn = {"translate": "translate(" + ", ".join(_split(plain, " ")) + ")"}.get(name, f"{name}({plain})")
                decls.append(f"transform: {fn}{important}")
            else:
                decls.append(f"{name}: {value}")
        real = [p for p in parts if "::" not in p]
        if {"container", "container-type", "container-name"} & set(props):
            name = (props.get("container", "").split("/")[0] or props.get("container-name", "")).strip()
            self.containers += [{"s": p, "name": "" if name in ("none", "normal") else name} for p in real]
        # A box that keeps a fixed shape: a floated spacer gives it the height its width calls for.
        if "aspect-ratio" in props and real:
            ratio = props["aspect-ratio"].replace("!important", "").strip()
            before = ", ".join(p + "::before" for p in real)
            if ratio == "auto":
                extra.append((before, "display: none"))
            else:
                w, h = (float(x) for x in (ratio.split("/") + ["1"])[:2])
                extra.append((before, f'content: ""; float: left; width: 0; padding-top: {100 * h / w:.4g}%'))
                # The box must reach round its spacer; one that already uses ::after is left alone.
                free = [p for p in real if p + "::after" not in self.css]
                if free:
                    extra.append((", ".join(p + "::after" for p in free), 'content: ""; display: block; clear: both'))
        # Space between the items of a flex box becomes a margin on the items.
        display = props.get("display", "")
        for p in real:
            key = _last(p)
            if "flex" in display:
                self.flex[key] = {"dir": "row", "wrap": False}
            known = self.flex.get(key)
            if not known:
                continue
            flow = props.get("flex-direction", "") + " " + props.get("flex-flow", "")
            if "column" in flow:
                known["dir"] = "column"
            elif "row" in flow:
                known["dir"] = "row"
            wrapping = props.get("flex-wrap", "") + " " + props.get("flex-flow", "")
            if "nowrap" in wrapping:
                known["wrap"] = False
            elif "wrap" in wrapping:
                known["wrap"] = True
            touched = {"gap", "row-gap", "column-gap", "flex-direction", "flex-wrap", "flex-flow"} & set(props)
            if "gap" in props:
                g = _split(props["gap"].replace("!important", ""), " ")
                known["row"], known["col"] = g[0], g[-1]
            if "row-gap" in props:
                known["row"] = props["row-gap"]
            if "column-gap" in props:
                known["col"] = props["column-gap"]
            if not touched or "row" not in known:
                continue
            skip = "".join(f":not({s})" for s in sorted(self.keep_margin))
            every, later = f"{p} > *{skip}", f"{p} > :not([hidden]) ~ :not([hidden]){skip}"
            mode = "wrap" if known["wrap"] else known["dir"]
            undo = {"wrap": (every, "margin-right: 0; margin-bottom: 0"), "column": (later, "margin-top: 0"),
                    "row": (later, "margin-left: 0")}
            if known.get("mode") not in (None, mode):          # the box changed direction, e.g. on a narrow screen
                extra.append(undo[known["mode"]])
            known["mode"] = mode
            if mode == "wrap":
                extra.append((every, f"margin-right: {known['col']}; margin-bottom: {known['row']}"))
            elif mode == "column":
                extra.append((later, f"margin-top: {known['row']}"))
            else:
                extra.append((later, f"margin-left: {known['col']}"))
        made = [(", ".join(parts), "; ".join(decls))] + extra
        return "\n".join(f"{self.within(sel, inside)} {{ {text}; }}" for sel, text in made)

    @staticmethod
    def within(selectors: str, cls: str) -> str:
        """Selectors that hold only inside a container carrying `cls`: the class may sit on any element the
        selector names before its last one, or on something around all of them."""
        if not cls:
            return selectors
        out = []
        for sel in _split(selectors, ","):
            c = _compounds(sel)
            out.append(f".{cls} {sel}")
            for i in range(len(c) - 1):
                if "::" not in c[i]:
                    out.append("".join(c[:i] + [c[i] + "." + cls] + c[i + 1:]).strip())
        return ", ".join(out)


def convert(css: str, extra: str = "") -> tuple[str, dict]:
    """The style sheet rewritten for the old engine, followed by the hand-written corrections in `extra`,
    and the rules the page's script must keep true."""
    css = re.sub(r"/\*.*?\*/", "", css + "\n" + extra, flags=re.S)
    css = re.sub(r"oklch\(([^()]*)\)", _oklch, css)
    css = re.sub(r"(?<=[\d.])[dsl]v(h|w)\b", r"v\1", css)            # 100dvh -> 100vh
    css = css.replace(":focus-visible", ":focus").replace(":popover-open", ".popover-open")
    css = css.replace(":is(", ":-webkit-any(")
    sheet = _Sheet()
    sheet.css = css
    sheet.scan(css)
    out = sheet.rules(css)
    return out, {"has": sheet.has, "queries": sheet.queries, "containers": sheet.containers}
