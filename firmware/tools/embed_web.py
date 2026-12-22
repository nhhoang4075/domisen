# Biến các file trong src/shared/setup/web/ thành chuỗi C++ để trang cấu hình đi cùng firmware trong một lần nạp.
# PlatformIO chạy script này trước mỗi lần build (extra_scripts = pre:tools/embed_web.py), cho cả board lẫn test trên laptop.
#
#   setup.html, saved.html  ->  kSetupHtml, kSavedHtml  (tên: k + tên file viết hoa chữ đầu + Html)
#   <link rel="stylesheet" href="page.css">  ->  <style>...</style>   (CSS được gộp thẳng vào trang)
#   <link rel="icon" href="favicon.svg">     ->  biểu tượng nhúng thẳng dạng data:
#
# Kết quả ghi vào <thư mục build>/generated/domisen_web.h, không nằm trong git.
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
    out = ["// Sinh tự động bởi tools/embed_web.py từ src/shared/setup/web/. Không sửa tay, không đưa vào git.\n#pragma once\n\n"]
    for name in sorted(os.listdir(web_dir)):
        if not name.endswith(".html"):
            continue
        html = minify_html(inline_assets(read(os.path.join(web_dir, name)), web_dir))
        if ")" + DELIM + '"' in html:
            raise SystemExit("embed_web: " + name + " chứa chuỗi kết thúc của raw string, đổi DELIM")
        out.append("inline constexpr char %s[] = R\"%s(%s)%s\";\n" % (const_name(name), DELIM, html, DELIM))
    return "".join(out)


def write_if_changed(path, text):
    if os.path.exists(path) and read(path) == text:
        return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)


try:  # chạy dưới PlatformIO (SCons)
    Import("env")  # noqa: F821
    gen_dir = os.path.join(env.subst("$BUILD_DIR"), "generated")  # noqa: F821
    write_if_changed(os.path.join(gen_dir, "domisen_web.h"), build(env.subst("$PROJECT_DIR")))  # noqa: F821
    env.Append(CPPPATH=[gen_dir])  # noqa: F821
except NameError:  # chạy tay để xem kết quả: python3 tools/embed_web.py
    sys.stdout.write(build(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")))
