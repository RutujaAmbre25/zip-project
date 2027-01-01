"""Diagnostic script - runs entirely in-process and writes to diagnose_out.txt."""
import sys
import traceback
import os

sys.path.insert(0, '.')

out_lines = []

def p(msg):
    out_lines.append(str(msg))

try:
    p("=== PYTHON ===")
    p(f"Python: {sys.version}")
    p(f"CWD: {os.getcwd()}")

    p("\n=== IMPORT TEST ===")
    from src.app import create_app
    p("src.app imported OK")

    p("\n=== APP FACTORY ===")
    app = create_app(
        {'APP_ENV': 'development', 'DATABASE_URL': 'sqlite:///:memory:', 'LOG_FORMAT': 'text'},
        load_dotenv_file=False
    )
    p("App factory: OK")

    p("\n=== REGISTERED ROUTES ===")
    rules = sorted([str(r) for r in app.url_map.iter_rules()])
    for r in rules:
        p(f"  {r}")

    p("\n=== BLUEPRINTS ===")
    for bp_name, bp in app.blueprints.items():
        p(f"  {bp_name}")

    p("\n=== MODULES IMPORTED ===")
    for mod in sorted(sys.modules.keys()):
        if mod.startswith('src.'):
            p(f"  {mod}")

except Exception as e:
    p(f"\n!!! EXCEPTION: {type(e).__name__}: {e}")
    p(traceback.format_exc())

with open('diagnose_out.txt', 'w', encoding='utf-8') as f:
    f.write('\n'.join(out_lines))

print("Done. See diagnose_out.txt")
print('\n'.join(out_lines))
