import os
import re
import sys
from urllib.parse import quote

WEB_DIR_REL = os.path.join("src", "shared", "setup", "web")
DELIM = "DOMISEN"


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def minify_css(css):
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    css = "".join(line.strip() for line in css.splitlines())
    return re.sub(r";}", "}", re.sub(r"\s*([{}:;,>])\s*", r"\1", css))


def minify_html(html):
    html = re.sub(r"<!--.*?-->", "", html, flags=re.S)
    html = "\n".join(line.strip() for line in html.splitlines() if line.strip())
    return re.sub(r">\n<", "><", html)


def inline_assets(html, web_dir):
    def style(m):
        return "<style>" + minify_css(read(os.path.join(web_dir, m.group(1)))) + "</style>"

    def icon(m):
        svg = read(os.path.join(web_dir, m.group(1))).strip().replace('"', "'")
        return '<link rel="icon" href="data:image/svg+xml,' + quote(svg, safe="/:=,'() ") + '">'

    html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', style, html)
    return re.sub(r'<link rel="icon" href="([^"]+)">', icon, html)


def const_name(filename):
    stem = os.path.splitext(filename)[0]
    return "k" + "".join(p.capitalize() for p in re.split(r"[^a-zA-Z0-9]+", stem)) + "Html"


def build(project_dir):
    web_dir = os.path.join(project_dir, WEB_DIR_REL)
    out = ["#pragma once\n\n"]
    for name in sorted(os.listdir(web_dir)):
        if not name.endswith(".html"):
            continue
        html = minify_html(inline_assets(read(os.path.join(web_dir, name)), web_dir))
        if ")" + DELIM + '"' in html:
            raise SystemExit("embed_web: " + name + " contains the raw string terminator, change DELIM")
        out.append("inline constexpr char %s[] = R\"%s(%s)%s\";\n" % (const_name(name), DELIM, html, DELIM))
    return "".join(out)


def write_if_changed(path, text):
    if os.path.exists(path) and read(path) == text:
        return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)


try:
    Import("env")
    gen_dir = os.path.join(env.subst("$BUILD_DIR"), "generated")
    write_if_changed(os.path.join(gen_dir, "domisen_web.h"), build(env.subst("$PROJECT_DIR")))
    env.Append(CPPPATH=[gen_dir])
except NameError:
    sys.stdout.write(build(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")))
