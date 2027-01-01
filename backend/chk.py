import sys
sys.path.insert(0, '.')
from src.app import create_app
app = create_app(
    {'APP_ENV': 'testing', 'DATABASE_URL': 'sqlite:///:memory:', 'LOG_FORMAT': 'text'},
    load_dotenv_file=False
)
rules = sorted([str(r) for r in app.url_map.iter_rules()])
for r in rules:
    print(r)
