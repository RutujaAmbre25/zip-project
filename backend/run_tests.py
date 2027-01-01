"""Run the Module 3 test suite and print results to stdout."""
import sys
import subprocess

result = subprocess.run(
    [sys.executable, "-m", "pytest",
     "tests/modules/test_orders_module.py",
     "-v", "--tb=short", "--no-header", "-q"],
    capture_output=True,
    text=True,
    cwd=".",
    env={**__import__("os").environ, "PYTHONPATH": "."},
)
print("STDOUT:")
print(result.stdout)
print("STDERR:")
print(result.stderr[-3000:] if len(result.stderr) > 3000 else result.stderr)
print(f"\nReturn code: {result.returncode}")
